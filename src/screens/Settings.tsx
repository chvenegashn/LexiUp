import { useRef, useState } from "react";
import { exportBackup, importBackup } from "../lib/backup";
import { goalStore, saveGoal } from "../lib/progress";
import { onboardedStore, setTextScale, setTheme, textScaleStore, themeStore } from "../lib/settings";
import { enVoicesStore, currentVoiceName, setEngine, setVoiceByName, soundOnStore, speak, voiceCfgStore } from "../lib/tts";
import { useStore } from "../lib/useStore";

export default function Settings() {
  const theme = useStore(themeStore);
  const scale = useStore(textScaleStore);
  const soundOn = useStore(soundOnStore);
  const voiceCfg = useStore(voiceCfgStore);
  const enVoices = useStore(enVoicesStore);
  const goal = useStore(goalStore);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="fade-in">
      <h1 className="h-display" style={{ fontSize: 24, margin: "6px 4px 14px" }}>
        ⚙️ Ajustes
      </h1>

      <div className="card">
        <div className="set-row">
          <span className="st-ico">🎨</span>
          <span className="st-txt">
            <span className="st-h">Tema</span>
            <span className="st-d">Claro, oscuro o según el sistema</span>
          </span>
          <span className="seg">
            {(["auto", "light", "dark"] as const).map((t) => (
              <button key={t} className={theme === t ? "active" : ""} onClick={() => setTheme(t)}>
                {t === "auto" ? "Auto" : t === "light" ? "☀️" : "🌙"}
              </button>
            ))}
          </span>
        </div>

        <div className="set-row">
          <span className="st-ico">🔠</span>
          <span className="st-txt">
            <span className="st-h">Tamaño del texto</span>
            <span className="st-d">{Math.round(scale * 100)}%</span>
          </span>
          <span className="goal-edit">
            <button onClick={() => setTextScale(scale - 0.1)} aria-label="Reducir texto">
              A−
            </button>
            <button onClick={() => setTextScale(scale + 0.1)} aria-label="Aumentar texto">
              A+
            </button>
          </span>
        </div>

        <div className="set-row">
          <span className="st-ico">{soundOn ? "🔊" : "🔇"}</span>
          <span className="st-txt">
            <span className="st-h">Sonido</span>
            <span className="st-d">Audio de palabras y frases</span>
          </span>
          <span className="seg">
            <button className={soundOn ? "active" : ""} onClick={() => soundOnStore.set(true)}>
              On
            </button>
            <button className={!soundOn ? "active" : ""} onClick={() => soundOnStore.set(false)}>
              Off
            </button>
          </span>
        </div>

        <div className="set-row">
          <span className="st-ico">🗣</span>
          <span className="st-txt">
            <span className="st-h">Motor de voz</span>
            <span className="st-d">Dispositivo (offline) u online natural</span>
          </span>
          <span className="seg">
            <button className={voiceCfg.engine === "device" ? "active" : ""} onClick={() => setEngine("device")}>
              Dispositivo
            </button>
            <button className={voiceCfg.engine === "online" ? "active" : ""} onClick={() => setEngine("online")}>
              Online
            </button>
          </span>
        </div>

        {voiceCfg.engine === "device" && enVoices.length > 0 && (
          <div className="set-row">
            <span className="st-ico">🎤</span>
            <span className="st-txt">
              <span className="st-h">Voz en inglés</span>
              <span className="st-d">
                <button className="chip" style={{ padding: "3px 10px" }} onClick={() => speak("Hello! I am your English voice.")}>
                  ▶ Probar
                </button>
              </span>
            </span>
            <select
              className="ctl"
              value={currentVoiceName() ?? ""}
              onChange={(e) => setVoiceByName(e.target.value)}
              aria-label="Elegir voz"
            >
              {enVoices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="set-row">
          <span className="st-ico">🎯</span>
          <span className="st-txt">
            <span className="st-h">Meta diaria</span>
            <span className="st-d">{goal} tarjetas al día</span>
          </span>
          <span className="goal-edit">
            <button onClick={() => saveGoal(goal - 5)} aria-label="Bajar meta">
              −
            </button>
            <button onClick={() => saveGoal(goal + 5)} aria-label="Subir meta">
              +
            </button>
          </span>
        </div>
      </div>

      <div className="card">
        <div className="set-row">
          <span className="st-ico">💾</span>
          <span className="st-txt">
            <span className="st-h">Exportar respaldo</span>
            <span className="st-d">Descarga tu progreso en un archivo JSON</span>
          </span>
          <button className="chip" onClick={() => void exportBackup()}>
            Exportar
          </button>
        </div>
        <div className="set-row">
          <span className="st-ico">📥</span>
          <span className="st-txt">
            <span className="st-h">Importar respaldo</span>
            <span className="st-d">Restaura un respaldo previo (recarga la app)</span>
          </span>
          <button className="chip" onClick={() => fileRef.current?.click()}>
            Importar
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const ok = await importBackup(f);
              if (ok) {
                setMsg("Respaldo restaurado. Recargando…");
                setTimeout(() => window.location.reload(), 800);
              } else {
                setMsg("Ese archivo no parece un respaldo de LexiUp.");
              }
            }}
          />
        </div>
        <div className="set-row">
          <span className="st-ico">👋</span>
          <span className="st-txt">
            <span className="st-h">Ver tutorial de nuevo</span>
            <span className="st-d">Repite la bienvenida inicial</span>
          </span>
          <button className="chip" onClick={() => onboardedStore.set(false)}>
            Abrir
          </button>
        </div>
      </div>

      {msg && (
        <p className="muted" style={{ margin: "2px 4px" }} aria-live="polite">
          {msg}
        </p>
      )}

      <p className="muted" style={{ textAlign: "center", fontSize: 12.5, marginTop: 18 }}>
        LexiUp · English Trainer — CLX Core Systems
      </p>
    </div>
  );
}
