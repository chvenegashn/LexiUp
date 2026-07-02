using System.Collections.Concurrent;

namespace LexiUp.Proxy.Purchases;

/// <summary>Transacción verificada (extraída del JWS de StoreKit 2).</summary>
public sealed record VerifiedTransaction(string OriginalTransactionId, string ProductId, DateTimeOffset? ExpiresDate, bool Revoked);

/// <summary>Entitlement persistido (autoritativo en el servidor, nunca en el cliente).</summary>
public sealed record Entitlement(string UserId, string OriginalTransactionId, string ProductId, DateTimeOffset? ExpiresAt, string Status);

public enum GrantResult { Granted, Updated, DuplicateForOtherUser }

/// <summary>Store de entitlements. `original_transaction_id` es UNIQUE (anti recibo compartido).</summary>
public interface IEntitlementStore
{
    GrantResult Grant(string userId, VerifiedTransaction tx);
    void UpdateStatus(string originalTransactionId, string status, DateTimeOffset? expiresAt);
    /// <summary>"pro" si hay un entitlement activo y vigente; si no, "free".</summary>
    string TierFor(string userId);
}

/// <summary>
/// En memoria. `_byTxn` impone la unicidad de original_transaction_id.
/// TODO(prod): PostgreSQL con constraint UNIQUE en original_transaction_id + App Store Server Notifications.
/// </summary>
public sealed class InMemoryEntitlementStore : IEntitlementStore
{
    private readonly ConcurrentDictionary<string, Entitlement> _byTxn = new();

    public GrantResult Grant(string userId, VerifiedTransaction tx)
    {
        var status = tx.Revoked ? "revoked" : "active";
        var incoming = new Entitlement(userId, tx.OriginalTransactionId, tx.ProductId, tx.ExpiresDate, status);

        if (_byTxn.TryGetValue(tx.OriginalTransactionId, out var existing))
        {
            // UNIQUE: el mismo recibo no puede pertenecer a dos usuarios (hallazgo C3).
            if (existing.UserId != userId) return GrantResult.DuplicateForOtherUser;
            _byTxn[tx.OriginalTransactionId] = incoming;
            return GrantResult.Updated;
        }
        _byTxn[tx.OriginalTransactionId] = incoming;
        return GrantResult.Granted;
    }

    public void UpdateStatus(string originalTransactionId, string status, DateTimeOffset? expiresAt)
    {
        if (_byTxn.TryGetValue(originalTransactionId, out var e))
            _byTxn[originalTransactionId] = e with { Status = status, ExpiresAt = expiresAt ?? e.ExpiresAt };
    }

    public string TierFor(string userId)
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var e in _byTxn.Values)
            if (e.UserId == userId && e.Status == "active" && (e.ExpiresAt is null || e.ExpiresAt > now))
                return "pro";
        return "free";
    }
}
