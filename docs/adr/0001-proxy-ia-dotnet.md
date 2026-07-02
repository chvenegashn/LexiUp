# ADR-0001: Proxy de IA en .NET 8 entre el cliente LexiUp y Anthropic

**Status:** Proposed
**Date:** 2026-07-01
**Deciders:** César H. Venegas (dueño/arquitecto)

## Context

LexiUp es una app educativa de inglés para IT (PWA single-file `www/index.html` + app iOS vía Capacitor 8, `appId: com.lexiup.app`). Hoy hace **7 llamadas directas** desde el cliente a `https://api.anthropic.com/v1/messages` con la **API key inyectada por el entorno del artifact**. Funciones de IA: ejemplos de verbos, generación de vocabulario, generación de frases de trabajo, traducción de "mis frases", y el tutor conversacional "Alex" (multi-turno).

Este esquema es **inviable para tiendas**: en una PWA/app pública la key quedaría expuesta en el tráfico o simplemente no existiría. Además, el modelo de negocio objetivo es **freemium ($6.99–9.99)**, donde el uso de IA es el principal costo variable y el diferenciador Free/Pro.

**Fuerzas en juego:**
- Seguridad: la API key no puede vivir en el cliente.
- Costo: un proxy de LLM abierto puede generar factura ilimitada y abuso.
- Negocio: hace falta medir consumo y cortar Free/Pro.
- Restricciones: arranque **barato e incremental**; stack del dueño = **.NET 8 + PostgreSQL**; no pintarse en una esquina.
- Plazo: lo mínimo que **desbloquee publicar en tiendas de forma segura**.

Este ADR integra el diseño de arquitectura y los hallazgos de una **revisión de seguridad adversarial** previa.

## Decision

Introducir un **proxy backend en ASP.NET 8 (minimal API)** entre el cliente y Anthropic, con **endpoints por feature** (el servidor es dueño de los system prompts), **autenticación por JWT de dispositivo cuya emisión está gateada por attestation** (App Attest / Play Integrity), **cuotas atómicas por tier** con **presupuesto segmentado**, y la API key alojada en un secret store del servidor. El cliente deja de llamar a Anthropic directamente.

```
Cliente PWA/iOS ──HTTPS+JWT──▶ Proxy ASP.NET 8 ──x-api-key──▶ Anthropic Messages
                               · valida JWT (attestation en emisión)
                               · system prompts server-side + caps
                               · cuota/rate-limit atómicos
                               · key en Key Vault
                               └─▶ PostgreSQL (users, usage, cache, purchases)
```

## Options Considered

### Option A: Passthrough delgado (`/v1/ai/messages` genérico)

| Dimensión | Evaluación |
|-----------|------------|
| Complejidad | Baja |
| Costo | Alto riesgo (abuso) |
| Escalabilidad | Buena |
| Familiaridad del equipo | Alta |

**Pros:** cambios mínimos en el cliente (solo cambiar URL + quitar key); rápido de construir.
**Cons:** el cliente puede mandar prompts arbitrarios → tu key pagada se usa como "Claude gratis" de propósito general; sin caché; control de costo débil.

### Option B: Endpoints por feature (system prompts en el servidor) — **ELEGIDA**

| Dimensión | Evaluación |
|-----------|------------|
| Complejidad | Media |
| Costo | Bajo (caps + caché) |
| Escalabilidad | Buena (stateless) |
| Familiaridad del equipo | Alta (.NET 8 / PostgreSQL) |

Endpoints: `/v1/ai/example`, `/v1/ai/vocab`, `/v1/ai/phrase`, `/v1/ai/translate`, `/v1/ai/tutor` (SSE). El cliente manda solo parámetros tipados + texto delimitado como "contenido, no instrucciones".

**Pros:** elimina el vector de abuso de prompt libre; permite caché (ejemplos/vocab reutilizables entre usuarios → gran palanca de costo); analítica por feature; caps de `max_tokens`/input por feature.
**Cons:** acopla el servidor a las features (cada feature nueva = cambio en servidor); algo más de trabajo inicial.

### Option C: Sin backend (seguir en cliente)

Descartada: imposible ocultar la key ni controlar costo; no publicable de forma segura.

## Trade-off Analysis

El trade-off central es **acoplamiento vs. seguridad/costo**. El passthrough (A) es más simple pero convierte el proxy en un LLM de propósito general gratuito atado a tu tarjeta; detectar el abuso a posteriori es frágil. Los endpoints por feature (B) aceptan acoplamiento a cambio de que el servidor controle el prompt, el tamaño y el costo por request — la contención de daño es estructural, no reactiva.

