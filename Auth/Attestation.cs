using System.Security.Cryptography;
using System.Text;

namespace LexiUp.Proxy.Auth;

/// <summary>Resultado de verificar la attestation del dispositivo.</summary>
public sealed record AttestationResult(bool Ok, string DeviceId, string Platform);

/// <summary>Verifica que la request viene de la app real (App Attest / Play Integrity).</summary>
public interface IAttestationVerifier
{
    Task<AttestationResult> VerifyAsync(string platform, string attestationToken, CancellationToken ct);
}

/// <summary>
/// STUB de desarrollo. Acepta la attestation y deriva un device_id ESTABLE del token
/// (hash server-side) — el cliente NUNCA elige su id.
/// TODO(Fase 1 prod): App Attest iOS (verificar el attestation object contra la CA de Apple,
/// nonce y key id) y Play Integrity (verificar el JWS firmado por Google). Sin esto, la emisión
/// de JWT es un grifo de identidades infinitas (hallazgo C1 de la revisión de seguridad).
/// </summary>
public sealed class StubAttestationVerifier : IAttestationVerifier
{
    public Task<AttestationResult> VerifyAsync(string platform, string attestationToken, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(attestationToken) || attestationToken.Length < 16)
            return Task.FromResult(new AttestationResult(false, "", platform));

        // device_id derivado del token, no elegido por el cliente.
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(platform + ":" + attestationToken));
        var deviceId = Convert.ToHexString(bytes)[..32].ToLowerInvariant();
        return Task.FromResult(new AttestationResult(true, deviceId, platform));
    }
}
