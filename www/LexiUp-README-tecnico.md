# LexiUp — Documentación técnica (vanilla, fuente histórica)

**Producto:** app de inglés para profesionales IT de LATAM (UI en español, enseña inglés).
**Propietario:** César H. Venegas (CLX Core Systems).
**Estado:** prototipo maduro / herramienta personal completa. Última versión de esta sesión: PWA caché **lexiup-v17** (el `index.html` en disco ya va por `lexiup-v22`, ver `LexiUp-CHECKPOINT.md`).

> **Este documento describe la versión vanilla (`index.html`), que sigue siendo la app en
> producción en `lexiup.clxcoresystems.com`.** Desde 2026-07-02 hay una **migración completa a
> React + TypeScript en marcha** en `DesarrolloLexiUp/lexiup-react/` (Fases 0–4 ya completas, ver
> `DesarrolloLexiUp/LexiUp-React-Migracion-CHECKPOINT.md` y `lexiup-react/README.md`). Esta
> arquitectura vanilla es la **fuente de verdad de la lógica de producto** que se portó, pero no
> recibe features nuevas — los cambios de producto van al proyecto React.

---

## 1. Arquitectura

- **Un solo archivo:** `index.html` (~386 KB) — fuente de verdad y el que sirve el Service Worker. HTML + CSS + JS vanilla, sin build ni dependencias, salvo:
  - Google Fonts (Fraunces + Hanken Grotesk).
  - pdf.js y JSZip por CDN (solo sección Lectura, carga diferida).
  - `https://api.anthropic.com/v1/messages` (funciones IA; sin API key en cliente — la plataforma la inyecta en el entorno del artifact; **para tiendas se requiere proxy backend**).
- **Persistencia:** `window.storage` (API key-value del entorno artifact/PWA), claves con prefijo `lexiup:`.
- **PWA:** carpeta `lexiup-pwa/` = transformación del HTML (manifest real, iconos, registro de Service Worker) + `sw.js` (cache-first para el shell) + iconos. Despliegue: Netlify Drop / GitHub Pages.

### Estado global principal (JS)
`mode` (study|exam) · `section` (verbs|irreg|vocab|topic|work|read|chat|gram) · `deck/idx/ans` · banderas: `reviewing`, `invExam`, `dictation`, `daily`, `onHome`, `chatOver` · filtros: `pack`, `edFilter`, `irregFilter`, `level`, `topic`, `workCat`.

### Flujo de render
`renderHome()` (hub) → `renderModeSelect()` (pestañas + modos por sección; early-return para read/chat/gram) → `start(m,review,inv,dict)` construye `deck` → `render()` despacha por sección (en Práctica diaria, `section=dailyKinds[idx]` por tarjeta) → `renderEnd()` / `renderDailyEnd()`.

---

## 2. Secciones y contenido

| Sección | Contenido | Modos |
|---|---|---|
| 🧩 Verbos -ed | 1 495 verbos (Núcleo 1 263 / Tech 300), clasificador `edSound()` /ɪd/·/t/·/d/, filtro por terminación (con filtro = drill, navegación libre) | Estudio, Examen |
| 🌀 Irregulares | 200 verbos, buckets inv/two/three, mastery en `lexiup:irregprog` | Estudio (revelado + ✓/✗), Examen |
| 📚 Vocabulario | 5 131 palabras en 4 niveles (foundation/advanced/mastery/phd) + generadas (`lexiup:genvocab`) | Estudio (flashcard + ✓/✗), Examen, **Inverso ES→EN**, **Dictado** |
| 🗂 Temas | 11 temas sobre el vocabulario (WORD2ENTRY) + **🧷 Phrasal verbs** (60, dataset propio, 2.ª posición) | igual que Vocabulario |
| 💼 Trabajo | 118 frases ES→EN en 11 categorías (incl. Entrevistas, Ágil, Soporte, Negociación) + ✨ generación IA (`lexiup:genphrases`) + ⭐ Mis frases (`lexiup:myphrases`, con ✨ Traducir) | Estudio (revelado + ✓/✗), Examen (ya inverso), **Dictado** |
| 💬 Diálogo | 6 escenarios; tutor "Alex" vía API: corrige (📝 en español) y continúa en inglés; dictado por voz al input; "Terminar y evaluar" da feedback final | conversación libre |
| 📐 Gramática | 12 lecciones (`GRAM_CARDS`) con ejemplos audibles | lectura/acordeón |
| 📖 Lectura | pegar/.txt/.md/PDF/EPUB, TTS con resaltado por palabra (`RD` state) | lector |

