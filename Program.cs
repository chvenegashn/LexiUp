using System.Security.Claims;
using System.Text;
using LexiUp.Proxy.Ai;
using LexiUp.Proxy.Auth;
using LexiUp.Proxy.Cache;
using LexiUp.Proxy.Models;
using LexiUp.Proxy.Moderation;
using LexiUp.Proxy.Observability;
using LexiUp.Proxy.Purchases;
using LexiUp.Proxy.Quota;
using LexiUp.Proxy.Services;
using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using StackExchange.Redis;

var builder = WebApplication.CreateBuilder(args);
var cfg = builder.Configuration;

// Railway (y otros PaaS) inyectan el puerto en la variable PORT; hay que escuchar en 0.0.0.0:$PORT.
var port = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrEmpty(port)) builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// --- Opciones (secretos vía user-secrets / variables de entorno, NUNCA en código) ---
builder.Services.Configure<AnthropicOptions>(cfg.GetSection("Anthropic"));
builder.Services.Configure<JwtOptions>(cfg.GetSection("Jwt"));
builder.Services.Configure<QuotaOptions>(cfg.GetSection("Quota"));
builder.Services.Configure<BudgetOptions>(cfg.GetSection("Budget"));
builder.Services.AddSingleton(sp => sp.GetRequiredService<IOptions<QuotaOptions>>().Value);

// --- Servicios base ---
builder.Services.AddHttpClient<AnthropicClient>();
builder.Services.AddSingleton<IAttestationVerifier, StubAttestationVerifier>();
builder.Services.AddSingleton<ITokenService, JwtTokenService>();
builder.Services.AddSingleton<IResponseCache, InMemoryResponseCache>();
builder.Services.AddSingleton<IUsageMetrics, InMemoryUsageMetrics>();
builder.Services.AddSingleton<IContentModerator, HeuristicContentModerator>();
// Fase 2: entitlements Pro + verificadores (stubs pluggables)
builder.Services.AddSingleton<IEntitlementStore, InMemoryEntitlementStore>();
builder.Services.AddSingleton<IReceiptVerifier, StubReceiptVerifier>();
builder.Services.AddSingleton<IAppleIdVerifier, StubAppleIdVerifier>();
builder.Services.AddProblemDetails();

// --- Estado compartido: memory (dev) o Redis (multi-réplica) según config "Store" ---
var store = cfg.GetSection("Store").Get<StoreOptions>() ?? new StoreOptions();
if (store.Backend.Equals("redis", StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddSingleton<IConnectionMultiplexer>(ConnectionMultiplexer.Connect(store.Redis));
    builder.Services.AddSingleton<IUsageStore, RedisUsageStore>();
    builder.Services.AddSingleton<IBudgetGuard, RedisBudgetGuard>();
}
else
{
    builder.Services.AddSingleton<IUsageStore, InMemoryUsageStore>();
    builder.Services.AddSingleton<IBudgetGuard, InMemoryBudgetGuard>();
}

// --- CORS: allowlist explícita ---
var origins = cfg.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddPolicy("lexiup", p => p.WithOrigins(origins).AllowAnyHeader().WithMethods("GET", "POST")));

// --- Auth JWT (algoritmo FIJADO en servidor: solo HS256; TODO prod RS256/EdDSA) ---
var jwt = cfg.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
var keyMaterial = jwt.SigningKey.Length >= 32 ? jwt.SigningKey : new string('x', 32); // fallback para no crashear /health sin secreto
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
    o.MapInboundClaims = false;   // conserva "sub" tal cual (si no, ASP.NET lo remapea y la cuota cae en "anon")
    o.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true, ValidIssuer = jwt.Issuer,
        ValidateAudience = true, ValidAudience = jwt.Audience,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(keyMaterial)),
        ValidAlgorithms = [SecurityAlgorithms.HmacSha256]
    };
});
builder.Services.AddAuthorization();

var app = builder.Build();
app.UseCors("lexiup");
app.UseAuthentication();
app.UseAuthorization();

var log = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("proxy");

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

