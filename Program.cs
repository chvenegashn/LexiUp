using System.Security.Claims;
using System.Text;
using LexiUp.Proxy.Ai;
using LexiUp.Proxy.Auth;
using LexiUp.Proxy.Cache;
using LexiUp.Proxy.Models;
using LexiUp.Proxy.Quota;
using LexiUp.Proxy.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);
var cfg = builder.Configuration;

// --- Opciones (secretos vía user-secrets / variables de entorno, NUNCA en código) ---
builder.Services.Configure<AnthropicOptions>(cfg.GetSection("Anthropic"));
builder.Services.Configure<JwtOptions>(cfg.GetSection("Jwt"));
builder.Services.Configure<QuotaOptions>(cfg.GetSection("Quota"));
builder.Services.Configure<BudgetOptions>(cfg.GetSection("Budget"));
builder.Services.AddSingleton(sp => sp.GetRequiredService<IOptions<QuotaOptions>>().Value);

// --- Servicios ---
builder.Services.AddHttpClient<AnthropicClient>();
builder.Services.AddSingleton<IAttestationVerifier, StubAttestationVerifier>();
builder.Services.AddSingleton<ITokenService, JwtTokenService>();
builder.Services.AddSingleton<IUsageStore, InMemoryUsageStore>();     // TODO(prod): PostgreSQL/Redis
builder.Services.AddSingleton<IBudgetGuard, InMemoryBudgetGuard>();
builder.Services.AddSingleton<IResponseCache, InMemoryResponseCache>();
builder.Services.AddProblemDetails();

// --- CORS: allowlist explícita ---
var origins = cfg.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddPolicy("lexiup", p => p.WithOrigins(origins).AllowAnyHeader().WithMethods("GET", "POST")));

// --- Auth JWT (algoritmo FIJADO en servidor: solo HS256; TODO prod RS256/EdDSA) ---
var jwt = cfg.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
var keyMaterial = jwt.SigningKey.Length >= 32 ? jwt.SigningKey : new string('x', 32); // fallback para no crashear /health sin secreto
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
{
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

// --- Auth: emisión de JWT de dispositivo (GATEADA por attestation) ---
app.MapPost("/v1/auth/device", async (
    DeviceAuthRequest req, IAttestationVerifier attest, ITokenService tokens, CancellationToken ct) =>
{
    var v = await attest.VerifyAsync(req.Platform ?? "", req.AttestationToken ?? "", ct);
    if (!v.Ok) return Results.Json(new { error = "attestation_failed" }, statusCode: 401);

    // TODO(Fase 2): tier real desde purchases (StoreKit). Por ahora, free.
    const string tier = "free";
    var token = tokens.Issue(v.DeviceId, tier, tokenVersion: 1);
    return Results.Ok(new DeviceAuthResponse(token, tier));
});

// --- Helpers de servicios para los endpoints de IA ---
IResult ValidationError(string field, string msg) =>
    Results.ValidationProblem(new Dictionary<string, string[]> { [field] = [msg] });

// example (cacheable)
app.MapPost("/v1/ai/example", async (
    ExampleRequest req, ClaimsPrincipal user,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic, IResponseCache cache,
    CancellationToken ct) =>
{
    var f = AiFeatures.Example;
    if (string.IsNullOrWhiteSpace(req.Verb) || req.Verb.Length > f.MaxInputChars)
        return ValidationError("verb", "Verbo requerido y dentro del límite.");
    var kind = string.IsNullOrWhiteSpace(req.Kind) ? "regular" : req.Kind!.Trim();
    var content = $"Verbo: <verb>{req.Verb.Trim()}</verb>\nTipo: <kind>{kind}</kind>";
    var cacheKey = IResponseCache.Hash(req.Verb.Trim(), kind);
    return await AiEndpoints.RunJsonAsync(user, f, content, usage, budget, quota, anthropic, log, cache, cacheKey, ct);
}).RequireAuthorization();

// vocab (cacheable)
app.MapPost("/v1/ai/vocab", async (
    VocabRequest req, ClaimsPrincipal user,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic, IResponseCache cache,
    CancellationToken ct) =>
{
    var f = AiFeatures.Vocab;
    if (string.IsNullOrWhiteSpace(req.Level) || req.Level.Length > f.MaxInputChars)
        return ValidationError("level", "Nivel requerido.");
    var count = Math.Clamp(req.Count, 1, 10);   // cap de tamaño
    var content = $"Nivel: <level>{req.Level.Trim()}</level>\nCantidad: <count>{count}</count>";
    var cacheKey = IResponseCache.Hash(req.Level.Trim(), count.ToString());
    return await AiEndpoints.RunJsonAsync(user, f, content, usage, budget, quota, anthropic, log, cache, cacheKey, ct);
}).RequireAuthorization();

// phrase (cacheable)
app.MapPost("/v1/ai/phrase", async (
    PhraseRequest req, ClaimsPrincipal user,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic, IResponseCache cache,
    CancellationToken ct) =>
{
    var f = AiFeatures.Phrase;
    if (string.IsNullOrWhiteSpace(req.Category) || req.Category.Length > f.MaxInputChars)
        return ValidationError("category", "Categoría requerida.");
    var content = $"Categoría: <category>{req.Category.Trim()}</category>";
    var cacheKey = IResponseCache.Hash(req.Category.Trim());
    return await AiEndpoints.RunJsonAsync(user, f, content, usage, budget, quota, anthropic, log, cache, cacheKey, ct);
}).RequireAuthorization();

// translate (NO cacheable: contenido de usuario)
app.MapPost("/v1/ai/translate", async (
    TranslateRequest req, ClaimsPrincipal user,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic,
    CancellationToken ct) =>
{
    var f = AiFeatures.Translate;
    if (string.IsNullOrWhiteSpace(req.Text) || req.Text.Length > f.MaxInputChars)
        return ValidationError("text", "Texto requerido y dentro del límite.");
    var content = $"<text>{req.Text.Trim()}</text>";
    return await AiEndpoints.RunJsonAsync(user, f, content, usage, budget, quota, anthropic, log, cache: null, cacheKey: null, ct);
}).RequireAuthorization();

// tutor (SSE)
app.MapPost("/v1/ai/tutor", async (
    HttpContext ctx, TutorRequest req,
    IUsageStore usage, IBudgetGuard budget, QuotaOptions quota, AnthropicClient anthropic) =>
{
    await AiEndpoints.RunTutorAsync(ctx, req, usage, budget, quota, anthropic, log);
}).RequireAuthorization();

app.Run();

public partial class Program { }   // para pruebas/host
