# LexiUp — PWA instalable (vanilla, en producción)

App de una sola página para practicar inglés: pronunciación de **-ed**, verbos **irregulares**, **vocabulario** por nivel y **temas** por dominio, con audio (TTS), ejemplos por IA y **evaluación de pronunciación** por micrófono.

> Hay una migración a React + TypeScript en marcha (`../../lexiup-react/`, Fases 0–4 completas) que
> reemplazará esta versión en el corte de producción (Fase 5). Mientras tanto, esta sigue siendo la
> app real en `lexiup.clxcoresystems.com` — ver `../../LexiUp-React-Migracion-CHECKPOINT.md`.

## Contenido del paquete
- `index.html` — la app (enlaza manifest, iconos y service worker reales)
- `manifest.webmanifest` — metadatos de instalación
- `sw.js` — service worker (offline + caché)
- `icon-192.png`, `icon-512.png`, `icon-180.png`, `maskable-512.png` — iconos

> El micrófono (evaluar pronunciación) y las voces "en línea/Piper" **solo funcionan sobre HTTPS**, no abriendo el archivo con `file://`. Por eso hay que publicarla.

## Publicar (elige una)

### A) Netlify Drop (lo más rápido, sin cuenta de git)
1. Entra a https://app.netlify.com/drop
2. Arrastra **la carpeta `lexiup-pwa` completa**.
3. Te da una URL `https://…netlify.app`. Ábrela en Chrome o en el móvil.

### B) GitHub Pages
1. Crea un repo (p. ej. `lexiup`) y sube **todos** los archivos de esta carpeta a la raíz.
2. Settings → Pages → Source: `Deploy from a branch` → rama `main`, carpeta `/root`.
3. Espera ~1 min: queda en `https://USUARIO.github.io/lexiup/`.

### C) Vercel
1. https://vercel.com → New Project → importa el repo (o usa `vercel` CLI).
2. Framework preset: **Other**. Deploy. URL `https://…vercel.app`.

## Instalar como app
- **iPhone/iPad (Safari):** abre la URL → botón Compartir → **Añadir a pantalla de inicio**.
- **Android/Chrome de escritorio:** aparece **Instalar app** en la barra (o menú ⋮ → Instalar).

## Permiso de micrófono
Al pulsar 🎙 la primera vez, el navegador pedirá permiso → **Permitir**. Si lo bloqueaste: candado de la barra de direcciones → Micrófono → Permitir → recarga.
El reconocimiento de voz es más fiable en **Chrome**; en Safari/iOS el soporte es irregular.

## Actualizar la app
Si cambias `index.html`, sube **`index.html`** sustituido y, si tocaste assets, incrementa la versión de caché en `sw.js` (`lexiup-v1` → `lexiup-v2`) para forzar refresco.
