namespace LexiUp.Proxy.Services;

/// <summary>Configuración del upstream Anthropic. La ApiKey se inyecta por secretos, no por código.</summary>
public sealed class AnthropicOptions
{
    public string ApiKey { get; set; } = "";
    public string BaseUrl { get; set; } = "https://api.anthropic.com";
    public string Version { get; set; } = "2023-06-01";
}
