namespace LexiUp.Proxy.Auth;

/// <summary>
/// Config del JWT de dispositivo. En dev se firma con HS256 y una clave de secretos.
/// TODO(prod): migrar a RS256/EdDSA con clave en Key Vault y rotación por 'kid'.
/// </summary>
public sealed class JwtOptions
{
    public string Issuer { get; set; } = "lexiup-proxy";
    public string Audience { get; set; } = "lexiup-app";
    public string SigningKey { get; set; } = "";   // se inyecta por secretos (Jwt__SigningKey)
    public int LifetimeMinutes { get; set; } = 60;  // TTL corto
}
