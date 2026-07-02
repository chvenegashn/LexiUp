# LexiUp — CHECKPOINT de sesión (2026-07-01)

> ⚠️ **Checkpoint histórico de la app vanilla.** Desde 2026-07-02 el desarrollo activo de producto
> pasó a la migración React (`DesarrolloLexiUp/lexiup-react/`, Fases 0–4 completas) — usa
> `DesarrolloLexiUp/LexiUp-React-Migracion-CHECKPOINT.md` para retomar sesiones nuevas. Este
> documento queda como registro de la última sesión vanilla (pendientes de UX, ya completados
> tanto aquí como en React).

> **Uso:** en un chat nuevo, abre la carpeta del proyecto (`index.html` es la fuente de verdad) + `LexiUp-README-tecnico.md` y pega el bloque de abajo como primer mensaje. Con eso Claude retoma exactamente donde quedamos.

---

## Mensaje para pegar en la nueva sesión

Continuamos el desarrollo de **LexiUp** (archivos adjuntos: la app y su README técnico — léelo antes de tocar código).

**Qué es:** app de inglés para profesionales IT LATAM. Un solo HTML (~340 KB), vanilla JS, UI en español. Yo soy César, arquitecto de software (BC/ERP, .NET 8, PostgreSQL); respuestas precisas y al punto.

**Estado actual (todo funcional y validado):**
- Hub de Inicio: saludo, stats (racha/dominadas/por repasar), 🎯 Práctica de hoy, meta diaria −/＋ con barra, calendario mensual, 🔎 buscador global, rejilla de 8 secciones con badges de repaso, pie con 💾 Exportar/📥 Importar respaldo.
- Secciones: Verbos -ed (filtro /ɪd/·/t/·/d/) · Irregulares · Vocabulario (4 niveles + ✨ IA) · Temas (11 + 🧷 Phrasal verbs ×60 en 2.ª posición) · 💼 Trabajo (118 frases, 11 categorías, ✨ generar, ⭐ mis frases con acordeón) · 💬 Diálogo (tutor "Alex", 6 escenarios, corrección 📝, evaluación final) · 📐 Gramática (12 lecciones) · 📖 Lectura.
- Modos: Estudio (flashcards con ✓/✗) · Examen · 🔁 Repaso SRS · Examen inverso ES→EN (escribir + "ver opciones") · 🎧 Dictado (palabra tolerancia 1 letra; frase ≥85 % simRatio).
- SRS Leitner 6 cajas (prefijos v:/i:/w:/p:), resumen post-sesión en todos los modos.
- Audio: barra unificada 🔊·🐢(0.4)·🎙·×3·×5 (series con 1 s de pausa); 3 motores de voz; tema Auto/Claro/Oscuro.
- PWA en `lexiup-pwa/` — caché **lexiup-v17**; regenerar tras cada cambio (transformación descrita en el README) y subir versión.

**Reglas de trabajo:** ediciones quirúrgicas con str_replace; validar sintaxis JS con node y llaves CSS tras cada cambio; feedback de UI en español ("Correcto/Casi", "Atrás/Siguiente"); presentar el HTML (y el zip si se regeneró la PWA) al terminar cada cambio.

**Pendientes priorizados:**
1. UX: swipe entre tarjetas + transiciones; pantalla de Ajustes (voz/tema/meta/respaldo); onboarding.
2. Comercial (freemium $6.99–9.99, decisión aún abierta): corte Free/Pro + paywall → proxy IA .NET 8 → Capacitor + plugin voz nativa iOS (guía en `LexiUp-plugin-voz-nativa-iOS.md`) → scoring Azure → landing de validación.

Empecemos por: **[indica aquí la tarea]**.

---

## Documentos relacionados de la sesión (descárgalos si los necesitas)
- `index.html` — la app (fuente de verdad; único HTML tras unificar el 2026-07-01).
- `lexiup-pwa.zip` — paquete desplegable (v17).
- `LexiUp-README-tecnico.md` — arquitectura y convenciones.
- `LexiUp-MVP-ingles-tecnico.md` — plan de producto/mercado.
- `LexiUp-plugin-voz-nativa-iOS.md` — plugin Capacitor para voces premium iOS.

## Recordatorios
- Exporta tu **respaldo desde la app** (💾 en Inicio) antes de limpiar el navegador o cambiar de dispositivo.
- El progreso de estudio vive en la app, no en la conversación: cerrar este chat no pierde nada.
