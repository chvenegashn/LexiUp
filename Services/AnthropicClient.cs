using System.Net.Http.Json;
using System.Text.Json;
using LexiUp.Proxy.Ai;
using Microsoft.Extensions.Options;

namespace LexiUp.Proxy.Services;

/// <summary>
/// Único punto donde vive la API key y donde se habla con Anthropic.
/// Aplica el system prompt y los caps del feature; el cliente nunca ve nada de esto.
/// </summary>
public sealed class AnthropicClient
{
    private readonly HttpClient _http;
    private readonly AnthropicOptions _opt;

    public AnthropicClient(HttpClient http, IOptions<AnthropicOptions> opt)
    {
        _opt = opt.Value;
        _http = http;
        _http.BaseAddress = new Uri(_opt.BaseUrl); // destino FIJO -> no derivar de input (anti-SSRF)
    }

    public async Task<string> CompleteAsync(AiFeature feature, string userContent, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(_opt.ApiKey))
            throw new InvalidOperationException("Falta Anthropic:ApiKey (defínela en user-secrets o Anthropic__ApiKey).");

        var payload = new
        {
            model = feature.Model,
            max_tokens = feature.MaxTokens,   // cap duro por feature (control de costo principal)
            system = feature.SystemPrompt,    // system prompt del servidor
            messages = new[] { new { role = "user", content = userContent } }
        };

        using var reqMsg = new HttpRequestMessage(HttpMethod.Post, "/v1/messages")
        {
            Content = JsonContent.Create(payload)
        };
        reqMsg.Headers.Add("x-api-key", _opt.ApiKey);          // la key solo se adjunta aquí
        reqMsg.Headers.Add("anthropic-version", _opt.Version);

        using var res = await _http.SendAsync(reqMsg, ct);
        res.EnsureSuccessStatusCode();

        await using var stream = await res.Content.ReadAsStreamAsync(ct);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);

        // Respuesta Anthropic: content = [ { type:"text", text:"..." }, ... ]
        var text = "";
        if (doc.RootElement.TryGetProperty("content", out var content) && content.ValueKind == JsonValueKind.Array)
        {
            foreach (var block in content.EnumerateArray())
            {
                if (block.TryGetProperty("type", out var t) && t.GetString() == "text")
                    text += block.GetProperty("text").GetString();
            }
        }

        // TODO(Fase 1): registrar tokens REALES de usage (input/output) devueltos por Anthropic
        //               para la cuota, no estimados.
        return text.Trim();
    }
}
