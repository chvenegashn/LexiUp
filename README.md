# LexiUp Proxy (.NET 8)

Proxy de IA entre el cliente LexiUp (PWA / iOS Capacitor) y la API de Anthropic.
Oculta la API key, es dueño de los system prompts, y aplica caps de tokens/entrada por feature.

> Diseño y decisiones: ver [`docs/adr/0001-proxy-ia-dotnet.md`](docs/adr/0001-proxy-ia-dotnet.md).
> Este es el **esqueleto de Fase 1** (endpoint `/v1/ai/example` end-to-end). Los stubs de
> auth/attestation/cuota están marcados con `TODO(Fase 1)` en `Program.cs`.

## Requisitos

- **.NET 8 SDK** (el entorno actual solo tiene 3.1; instálalo desde https://dotnet.microsoft.com/download/dotnet/8.0).

## Configuración

La API key **no** se guarda en código ni en `appsettings.json`. Usa user-secrets en dev:

```bash
dotnet user-secrets init
dotnet user-secrets set "Anthropic:ApiKey" "sk-ant-..."
```

En producción, usa una variable de entorno o Key Vault:

```bash
export Anthropic__ApiKey="sk-ant-..."
```

## Ejecutar

```bash
dotnet restore
dotnet run
```

## Probar

```bash
curl -s http://localhost:5000/health

curl -s -X POST http://localhost:5000/v1/ai/example \
  -H "Content-Type: application/json" \
  -d '{"verb":"deploy","kind":"regular"}'
# -> {"sentence":"They deployed the new release last Friday without any issues."}
```

## Estructura

```
Program.cs                 endpoints + pipeline (CORS, ProblemDetails, stubs de auth/cuota)
Ai/AiFeatures.cs           registro de features: system prompt + caps (server-side)
Services/AnthropicClient.cs único lugar con la key; habla con Anthropic
Services/AnthropicOptions.cs configuración del upstream
Models/Dtos.cs             DTOs de request/response (parámetros tipados, no prompt libre)
```

## Pendiente de Fase 1 (ver ADR)

- Emisión de JWT en `/v1/auth/device` **gateada por App Attest / Play Integrity**.
- Middleware de cuota **atómica** por tier + presupuesto segmentado.
- Endpoints `vocab`, `phrase`, `translate` y `tutor` (SSE con cancelación).
- Caché de ejemplos/vocab (`ai_cache`).
- Borde/WAF delante.
