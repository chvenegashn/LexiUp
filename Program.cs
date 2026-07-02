using LexiUp.Proxy.Ai;
using LexiUp.Proxy.Models;
using LexiUp.Proxy.Services;

var builder = WebApplication.CreateBuilder(args);

// --- Configuración ---
// La API key se lee de configuración (user-secrets / variable de entorno Anthropic__ApiKey),
// NUNCA del código ni del cliente.
builder.Services.Configure<AnthropicOptions>(builder.Configuration.GetSection("Anthropic"));

// Cliente tipado hacia Anthropic (destino fijo -> evita SSRF).
builder.Services.AddHttpClient<AnthropicClient>();

// CORS: allowlist explícita. Nunca reflejar Origin arbitrario ni usar "*" con credenciales.
// (CORS no protege contra clientes no-navegador; la defensa real es auth + attestation.)
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddPolicy("lexiup", p => p
    .WithOrigins(allowedOrigins)
    .AllowAnyHeader()
    .WithMethods("GET", "POST")));

builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseCors("lexiup");

// TODO(Fase 1): middleware de autenticación JWT (EdDSA/RS256, alg fijado en servidor, TTL corto).
// TODO(Fase 1): emisión de token en /v1/auth/device GATEADA por App Attest / Play Integrity;
//               el device_id se deriva del veredicto de attestation, no lo elige el cliente.
// TODO(Fase 1): middleware de cuota ATÓMICA por tier ANTES de gastar tokens
//               (UPDATE usage_daily SET calls=calls+1 WHERE calls < limit RETURNING) + presupuesto segmentado.

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

// --- Endpoint por feature: ejemplo de oración para un verbo ---
// El servidor es dueño del system prompt; el cliente solo manda parámetros tipados.
app.MapPost("/v1/ai/example", async (
    ExampleRequest req,
    AnthropicClient anthropic,
    ILoggerFactory lf,
    CancellationToken ct) =>
{
    var log = lf.CreateLogger("ai.example");
    var feature = AiFeatures.Example;

    // Validación de entrada: campo requerido + cap de longitud (evita abuso de input).
    if (string.IsNullOrWhiteSpace(req.Verb) || req.Verb.Length > feature.MaxInputChars)
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["verb"] = ["Verbo requerido y dentro del límite de longitud."]
        });

    var kind = string.IsNullOrWhiteSpace(req.Kind) ? "regular" : req.Kind!.Trim();

    // El texto del usuario va delimitado como CONTENIDO, nunca como instrucciones.
    var userContent = $"Verbo: <verb>{req.Verb.Trim()}</verb>\nTipo: <kind>{kind}</kind>";

    try
    {
        var sentence = await anthropic.CompleteAsync(feature, userContent, ct);
        return Results.Ok(new ExampleResponse(sentence));
    }
    catch (OperationCanceledException)
    {
        // El cliente cortó; el CancellationToken ya canceló la generación en Anthropic.
        return Results.StatusCode(499);
    }
    catch (Exception ex)
    {
        // Error genérico y saneado: nunca reenviar el error crudo de Anthropic
        // ni filtrar la API key o el system prompt.
        log.LogError(ex, "Fallo en /v1/ai/example");
        return Results.Problem("No se pudo generar el ejemplo.", statusCode: StatusCodes.Status502BadGateway);
    }
});

app.Run();
