# LexiUp React — English Trainer

Migración de la PWA vanilla single-file (`lexiup-pwa/www/index.html`) a **Vite + React 19 + TypeScript + vite-plugin-pwa**. UI en español; contenido de estudio en inglés.

## Comandos

```bash
npm run dev        # dev server (127.0.0.1:5173 — esta máquina no resuelve "localhost")
npm run build      # tsc -b + vite build + Service Worker (dist/)
npm run test       # vitest (equivalencia con el vanilla)
npm run typecheck  # solo tipos
```

## Arquitectura

- `src/data/` — datasets extraídos 1:1 del vanilla con `scripts/extract-data.mjs` (1 495 verbos -ed, 200 irregulares, 5 131 palabras en 4 niveles, 12 temas incl. phrasal verbs, 118 frases de trabajo, 12 lecciones de gramática, 6 escenarios de diálogo). **No editar a mano**: si el vanilla cambia, re-ejecutar `node scripts/extract-data.mjs`.
- `src/lib/` — lógica de dominio portada del vanilla y tipada:
  - `verbs.ts` (clasificador `edSound` /ɪd·t·d/, `pastForm`, `whyText`), `decks.ts` (mazos y distractores), `srs.ts` (**Leitner 6 cajas**, intervalos 0/1/3/7/14/30), `daily.ts` (plan del día: 12 vencidos + 5 palabras + 3 frases), `similarity.ts` (Levenshtein para pronunciación/dictado), `search.ts`, `tts.ts` (motores dispositivo/online con fallback, ×3/×5), `reader.ts` (TXT/MD/PDF/EPUB), `backup.ts`, `storage.ts`, `ai.ts`.
  - Estado: mini-stores (`store.ts` + `useStore.ts` con `useSyncExternalStore`), sin Redux.
- `src/screens/` — Home (dashboard), Study, Section (filtros+modos), Player (estudio/examen/inverso/dictado para las 5 secciones + práctica diaria), Chat (Alex), Grammar, Reader, Settings.
- Navegación por estado (`src/state/nav.ts`), sin router; barra de pestañas inferior: Inicio · Estudiar · Alex · Ajustes.

## Contrato de datos (NO romper)

Lee/escribe las **mismas claves `lexiup:*`** que el vanilla (`src/lib/storage.ts`): `srs · daily · goal · myphrases · genphrases · genvocab · irregprog · voicecfg · theme · onboarded · textscale`, mismos formatos JSON. Si existe `window.storage` (Capacitor/artifact) se usa; si no, `localStorage`. El respaldo export/import es compatible en ambos sentidos (`BK_KEYS`).

> Nota: el vanilla desplegado en web nunca define `window.storage`, por lo que allí no persistía nada; esta versión sí persiste (localStorage).

## IA vía proxy

El cliente **nunca** llama a `api.anthropic.com`. Configura `VITE_PROXY_URL` (ver `.env.example`) apuntando al proxy .NET 8 (`lexiup-proxy`): `/v1/auth/device` → JWT, `/v1/ai/example|vocab|phrase|translate` y `/v1/ai/tutor` (SSE). Sin la variable, las funciones IA se muestran deshabilitadas con aviso y el resto de la app funciona 100 % offline.

## PWA

`vite-plugin-pwa` genera manifest + Service Worker (precache del shell y datasets, autoUpdate, runtime cache para Google Fonts). Iconos en `public/` (copiados del vanilla). Para Capacitor: apuntar `webDir` a `dist/`.

## Pendientes

- Motor de voz Piper WASM (el ajuste "piper" cae a voz del dispositivo por ahora).
- Swipe con View Transitions (hay swipe táctil básico y animaciones CSS).
- Corte de producción (Fase 5): cuando se valide a la par del vanilla, desplegar `dist/` en `lexiup.clxcoresystems.com`.

## Git

Repo propio contra el mismo remoto que `lexiup-pwa` y `lexiup-proxy` (`github.com/chvenegashn/LexiUp`),
en una **rama huérfana `react`** (sin historia compartida con `main`, mismo patrón que la rama `proxy`).
Pusheada a `origin/react`; sin PR abierta todavía — se abre/mergea en la Fase 5 (corte).

## Documentos relacionados

- `../LexiUp-React-Migracion-CHECKPOINT.md` — plan de migración por fases y estado general del proyecto.
- `../lexiup-pwa/www/LexiUp-README-tecnico.md` — arquitectura de la app vanilla (fuente de la lógica portada).
- `../lexiup-proxy/README.md` — endpoints y contrato del proxy de IA que consume `src/lib/ai.ts`.
