using System.Collections.Concurrent;

namespace LexiUp.Proxy.Quota;

/// <summary>Límites diarios por tier y feature. Bind desde config "Quota".</summary>
public sealed class QuotaOptions
{
    // tier -> (feature -> límite/día). Usa la clave "default" como fallback por feature.
    public Dictionary<string, Dictionary<string, int>> Tiers { get; set; } = new()
    {
        ["free"] = new() { ["default"] = 20, ["tutor"] = 10 },
        ["pro"] = new() { ["default"] = 500, ["tutor"] = 300 }
    };

    public int LimitFor(string tier, string feature)
    {
        var map = Tiers.GetValueOrDefault(tier?.ToLowerInvariant() ?? "free") ?? Tiers["free"];
        return map.TryGetValue(feature, out var v) ? v : map.GetValueOrDefault("default", 20);
    }
}

/// <summary>Cuota por usuario/feature/día. Debe ser ATÓMICA (check-and-increment sin race).</summary>
public interface IUsageStore
{
    /// <summary>Incrementa atómicamente si está por debajo del límite. false = cuota agotada.</summary>
    bool TryConsume(string userId, string feature, int limit);
}

/// <summary>
/// Implementación en memoria con CAS atómico (equivale al patrón Postgres
/// UPDATE ... WHERE calls &lt; limit RETURNING). TODO(prod): PostgreSQL o Redis para multi-réplica.
/// </summary>
public sealed class InMemoryUsageStore : IUsageStore
{
    private readonly ConcurrentDictionary<string, int> _counts = new();

    public bool TryConsume(string userId, string feature, int limit)
    {
        var key = $"{userId}:{DateTime.UtcNow:yyyyMMdd}:{feature}";
        while (true)
        {
            var cur = _counts.GetOrAdd(key, 0);
            if (cur >= limit) return false;
            if (_counts.TryUpdate(key, cur + 1, cur)) return true;   // CAS: reintenta si hubo concurrencia
        }
    }
}
