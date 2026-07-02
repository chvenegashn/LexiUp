using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace LexiUp.Proxy.Cache;

/// <summary>Caché de respuestas deterministas (ejemplos/vocab). Gran palanca de costo.</summary>
public interface IResponseCache
{
    bool TryGet(string feature, string key, out string value);
    void Set(string feature, string key, string value);
    /// <summary>Clave normalizada = hash de parámetros del servidor (no texto libre crudo).</summary>
    static string Hash(params string[] parts)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join("|", parts).ToLowerInvariant())))[..24];
}

/// <summary>En memoria. TODO(prod): tabla ai_cache en PostgreSQL con TTL. No cachear /ai/tutor (personalizado).</summary>
public sealed class InMemoryResponseCache : IResponseCache
{
    private readonly ConcurrentDictionary<string, string> _map = new();

    public bool TryGet(string feature, string key, out string value)
        => _map.TryGetValue($"{feature}:{key}", out value!);

    public void Set(string feature, string key, string value)
        => _map[$"{feature}:{key}"] = value;
}
