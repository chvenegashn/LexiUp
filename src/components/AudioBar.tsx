import { useEffect, useRef, useState } from "react";
import { simRatio } from "../lib/similarity";
import { repeatSpeak, speak, speakTap } from "../lib/tts";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}

const SpeechRec: (new () => SpeechRecognitionLike) | undefined =
  (window as unknown as Record<string, new () => SpeechRecognitionLike>).SpeechRecognition ||
  (window as unknown as Record<string, new () => SpeechRecognitionLike>).webkitSpeechRecognition;

export function pronSupported(): boolean {
  return !!SpeechRec;
}

/**
 * Barra unificada de audio: 🔊 · 🐢 · 🎙 (chequeo de pronunciación) · ×3/×5.
 * `word` = lo que suena con 🔊/🐢; `pronTarget` = lo que evalúa el micrófono;
 * `repList` = serie de repetición (p. ej. [presente, pasado]).
 */
export default function AudioBar({
  word,
  pronTarget,
  repList,
}: {
  word: string;
  pronTarget: string;
  repList: string[];
}) {
  const [recActive, setRecActive] = useState(false);
  const [pronRes, setPronRes] = useState<{ pct: number; heard: string } | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    setPronRes(null);
    setRecActive(false);
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        /* ignorar */
      }
    };
  }, [word, pronTarget]);

  const startRec = () => {
    if (!SpeechRec || recActive) return;
    const rec = new SpeechRec();
    recRef.current = rec;
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    setRecActive(true);
    setPronRes(null);
    rec.onresult = (e) => {
      let best = { pct: 0, heard: "" };
      for (let i = 0; i < e.results[0].length; i++) {
        const heard = e.results[0][i].transcript;
        const pct = Math.round(simRatio(heard, pronTarget) * 100);
        if (pct >= best.pct) best = { pct, heard };
      }
      setPronRes(best);
    };
    rec.onend = () => setRecActive(false);
    rec.onerror = () => setRecActive(false);
    try {
      rec.start();
    } catch {
      setRecActive(false);
    }
  };

  return (
    <>
      <div className="audio-bar">
        <button className="a-btn" onClick={() => speakTap(word)} aria-label="Escuchar" title="Escuchar">
          🔊
        </button>
        <button className="a-btn" onClick={() => speak(word, true)} aria-label="Escuchar lento" title="Escuchar lento">
          🐢
        </button>
        {pronSupported() && (
          <button
            className={"a-btn" + (recActive ? " rec" : "")}
            onClick={startRec}
            aria-label="Evaluar mi pronunciación"
            title="Di la palabra y te evalúo"
          >
            🎙
          </button>
        )}
        <button className="a-btn" onClick={() => repeatSpeak(repList, 3)} title="Pronunciar 3 veces">
          ×3
        </button>
        <button className="a-btn" onClick={() => repeatSpeak(repList, 5)} title="Pronunciar 5 veces">
          ×5
        </button>
      </div>
      {(recActive || pronRes) && (
        <div className="pron-res" aria-live="polite">
          {recActive && <span className="muted">Escuchando… di “{pronTarget}”</span>}
          {!recActive && pronRes && (
            <span style={{ color: pronRes.pct >= 80 ? "var(--good)" : pronRes.pct >= 55 ? "var(--amber)" : "var(--bad)" }}>
              {pronRes.pct >= 80 ? "✓" : "•"} {pronRes.pct}% — oí “{pronRes.heard}”
            </span>
          )}
        </div>
      )}
    </>
  );
}
