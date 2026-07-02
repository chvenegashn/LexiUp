using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Json;
using LexiUp.Proxy.Cache;
using LexiUp.Proxy.Models;
using LexiUp.Proxy.Moderation;
using LexiUp.Proxy.Observability;
using LexiUp.Proxy.Quota;
using LexiUp.Proxy.Services;

namespace LexiUp.Proxy.Ai;

/// <summary>Lógica compartida de los endpoints de IA: identidad, cuota, presupuesto, caché, métricas, errores saneados.</summary>
public static class AiEndpoints
{
    private static (string userId, string tier) Identity(ClaimsPrincipal u)
        => (u.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "anon", u.FindFirstValue("tier") ?? "free");

    /// <summary>Runner no-streaming: caché → cuota atómica → presupuesto → Anthropic → métricas/registro.</summary>
    public static async Task<IResult> RunJsonAsync(
        ClaimsPrincipal user, AiFeature feature, object userContent,
        IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic, IUsageMetrics metrics,
        ILogger log, IResponseCache? cache, string? cacheKey, CancellationToken ct)
    {
        var (userId, tier) = Identity(user);

        if (cache is not null && cacheKey is not null && cache.TryGet(feature.Name, cacheKey, out var hit))
        {
            metrics.RecordCall(feature.Name, tier, userId, 0, 0, cached: true);
            return Results.Ok(new TextResponse(hit));
        }

        // Cuota ATÓMICA antes de gastar tokens (anti-abuso).
        if (!usage.TryConsume(userId, feature.Name, quota.LimitFor(tier, feature.Name)))
            return Results.Json(new { error = "quota_exceeded" }, statusCode: 429);

        // Presupuesto SEGMENTADO por tier (no un pozo global -> evita auto-DoS).
        if (!budget.CanSpend(tier))
            return Results.Json(new { error = "budget_exhausted" }, statusCode: 503);

        var messages = new[] { new { role = "user", content = userContent } };
        try
        {
            var r = await anthropic.CompleteAsync(feature, messages, ct);
            budget.Record(tier, r.InputTokens + r.OutputTokens);   // tokens REALES de usage
            metrics.RecordCall(feature.Name, tier, userId, r.InputTokens, r.OutputTokens, cached: false);
            if (cache is not null && cacheKey is not null) cache.Set(feature.Name, cacheKey, r.Text);
            return Results.Ok(new TextResponse(r.Text));
        }
        catch (OperationCanceledException) { return Results.StatusCode(499); }
        catch (Exception ex)
        {
            // Nunca filtrar la key, el error crudo de Anthropic ni el system prompt.
            log.LogError(ex, "Fallo IA feature={Feature}", feature.Name);
            return Results.Problem("No se pudo completar la solicitud de IA.", statusCode: 502);
        }
    }

    /// <summary>Tutor "Alex" por SSE. Modera, valida, cuota/presupuesto, y propaga cancelación al upstream.</summary>
    public static async Task RunTutorAsync(
        HttpContext ctx, TutorRequest req,
        IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic,
        IUsageMetrics metrics, IContentModerator moderator, ILogger log)
    {
        var feature = AiFeatures.Tutor;
        var (userId, tier) = Identity(ctx.User);

        if (req.Turns is null || req.Turns.Length == 0 || req.Turns.Length > 20)
        { ctx.Response.StatusCode = 400; await ctx.Response.WriteAsJsonAsync(new { error = "turns_invalid" }); return; }
        foreach (var t in req.Turns)
        {
            if ((t.Content?.Length ?? 0) > feature.MaxInputChars)
            { ctx.Response.StatusCode = 400; await ctx.Response.WriteAsJsonAsync(new { error = "turn_too_long" }); return; }
            if (t.Role != "assistant" && !moderator.IsAllowed(t.Content ?? "", out _))
            { ctx.Response.StatusCode = 400; await ctx.Response.WriteAsJsonAsync(new { error = "moderation_blocked" }); return; }
        }

        if (!usage.TryConsume(userId, feature.Name, quota.LimitFor(tier, feature.Name)))
        { ctx.Response.StatusCode = 429; await ctx.Response.WriteAsJsonAsync(new { error = "quota_exceeded" }); return; }
        if (!budget.CanSpend(tier))
        { ctx.Response.StatusCode = 503; await ctx.Response.WriteAsJsonAsync(new { error = "budget_exhausted" }); return; }

        var messages = req.Turns.Select(t => new
        {
            role = t.Role == "assistant" ? "assistant" : "user",   // el rol lo normaliza el servidor
            content = t.Content ?? ""
        }).ToArray();

        ctx.Response.Headers.ContentType = "text/event-stream";
        ctx.Response.Headers.CacheControl = "no-cache";
        var ct = ctx.RequestAborted;   // si el cliente corta, cancela la generación en Anthropic
        var outChars = 0;
        try
        {
            await foreach (var delta in anthropic.StreamAsync(feature, messages, ct))
            {
                outChars += delta.Length;
                await ctx.Response.WriteAsync($"data: {JsonSerializer.Serialize(delta)}\n\n", ct);
                await ctx.Response.Body.FlushAsync(ct);
            }
            await ctx.Response.WriteAsync("data: [DONE]\n\n", ct);
        }
        catch (OperationCanceledException) { /* cliente cortó; upstream ya cancelado */ }
        catch (Exception ex) { log.LogError(ex, "Fallo tutor SSE"); /* no filtrar detalle al cliente */ }
        finally
        {
            var estOut = outChars / 4;   // estimación (el stream no trae usage exacto)
            budget.Record(tier, estOut);
            metrics.RecordCall(feature.Name, tier, userId, 0, estOut, cached: false);
        }
    }
}
