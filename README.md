# LexiUp Proxy (.NET 8)

Proxy de IA entre el cliente LexiUp (PWA / iOS Capacitor) y la API de Anthropic.
Oculta la API key, es dueño de los system prompts, y aplica auth + cuota + presupuesto + caché.

> Diseño y decisiones: ver [`docs/adr/0001-proxy-ia-dotnet.md`](docs/adr/0001-proxy-ia-dotnet.md).
> Despliegue en Railway: ver [`docs/deploy-railway.md`](docs/deploy-railway.md).
> Cliente que lo consume: **`lexiup-react`** (rama `react` del mismo repo) — ver su
> [`README.md`](../lexiup-react/README.md) y `src/lib/ai.ts`.

## Estado (Fase 1)

Backend **completo y ejecutable** con implementaciones reales; lo que necesita infra externa
queda como stub pluggable (marcado `TODO`):

| Pieza | Estado |
|---|---|
| Endpoints por feature: `example`, `vocab`, `phrase`, `translate` | ✅ |
| Tutor `tutor` con streaming SSE (cancela upstream si el cliente corta) | ✅ |
| Auth JWT (HS256, alg fijado) + `/v1/auth/device` gateado por attestation | ✅ |
| Cuota **atómica** por tier/feature (CAS) + presupuesto **segmentado** por tier | ✅ |
| Caché de ejemplos/vocab · CORS allowlist · errores saneados | ✅ |
| **Fase 3** — Cuota/presupuesto sobre **Redis** (multi-réplica, `Store:Backend`) | ✅ |
| **Fase 3** — Observabilidad: métricas + alertas de gasto + `/v1/admin/usage` | ✅ |
| **Fase 3** — Moderación heurística (translate/tutor) | ✅ |
| **Fase 2** — Sign in with Apple + tier Pro anclado a `apple:sub` | ✅ backend |
| **Fase 2** — Verificación StoreKit 2 (`original_transaction_id` UNIQUE) + Server Notifications | ✅ backend |
| Validación real de App Attest / Play Integrity, Apple ID y recibos | 🔸 stubs pluggables |
| Persistencia PostgreSQL (usuarios/purchases/ai_cache) | 🔸 pendiente |
| Plugin StoreKit iOS + paywall (Xcode/App Store Connect) | 🔸 scaffold (`docs/client/`) |
| Cliente **React** (`lexiup-react`, rama `react`) implementa el contrato completo (`example/vocab/phrase/translate/tutor` + JWT device) en `src/lib/ai.ts` | ✅ código listo, apunta a `VITE_PROXY_URL` |
| Cliente **vanilla** (`lexiup-pwa`, producción) sigue llamando a Anthropic directo | 🔸 se retira en el corte (Fase 5 de la migración React) |
| Proxy desplegado en infra real (Railway/Cloud Run/VPS) | ⬜ pendiente — bloquea activar el cliente React |

## Requisitos

- **.NET 8 SDK** (`~/.dotnet`, ya instalado).

## Configuración (secretos, nunca en código)

```bash
dotnet user-secrets init
dotnet user-secrets set "Anthropic:ApiKey" "sk-ant-..."
dotnet user-secrets set "Jwt:SigningKey" "<clave-aleatoria-de-32+-chars>"
```

En producción: variables de entorno / Key Vault (`Anthropic__ApiKey`, `Jwt__SigningKey`).

## Ejecutar y probar

```bash
dotnet run
```

```bash
# 1) obtener token de dispositivo (attestation stub acepta tokens >=16 chars)
TOKEN=$(curl -s -X POST localhost:5081/v1/auth/device \
  -H "Content-Type: application/json" \
  -d '{"platform":"ios","attestationToken":"valid-attestation-token-123456"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")

# 2) usar un endpoint de IA
curl -s -X POST localhost:5081/v1/ai/example \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"verb":"deploy","kind":"regular"}'
```

## Endpoints

| Método | Ruta | Auth | Notas |
|---|---|---|---|
| GET | `/health` | — | liveness |
| POST | `/v1/auth/device` | — | attestation → JWT (free) |
| POST | `/v1/auth/apple` | — | Sign in with Apple → JWT (ancla Pro) |
| POST | `/v1/purchases/verify` | JWT | verifica StoreKit → otorga Pro (UNIQUE) |
| POST | `/v1/purchases/notifications` | — | webhook App Store Server Notifications V2 |
| POST | `/v1/ai/example` | JWT | cacheable |
| POST | `/v1/ai/vocab` | JWT | cacheable, `count` cap 10 |
| POST | `/v1/ai/phrase` | JWT | cacheable |
| POST | `/v1/ai/translate` | JWT | no cache (contenido de usuario) |
| POST | `/v1/ai/tutor` | JWT | SSE, límite de turnos/longitud, moderación |
| GET | `/v1/admin/usage` | `X-Admin-Key` | snapshot de métricas de uso |

## Escalar a Redis (Fase 3)

Para cuota/presupuesto compartidos entre réplicas, cambia el backend:

```bash
export Store__Backend=redis
export Store__Redis="127.0.0.1:6379,abortConnect=false"   # usa 127.0.0.1, no localhost (IPv6)
export Admin__Key="<clave-admin>"
```

Con `Store:Backend=memory` (por defecto) todo corre sin dependencias externas.

Códigos: `401` sin/inválido token · `400` validación · `429` cuota agotada · `503` presupuesto del tier agotado · `502` fallo upstream (saneado).

## Estructura

```
Program.cs              pipeline + endpoints (auth, cuota, presupuesto, caché)
Ai/AiFeatures.cs        registro de features (prompt + caps server-side)
Ai/AiEndpoints.cs       runner compartido + tutor SSE
Auth/                   attestation (stub) + JWT (emisión/validación)
Quota/                  cuota atómica + presupuesto segmentado
Cache/                  caché de respuestas
Services/               AnthropicClient (único con la key) + opciones
Models/Dtos.cs          DTOs tipados
```

## Pendiente para producción (ver ADR)

- Attestation real (App Attest / Play Integrity) en la emisión del token.
- PostgreSQL (usuarios, `usage_daily`, `ai_cache`, `purchases`) + Redis para multi-réplica.
- JWT a RS256/EdDSA con clave en Key Vault + rotación por `kid`.
- Fase 2: Sign in with Apple, StoreKit 2, tier Pro, paywall.
- Borde/WAF; rewire de las 7 llamadas del cliente.
