import { useEffect, useRef, useState } from "react";
import { chunks, parseEPUB, parsePDF, tokenize, type RdWord } from "../lib/reader";
import { go } from "../state/nav";

/** Lector con TTS y resaltado por palabra (SpeechSynthesis onboundary). */
export default function Reader() {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [paste, setPaste] = useState("");
  const [status, setStatus] = useState("");
  const [rate, setRate] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [curWord, setCurWord] = useState<number | null>(null);
  const wordsRef = useRef<RdWord[]>([]);
  const chunksRef = useRef<{ text: string; start: number }[]>([]);
  const chunkIdx = useRef(0);
  const playingRef = useRef(false);
  const rateRef = useRef(1);
  const textRef = useRef<HTMLDivElement>(null);

  rateRef.current = rate;

  const stop = () => {
    playingRef.current = false;
    setPlaying(false);
    try {
      speechSynthesis.cancel();
    } catch {
      /* ignorar */
    }
  };

  useEffect(() => () => stop(), []);

  const setDocument = (t: string, name: string) => {
    stop();
    const clean = t.replace(/\r/g, "").trim();
    setText(clean);
    setTitle(name);
    setCurWord(null);
    wordsRef.current = tokenize(clean);
    chunksRef.current = chunks(clean);
    chunkIdx.current = 0;
    setStatus("");
  };

  const onFile = async (f: File) => {
    setStatus(`Leyendo “${f.name}”…`);
    try {
      let t: string;
      if (/\.pdf$/i.test(f.name)) t = await parsePDF(f);
      else if (/\.epub$/i.test(f.name)) t = await parseEPUB(f);
      else t = await f.text();
      if (!t.trim()) throw new Error("vacío");
      setDocument(t, f.name);
    } catch {
      setStatus("No pude leer ese archivo. Prueba con .txt, .md, .pdf o .epub.");
    }
  };

  const speakChunk = () => {
    const cs = chunksRef.current;
    const i = chunkIdx.current;
    if (!playingRef.current || i >= cs.length) {
      stop();
      setCurWord(null);
      return;
    }
    const c = cs[i];
    const u = new SpeechSynthesisUtterance(c.text);
    u.lang = "en-US";
    u.rate = rateRef.current;
    u.onboundary = (e) => {
      if (e.name !== "word" && e.charIndex == null) return;
      const ci = c.start + (e.charIndex || 0);
      const ws = wordsRef.current;
      let lo = 0;
      let hi = ws.length - 1;
      let idx = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (ws[mid].start <= ci) {
          idx = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      setCurWord(idx);
      // autoscroll suave hacia la palabra actual
      const el = textRef.current?.querySelector(`[data-w="${idx}"]`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    u.onend = () => {
      if (!playingRef.current) return;
      chunkIdx.current++;
      speakChunk();
    };
    try {
      speechSynthesis.speak(u);
    } catch {
      stop();
    }
  };

  const toggle = () => {
    if (playing) {
      stop();
      return;
    }
    if (!text) return;
    try {
      speechSynthesis.cancel();
    } catch {
      /* ignorar */
    }
    playingRef.current = true;
    setPlaying(true);
    speakChunk();
  };

  const restart = () => {
    stop();
    chunkIdx.current = 0;
    setCurWord(null);
  };

  return (
    <div className="fade-in">
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "6px 0 12px" }}>
        <button
          className="icon-btn"
          onClick={() => {
            stop();
            go({ name: "tab", tab: "study" });
          }}
          aria-label="Volver"
        >
          ←
        </button>
        <h1 className="h-display" style={{ fontSize: 22 }}>
          📖 Lectura con audio
        </h1>
      </div>

      {!text ? (
        <>
          <div className="card">
            <b>Pega un texto en inglés</b>
            <textarea
              className="dict-input"
              style={{ textAlign: "left", minHeight: 120, resize: "vertical" }}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder="Pega aquí un artículo, documentación, un README…"
            />
            <div className="card-nav">
              <button className="nav-btn primary" disabled={!paste.trim()} onClick={() => setDocument(paste, "Texto pegado")}>
                Leer este texto
              </button>
            </div>
          </div>
          <label className="file-drop" style={{ display: "block", cursor: "pointer" }}>
            📄 …o abre un archivo <b>.txt · .md · .pdf · .epub</b>
            <input
              type="file"
              accept=".txt,.md,.pdf,.epub,text/plain"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onFile(f);
              }}
            />
          </label>
          {status && (
            <p className="muted" style={{ margin: "10px 4px" }} aria-live="polite">
              {status}
            </p>
          )}
        </>
      ) : (
        <>
          <div className="card">
            <div className="rd-toolbar">
              <button className="icon-btn" onClick={toggle} aria-label={playing ? "Pausar" : "Reproducir"}>
                {playing ? "⏸" : "▶"}
              </button>
              <button className="icon-btn" onClick={restart} aria-label="Reiniciar">
                ⏮
              </button>
              <span className="seg">
                {[0.75, 1, 1.25].map((r) => (
                  <button key={r} className={rate === r ? "active" : ""} onClick={() => setRate(r)}>
                    {r}×
                  </button>
                ))}
              </span>
              <span className="spacer" style={{ flex: 1 }} />
              <button
                className="chip"
                onClick={() => {
                  stop();
                  setText("");
                  setPaste("");
                }}
              >
                ✕ Cerrar
              </button>
            </div>
            <p className="muted" style={{ fontSize: 12.5, margin: "0 0 8px" }}>
              {title}
            </p>
            <div className="rd-text" ref={textRef}>
              {wordsRef.current.map((w, i) => (
                <span key={i} data-w={i} className={"w" + (curWord === i ? " cur" : "")}>
                  {w.text}{" "}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
