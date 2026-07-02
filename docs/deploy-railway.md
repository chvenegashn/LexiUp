# Desplegar el proxy en Railway

Guía paso a paso. El proxy ya trae `Dockerfile` y escucha en `$PORT` (lo que Railway inyecta),
así que Railway lo construye y arranca solo. Con el backend por defecto (`memory`) no necesitas
base de datos para el primer despliegue.

## 1. Crear cuenta
- Entra a https://railway.app y regístrate con **GitHub** (la misma cuenta `chvenegashn`).
- Railway da un crédito de prueba; un servicio siempre-encendido puede requerir el plan Hobby
  (~$5/mes) al agotarse. Para validar, el crédito inicial alcanza.

## 2. Crear el proyecto desde el repo
1. **New Project → Deploy from GitHub repo**.
2. Autoriza Railway a ver tu repo y elige **`chvenegashn/LexiUp`**.
3. En el servicio, abre **Settings → Source** y fija la **rama `proxy`** (ahí viven los archivos
   del proxy en la raíz). Railway detecta el `Dockerfile` y construye.

## 3. Variables de entorno (Settings → Variables)
Añade estas (los dobles guiones bajos mapean a la config .NET `Seccion:Clave`):

| Variable | Valor |
|---|---|
| `Anthropic__ApiKey` | tu key `sk-ant-...` de producción |
| `Jwt__SigningKey` | una clave aleatoria de 32+ chars (ver abajo) |
| `Admin__Key` | (opcional) clave para `/v1/admin/usage` |

Genera la clave JWT:
```bash
openssl rand -base64 32
```
**No** definas `PORT` — Railway lo pone automáticamente.

## 4. Dominio público
- **Settings → Networking → Generate Domain**.
- Obtienes algo como `https://lexiup-proxy-production.up.railway.app`.

## 5. Probar
```bash
curl https://<tu-dominio>.up.railway.app/health
# -> {"status":"ok"}

# token de dispositivo (attestation stub) + una llamada de IA:
TOKEN=$(curl -s -X POST https://<tu-dominio>/v1/auth/device \
  -H "Content-Type: application/json" \
  -d '{"platform":"ios","attestationToken":"valid-attestation-token-123456"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
curl -s -X POST https://<tu-dominio>/v1/ai/example \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"verb":"deploy","kind":"regular"}'
```

## 6. (Después) Redis y Postgres para producción
- **Redis:** en el proyecto, **New → Database → Redis**. Luego en el servicio del proxy añade:
  - `Store__Backend = redis`
  - `Store__Redis = ${{Redis.REDIS_URL}}`  (referencia a la variable del servicio Redis)
- **Postgres:** **New → Database → PostgreSQL** (para cuando migremos los stores a Postgres).

## 7. Redeploys
Cada push a la rama `proxy` dispara un redeploy automático. También hay botón **Deploy** manual.

---

Cuando tengas el dominio, avísame y hago el **rewire de las 7 llamadas del cliente** para que la
PWA apunte a esa URL.