// --- Observabilidad: resumen de uso (protegido por X-Admin-Key) ---
app.MapGet("/v1/admin/usage", (HttpContext ctx, IUsageMetrics metrics) =>
{
    var adminKey = cfg["Admin:Key"];
    if (string.IsNullOrEmpty(adminKey) || ctx.Request.Headers["X-Admin-Key"] != adminKey)
        return Results.StatusCode(403);
    return Results.Ok(metrics.Snapshot());
});

// --- Auth: emisión de JWT de dispositivo (GATEADA por attestation) ---
app.MapPost("/v1/auth/device", async (
    DeviceAuthRequest req, IAttestationVerifier attest, ITokenService tokens, IEntitlementStore ent, CancellationToken ct) =>
{
    var v = await attest.VerifyAsync(req.Platform ?? "", req.AttestationToken ?? "", ct);
    if (!v.Ok) return Results.Json(new { error = "attestation_failed" }, statusCode: 401);
    var tier = ent.TierFor(v.DeviceId);   // los dispositivos anónimos suelen ser free; Pro requiere Apple
    return Results.Ok(new DeviceAuthResponse(tokens.Issue(v.DeviceId, tier, tokenVersion: 1), tier));
});

// --- Auth: Sign in with Apple (ancla el tier Pro entre dispositivos/reinstalaciones) ---
app.MapPost("/v1/auth/apple", (
    AppleAuthRequest req, IAppleIdVerifier apple, ITokenService tokens, IEntitlementStore ent) =>
{
    var sub = apple.VerifySubject(req.IdentityToken ?? "");
    if (string.IsNullOrEmpty(sub)) return Results.Json(new { error = "apple_verification_failed" }, statusCode: 401);
    var userId = "apple:" + sub;
    var tier = ent.TierFor(userId);
    return Results.Ok(new DeviceAuthResponse(tokens.Issue(userId, tier, tokenVersion: 1), tier));
});

// --- Compras: verificar transacción StoreKit 2 y otorgar Pro (server-side, nunca confiar en el cliente) ---
app.MapPost("/v1/purchases/verify", (
    VerifyPurchaseRequest req, ClaimsPrincipal user, IReceiptVerifier rv, IEntitlementStore ent, ITokenService tokens) =>
{
    var userId = user.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "";
    var tx = rv.Verify(req.SignedTransaction ?? "");
    if (tx is null) return Results.Json(new { error = "invalid_transaction" }, statusCode: 400);

    var g = ent.Grant(userId, tx);
    if (g == GrantResult.DuplicateForOtherUser)   // recibo compartido -> rechazo (hallazgo C3)
        return Results.Json(new { error = "txn_belongs_to_other_user" }, statusCode: 409);

    var tier = ent.TierFor(userId);
    return Results.Ok(new PurchaseResponse(tier, tokens.Issue(userId, tier, tokenVersion: 1))); // nuevo JWT con tier actualizado
}).RequireAuthorization();

// --- Compras: webhook de App Store Server Notifications V2 (refunds/revocaciones/renovaciones) ---
app.MapPost("/v1/purchases/notifications", (AppleNotificationRequest req, IReceiptVerifier rv, IEntitlementStore ent) =>
{
    var root = Jws.Payload(req.SignedPayload ?? "", out var doc);   // TODO(prod): validar firma de Apple
    using (doc)
    {
        if (root is not { } r) return Results.BadRequest();
        var type = r.TryGetProperty("notificationType", out var t) ? t.GetString() : null;
        if (r.TryGetProperty("data", out var data) && data.TryGetProperty("signedTransactionInfo", out var sti))
        {
            var tx = rv.Verify(sti.GetString() ?? "");
            if (tx is not null)
            {
                var status = type switch { "REFUND" or "REVOKE" => "revoked", "EXPIRED" => "expired", _ => "active" };
                ent.UpdateStatus(tx.OriginalTransactionId, status, tx.ExpiresDate);
            }
        }
        return Results.Ok();
    }
});

IResult ValidationError(string field, string msg) =>
    Results.ValidationProblem(new Dictionary<string, string[]> { [field] = [msg] });

