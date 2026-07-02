using Microsoft.Extensions.Options;
using StackExchange.Redis;

namespace LexiUp.Proxy.Quota;

/// <summary>Config del backend de estado compartido (cuota/presupuesto/caché).</summary>
public sealed class StoreOptions
{
    public string Backend { get; set; } = "memory"; // "memory" | "redis"
    public string Redis { get; set; } = "localhost:6379";
}

/// <summary>
/// Cuota atómica sobre Redis para multi-réplica. El check-and-increment corre como script Lua
/// (una sola operación atómica en el servidor Redis) = equivalente distribuido al CAS en memoria.
/// </summary>
public sealed class RedisUsageStore : IUsageStore
{
    private readonly IDatabase _db;

    // Devuelve 1 si consumió (por debajo del límite), 0 si agotado. EXPIRE limpia al 2º día.
    private const string Lua = @"
        local c = tonumber(redis.call('GET', KEYS[1]) or '0')
        if c >= tonumber(ARGV[1]) then return 0 end
        c = redis.call('INCR', KEYS[1])
        if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
        return 1";

    public RedisUsageStore(IConnectionMultiplexer mux) => _db = mux.GetDatabase();

    public bool TryConsume(string userId, string feature, int limit)
    {
        var key = $"quota:{userId}:{DateTime.UtcNow:yyyyMMdd}:{feature}";
        var r = (long)_db.ScriptEvaluate(Lua, [key], [limit, 172800]);
        return r == 1;
    }
}

/// <summary>Presupuesto por tier sobre Redis (INCR atómico + EXPIRE diario).</summary>
public sealed class RedisBudgetGuard : IBudgetGuard
{
    private readonly IDatabase _db;
    private readonly BudgetOptions _opt;

    public RedisBudgetGuard(IConnectionMultiplexer mux, IOptions<BudgetOptions> opt)
    {
        _db = mux.GetDatabase();
        _opt = opt.Value;
    }

    private static string Key(string? tier) => $"budget:{(tier ?? "free").ToLowerInvariant()}:{DateTime.UtcNow:yyyyMMdd}";

    public bool CanSpend(string tier)
    {
        var limit = _opt.DailyTokens.GetValueOrDefault((tier ?? "free").ToLowerInvariant(), _opt.DailyTokens["free"]);
        var val = _db.StringGet(Key(tier));
        var spent = val.HasValue ? (long)val : 0;
        return spent < limit;
    }

    public void Record(string tier, int tokens)
    {
        var key = Key(tier);
        var total = _db.StringIncrement(key, tokens);
        if (total == tokens) _db.KeyExpire(key, TimeSpan.FromDays(2));
    }
}