Segundo trade-off: **fricción de identidad vs. abuso**. La identidad anónima "sin login" es ideal para adopción, pero la revisión de seguridad mostró que **sin attestation en la emisión del token, es un grifo de identidades infinitas** que anula toda cuota. Por eso la attestation (App Attest/Play Integrity) sube a Fase 1 y la web (sin App Attest) se trata con cuota más estricta + reto de humanidad.

Tercer trade-off: **simplicidad de presupuesto vs. disponibilidad**. Un único circuit breaker global de $ es simple pero es también un vector de auto-DoS (un atacante agota el pozo y niega servicio a los Pro que pagaron). Se opta por **presupuesto segmentado por tier** con el breaker global solo como último recurso.

## Consequences

**Se vuelve más fácil:**
- Publicar en tiendas sin exponer la key y con costo acotado.
- Medir consumo y cortar Free/Pro (paywall = cuota por tier).
- Cachear features deterministas → costo casi nulo tras la 1ª vez.
- Evolucionar features de IA desde el servidor sin actualizar la app.

**Se vuelve más difícil:**
- Cada feature de IA nueva requiere un cambio en el servidor.
- Hay que operar infraestructura (proxy, Postgres, secretos, borde/WAF).
- El streaming SSE añade complejidad (cancelación, límites de conexión).

**Habrá que revisitar:**
- Migrar rate-limit/cuota a Redis cuando escale a múltiples réplicas (el incremento atómico en Postgres cubre el inicio).
- Cuentas reales (Sign in with Apple) para anclar Pro entre dispositivos (Fase 2).
- Retención/privacidad de datos (app educativa, posibles menores → COPPA/GDPR-K).

## Action Items

### Fase 1 — MVP seguro para tiendas
1. [x] Esqueleto ASP.NET 8 (minimal API) con `/v1/ai/example` end-to-end
2. [~] API key por secretos (user-secrets/env); errores y logs saneados. _Falta Key Vault en prod._
3. [~] `/v1/auth/device` gateado por attestation; `device_id` derivado del token, no del cliente. _Verificador es STUB — falta App Attest/Play Integrity reales._
4. [~] JWT (`alg` HS256 fijado en servidor), TTL corto, `token_version`. _Falta RS256/EdDSA + refresh + Key Vault._
5. [x] System prompts server-side + caps de `max_tokens` e input por feature; texto de usuario delimitado
6. [~] Cuota **atómica** (CAS) + **presupuesto segmentado por tier** + circuit breaker. _In-memory; falta PostgreSQL/Redis._
7. [x] Caché de ejemplos/vocab (key = hash de parámetros normalizados). _In-memory; falta tabla `ai_cache`._
8. [x] Endpoints restantes + `/v1/ai/tutor` con SSE (propaga `CancellationToken` a Anthropic)
9. [~] CORS allowlist explícita. _Falta borde/WAF._
10. [ ] Cliente: cambiar las 7 `fetch` al proxy (requiere proxy desplegado con URL real)

### Fase 2 — Monetización
11. [x] Sign in with Apple + StoreKit 2: `/v1/auth/apple`, `/v1/purchases/verify` (con `original_transaction_id` **UNIQUE** → 409), `/v1/purchases/notifications` (refunds/revocaciones). _Verificadores STUB — falta firma real de Apple._
12. [~] Tier Pro server-side (recalculado en cada auth). _Falta el paywall en la app + plugin StoreKit iOS (scaffold en `docs/client/`)._

### Fase 3 — Endurecer/escalar
13. [x] Redis para cuota/presupuesto multi-réplica (atómico vía Lua; selectable por `Store:Backend`)
14. [x] Observabilidad: métricas de uso/tokens + alertas de gasto (80% del budget) + `/v1/admin/usage`
15. [~] Moderación heurística (translate/tutor) antes de gastar tokens. _Falta clasificador real + política de privacidad/retención._

## Referencias
- Diseño de arquitectura y revisión de seguridad adversarial: sesión de trabajo 2026-07-01.
- Modelo de datos (PostgreSQL): `users(tier, pro_expires_at, apple_sub)`, `devices(attested, token_version)`, `usage_daily(feature, calls, in_tokens, out_tokens)`, `ai_cache(feature, key, response)`, `purchases(original_transaction_id UNIQUE, status)`.