// example (cacheable)
app.MapPost("/v1/ai/example", async (
    ExampleRequest req, ClaimsPrincipal user,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic, IUsageMetrics metrics,
    IResponseCache cache, CancellationToken ct) =>
{
    var f = AiFeatures.Example;
    if (string.IsNullOrWhiteSpace(req.Verb) || req.Verb.Length > f.MaxInputChars)
        return ValidationError("verb", "Verbo requerido y dentro del límite.");
    var kind = string.IsNullOrWhiteSpace(req.Kind) ? "regular" : req.Kind!.Trim();
    var content = $"Verbo: <verb>{req.Verb.Trim()}</verb>\nTipo: <kind>{kind}</kind>";
    var cacheKey = IResponseCache.Hash(req.Verb.Trim(), kind);
    return await AiEndpoints.RunJsonAsync(user, f, content, usage, budget, quota, anthropic, metrics, log, cache, cacheKey, ct);
}).RequireAuthorization();

// vocab (cacheable)
app.MapPost("/v1/ai/vocab", async (
    VocabRequest req, ClaimsPrincipal user,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic, IUsageMetrics metrics,
    IResponseCache cache, CancellationToken ct) =>
{
    var f = AiFeatures.Vocab;
    if (string.IsNullOrWhiteSpace(req.Level) || req.Level.Length > f.MaxInputChars)
        return ValidationError("level", "Nivel requerido.");
    var count = Math.Clamp(req.Count, 1, 10);   // cap de tamaño
    var content = $"Nivel: <level>{req.Level.Trim()}</level>\nCantidad: <count>{count}</count>";
    var cacheKey = IResponseCache.Hash(req.Level.Trim(), count.ToString());
    return await AiEndpoints.RunJsonAsync(user, f, content, usage, budget, quota, anthropic, metrics, log, cache, cacheKey, ct);
}).RequireAuthorization();

// phrase (cacheable)
app.MapPost("/v1/ai/phrase", async (
    PhraseRequest req, ClaimsPrincipal user,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic, IUsageMetrics metrics,
    IResponseCache cache, CancellationToken ct) =>
{
    var f = AiFeatures.Phrase;
    if (string.IsNullOrWhiteSpace(req.Category) || req.Category.Length > f.MaxInputChars)
        return ValidationError("category", "Categoría requerida.");
    var content = $"Categoría: <category>{req.Category.Trim()}</category>";
    var cacheKey = IResponseCache.Hash(req.Category.Trim());
    return await AiEndpoints.RunJsonAsync(user, f, content, usage, budget, quota, anthropic, metrics, log, cache, cacheKey, ct);
}).RequireAuthorization();

// translate (modera contenido de usuario; NO cacheable)
app.MapPost("/v1/ai/translate", async (
    TranslateRequest req, ClaimsPrincipal user,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic, IUsageMetrics metrics,
    IContentModerator moderator, CancellationToken ct) =>
{
    var f = AiFeatures.Translate;
    if (string.IsNullOrWhiteSpace(req.Text) || req.Text.Length > f.MaxInputChars)
        return ValidationError("text", "Texto requerido y dentro del límite.");
    if (!moderator.IsAllowed(req.Text, out var reason))
        return Results.Json(new { error = "moderation_blocked", reason }, statusCode: 400);
    var content = $"<text>{req.Text.Trim()}</text>";
    return await AiEndpoints.RunJsonAsync(user, f, content, usage, budget, quota, anthropic, metrics, log, cache: null, cacheKey: null, ct);
}).RequireAuthorization();

// tutor (SSE, con moderación de turnos)
app.MapPost("/v1/ai/tutor", async (
    HttpContext ctx, TutorRequest req,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic,
    IUsageMetrics metrics, IContentModerator moderator) =>
{
    await AiEndpoints.RunTutorAsync(ctx, req, usage, budget, quota, anthropic, metrics, moderator, log);
}).RequireAuthorization();

app.Run();

public partial class Program { }   // para pruebas/host
