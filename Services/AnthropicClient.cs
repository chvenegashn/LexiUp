using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using LexiUp.Proxy.Ai;
using Microsoft.Extensions.Options;

namespace LexiUp.Proxy.Services;

/// <summary>Resultado de una llamada no-streaming, con tokens reales para cuota/presupuesto.</summary>
public sealed record AiResult(string Text, int InputTokens, int OutputTokens);

/// <summary>
/// Único punto donde vive la API key y donde se habla con Anthropic.
/// Aplica system prompt y caps del feature; el cliente nunca ve nada de esto.
/// </summary>
public sealed class AnthropicClient
{
    private readonly HttpClient _http;
    private readonly AnthropicOptions _opt;

    public AnthropicClient(HttpClient http, IOptions<AnthropicOptions> opt)
    {
        _opt = opt.Value;
        _http = http;
        _http.BaseAddress = new Uri(_opt.BaseUrl); // destino FIJO -> anti-SSRF
    }

    private HttpRequestMessage Build(object payload)
    {
        if (string.IsNullOrWhiteSpace(_opt.ApiKey))
            throw new InvalidOperationException("Falta Anthropic:ApiKey (user-secrets o Anthropic__ApiKey).");
        var msg = new HttpRequestMessage(HttpMethod.Post, "/v1/messages") { Content = JsonContent.Create(payload) };
        msg.Headers.Add("x-api-key", _opt.ApiKey);          // la key solo se adjunta aquí
        msg.Headers.Add("anthropic-version", _opt.Version);
        return msg;
    }

    /// <summary>Llamada no-streaming (example/vocab/phrase/translate).</summary>
    public async Task<AiResult> CompleteAsync(AiFeature feature, object messages, CancellationToken ct)
    {
        var payload = new { model = feature.Model, max_tokens = feature.MaxTokens, system = feature.SystemPrompt, messages };
        using var req = Build(payload);
        using var res = await _http.SendAsync(req, ct);
        res.EnsureSuccessStatusCode();

        await using var stream = await res.Content.ReadAsStreamAsync(ct);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
        var root = doc.RootElement;

        var text = new StringBuilder();
        if (root.TryGetProperty("content", out var content) && content.ValueKind == JsonValueKind.Array)
            foreach (var b in content.EnumerateArray())
                if (b.TryGetProperty("type", out var t) && t.GetString() == "text")
                    text.Append(b.GetProperty("text").GetString());

        int inTok = 0, outTok = 0;
        if (root.TryGetProperty("usage", out var usage))
        {
            if (usage.TryGetProperty("input_tokens", out var i)) inTok = i.GetInt32();
            if (usage.TryGetProperty("output_tokens", out var o)) outTok = o.GetInt32();
        }
        return new AiResult(text.ToString().Trim(), inTok, outTok);
    }

    /// <summary>Streaming SSE (tutor). Propaga el CancellationToken -> si el cliente corta, se deja de pagar.</summary>
    public async IAsyncEnumerable<string> StreamAsync(AiFeature feature, object messages, [EnumeratorCancellation] CancellationToken ct)
    {
        var payload = new { model = feature.Model, max_tokens = feature.MaxTokens, system = feature.SystemPrompt, messages, stream = true };
        using var req = Build(payload);
        using var res = await _http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
        res.EnsureSuccessStatusCode();

        await using var stream = await res.Content.ReadAsStreamAsync(ct);
        using var reader = new StreamReader(stream);
        while (!reader.EndOfStream)
        {
            ct.ThrowIfCancellationRequested();
            var line = await reader.ReadLineAsync(ct);
            if (string.IsNullOrEmpty(line) || !line.StartsWith("data:")) continue;
            var json = line["data:".Length..].Trim();
            if (json == "[DONE]") break;

            string? delta = null;
            try
            {
                using var ev = JsonDocument.Parse(json);
                if (ev.RootElement.TryGetProperty("type", out var ty) && ty.GetString() == "content_block_delta"
                    && ev.RootElement.TryGetProperty("delta", out var d)
                    && d.TryGetProperty("text", out var txt))
                    delta = txt.GetString();
            }
            catch (JsonException) { /* eventos no-JSON: ignorar */ }

            if (!string.IsNullOrEmpty(delta)) yield return delta;
        }
    }
}