---

## 3. Sistemas transversales

- **SRS Leitner** (`lexiup:srs`): 6 cajas, intervalos 0/1/3/7/14/30 días. Claves `v:|i:|w:|p:` + palabra (`srsPrefix()` por sección). `srsRecord(word,ok)` en primer intento de quizzes, ✓/✗ de flashcards, dictado e inverso. `dueFilter/sectionDue/srsStats`. Botón 🔁 Repaso por sección.
- **🎯 Práctica de hoy**: `dailyPlan()` = hasta 12 vencidos (4 fuentes) + 5 palabras nuevas + 3 frases nuevas; mazo mixto (`dailyKinds`), resumen final, marca del día en `lexiup:daily`.
- **Meta + calendario**: `dailyGoal` (`lexiup:goal`, 5–100), barra de progreso con datos de `srs.days`; calendario mensual (lunes-primero; día = `floor(new Date(y,m,d,12)/86400000)` para alinear con `dayNum()` UTC).
- **Audio**: 3 motores (dispositivo/online-Google/Piper WASM, config en `lexiup:voicecfg`). **Barra unificada** en tarjetas: 🔊 · 🐢 (rate 0.4) · 🎙 (SpeechRecognition + `simRatio` Levenshtein; ids `pronMic`/`pronRes` requeridos por `wirePron`) · ×3/×5 (`repeatSpeak`: series completas, 1 s de pausa, cancelable vía `ttsToken/ttsTimer`; `render()` llama `stopAudio()`).
- **Tema visual**: Auto/Claro/Oscuro (`lexiup:theme`). Reglas dark duplicadas programáticamente: media query con selectores `:root:not([data-theme="light"])` + bloque `:root[data-theme="dark"]` al final del CSS.
- **Respaldo**: `exportBackup()` descarga JSON con `BK_KEYS`; `importBackup()` restaura y recarga estado.
- **Buscador global**: `globalSearch(q)` sobre los 5 conjuntos, máx. 20 resultados.

---

## 4. Convenciones de desarrollo

1. **Ediciones quirúrgicas** (str_replace), nunca regenerar el archivo completo.
2. **Validar tras cada cambio**:
```bash
node -e 'const h=require("fs").readFileSync(F,"utf8");const b=h.split("<script>")[1].split("</script>")[0];new Function(b);console.log("Syntax OK")'
# CSS: contar llaves { } balanceadas en el bloque <style>
```
3. **Regenerar PWA** tras cambios (transformación python: manifest+iconos en head, guard en `setupPWA`, registro de SW) y **subir versión de caché** en `sw.js` (`lexiup-vN`).
4. UI en español; contenido de estudio y explicaciones fonéticas en inglés cuando son la materia.
5. Feedback: "Correcto — / Casi —"; botones "← Atrás / Siguiente →".

## 5. Claves de storage
`lexiup:srs · lexiup:daily · lexiup:goal · lexiup:myphrases · lexiup:genphrases · lexiup:genvocab · lexiup:irregprog · lexiup:voicecfg · lexiup:theme · lexiup:imgcache` (imgcache: legado, imágenes desactivadas).

## 6. Limitaciones de entorno
- Sandbox (artifact): sin micrófono ni CDNs externos de Lectura; API Anthropic sí funciona.
- PWA publicada (HTTPS): todo funciona; voces premium de iOS (Ava) **no** se exponen a web — requieren app nativa (guía: `LexiUp-plugin-voz-nativa-iOS.md`).

## 7. Roadmap pendiente

**Ya no aplica a este archivo** — la UX pendiente (swipe, transiciones, Ajustes, onboarding, escala
tipográfica) se completó tanto aquí (2026-07-01, rama `feature/ux-ajustes-swipe-onboarding`) como
en el proyecto React (Fase 4, ver checkpoint de migración). Los próximos pasos de producto viven en
`DesarrolloLexiUp/lexiup-react/` (Fase 5 — corte a producción) y en `lexiup-proxy` (despliegue +
freemium): **corte Free/Pro + paywall**, proxy IA desplegado, Capacitor + plugin voz nativa
(+ scoring Azure, bloqueado hasta el proxy), notificaciones, landing de validación + ASO.
Documento de referencia: `LexiUp-MVP-ingles-tecnico.md`.
