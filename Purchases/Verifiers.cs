using System.Text;
using System.Text.Json;

namespace LexiUp.Proxy.Purchases;

internal static class Jws
{
    /// <summary>Decodifica el payload (parte central) de un JWS compacto. NO valida la firma.</summary>
    public static JsonElement? Payload(string jws, out JsonDocument? doc)
    {
        doc = null;
        var parts = jws?.Split('.');
        if (parts is not { Length: 3 }) return null;
        try
        {
            var b = parts[1].Replace('-', '+').Replace('_', '/');
            b = b.PadRight(b.Length + (4 - b.Length % 4) % 4, '=');
            var json = Encoding.UTF8.GetString(Convert.FromBase64String(b));
            doc = JsonDocument.Parse(json);
            return doc.RootElement;
        }
        catch { return null; }
    }
}

/// <summary>Verifica una transacción firmada de StoreKit 2 y extrae los datos.</summary>
public interface IReceiptVerifier { VerifiedTransaction? Verify(string signedTransaction); }

/// <summary>
/// STUB: decodifica el payload del JWS sin validar la cadena x5c contra la CA de Apple (SOLO dev).
/// TODO(prod): validar la firma y la cadena x5c contra la Apple Root CA (App Store Server API / librería oficial),
/// y reconciliar estado vía App Store Server Notifications V2.
/// </summary>
public sealed class StubReceiptVerifier : IReceiptVerifier
{
    public VerifiedTransaction? Verify(string signedTransaction)
    {
        var root = Jws.Payload(signedTransaction, out var doc);
        using (doc)
        {
            if (root is not { } r) return null;
            if (!r.TryGetProperty("originalTransactionId", out var orig)) return null;
            var prod = r.TryGetProperty("productId", out var p) ? p.GetString() ?? "" : "";
            DateTimeOffset? exp = r.TryGetProperty("expiresDate", out var e) && e.TryGetInt64(out var ms)
                ? DateTimeOffset.FromUnixTimeMilliseconds(ms) : null;
            var revoked = r.TryGetProperty("revocationDate", out _);
            return new VerifiedTransaction(orig.GetString() ?? "", prod, exp, revoked);
        }
    }
}

/// <summary>Verifica el identity token de Sign in with Apple y devuelve el `sub` (id estable del usuario).</summary>
public interface IAppleIdVerifier { string? VerifySubject(string identityToken); }

/// <summary>
/// STUB: decodifica el JWT sin validar la firma (SOLO dev).
/// TODO(prod): validar contra el JWKS de Apple (https://appleid.apple.com/auth/keys), iss=appleid.apple.com,
/// aud = tu client_id, exp; y opcionalmente el nonce.
/// </summary>
public sealed class StubAppleIdVerifier : IAppleIdVerifier
{
    public string? VerifySubject(string identityToken)
    {
        var root = Jws.Payload(identityToken, out var doc);
        using (doc)
            return root is { } r && r.TryGetProperty("sub", out var sub) ? sub.GetString() : null;
    }
}
