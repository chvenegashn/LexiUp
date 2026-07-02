using System.Collections.Concurrent;

namespace LexiUp.Proxy.Quota;

/// <summary>Presupuesto diario de tokens SEGMENTADO por tier (evita auto-DoS: hallazgo A3).</summary>
public sealed class BudgetOptions
{
    // tier -> tokens/día. Reserva capacidad para pro; el corte global es el último recurso.
    public Dictionary<string, long> DailyTokens { get; set; } = new()
    {
        ["free"] = 200_000,
        ["pro"] = 5_000_000
    };
}

/// <summary>Circuit breaker de costo por tier. Se consulta ANTES de gastar y se registra DESPUÉS.</summary>
public interface IBudgetGuard
{
    bool CanSpend(string tier);
    void Record(string tier, int tokens);
}

/// <summary>En memoria, segmentado por (tier, díaUTC). TODO(prod): store compartido + alertas de gasto.</summary>
public sealed class InMemoryBudgetGuard : IBudgetGuard
{
    private readonly ConcurrentDictionary<string, long> _spent = new();
    private readonly BudgetOptions _opt;

    public InMemoryBudgetGuard(Microsoft.Extensions.Options.IOptions<BudgetOptions> opt) => _opt = opt.Value;

    private static string Key(string? tier) => $"{(tier ?? "free").ToLowerInvariant()}:{DateTime.UtcNow:yyyyMMdd}";

    public bool CanSpend(string tier)
    {
        var limit = _opt.DailyTokens.GetValueOrDefault((tier ?? "free").ToLowerInvariant(), _opt.DailyTokens["free"]);
        return _spent.GetValueOrDefault(Key(tier), 0) < limit;
    }

    public void Record(string tier, int tokens)
        => _spent.AddOrUpdate(Key(tier), tokens, (_, cur) => cur + tokens);
}
