using System.Collections.Concurrent;
using LexiUp.Proxy.Quota;
using Microsoft.Extensions.Options;

namespace LexiUp.Proxy.Observability;

/// <summary>Observabilidad de uso y gasto: registra llamadas, agrega métricas y alerta de gasto.</summary>
public interface IUsageMetrics
{
    void RecordCall(string feature, string tier, string userId, int inTokens, int outTokens, bool cached);
    IReadOnlyDictionary<string, long> Snapshot();
}

/// <summary>
/// Agregación en memoria + alertas por log cuando un tier cruza el 80% de su presupuesto diario.
/// TODO(prod): exportar a OpenTelemetry/Datadog; detección de anomalías por usuario.
/// </summary>
public sealed class InMemoryUsageMetrics : IUsageMetrics
{
    private readonly ConcurrentDictionary<string, long> _counters = new();
    private readonly ConcurrentDictionary<string, bool> _alerted = new();
    private readonly BudgetOptions _budget;
    private readonly ILogger<InMemoryUsageMetrics> _log;

    public InMemoryUsageMetrics(IOptions<BudgetOptions> budget, ILogger<InMemoryUsageMetrics> log)
    {
        _budget = budget.Value;
        _log = log;
    }

    private void Add(string key, long v) => _counters.AddOrUpdate(key, v, (_, cur) => cur + v);

    public void RecordCall(string feature, string tier, string userId, int inTokens, int outTokens, bool cached)
    {
        var day = DateTime.UtcNow.ToString("yyyyMMdd");
        var tokens = inTokens + outTokens;
        Add($"calls:{feature}", 1);
        Add($"calls:total", 1);
        if (cached) Add("cache_hits", 1);
        Add($"tokens:{tier}:{day}", tokens);

        // Log estructurado por llamada (userId ya es un hash de attestation, no PII directa).
        _log.LogInformation("ai_call feature={Feature} tier={Tier} user={User} in={In} out={Out} cached={Cached}",
            feature, tier, userId, inTokens, outTokens, cached);

        // Alerta de gasto: 80% del presupuesto diario del tier (una vez por tier/día).
        var limit = _budget.DailyTokens.GetValueOrDefault(tier.ToLowerInvariant(), long.MaxValue);
        var spent = _counters.GetValueOrDefault($"tokens:{tier}:{day}", 0);
        var alertKey = $"{tier}:{day}";
        if (limit != long.MaxValue && spent >= limit * 0.8 && _alerted.TryAdd(alertKey, true))
            _log.LogWarning("budget_alert tier={Tier} spent={Spent} limit={Limit} (>=80%)", tier, spent, limit);
    }

    public IReadOnlyDictionary<string, long> Snapshot() => new Dictionary<string, long>(_counters);
}
