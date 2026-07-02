import { useEffect, useRef, useState } from "react";
import { CHAT_SCNS } from "../data";
import { aiAvailable, aiTutor, type TutorTurn } from "../lib/ai";
import { speak, stopAudio } from "../lib/tts";
import type { ChatScenario } from "../lib/types";

interface Msg {
  role: "user" | "assistant";
  text: string;
}

function scenarioIntro(scn: ChatScenario): string {
  return (
    `Let's role-play: ${scn.en}. You are "Alex". Speak natural, simple English (B1). ` +
    `I am a LATAM IT professional practicing English. Correct my mistakes briefly in Spanish on a line starting with 📝, ` +
    `then continue the conversation in English. Start the conversation now with a short opening question.`
  );
}

export default function Chat() {
  const [scn, setScn] = useState<ChatScenario | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [err, setErr] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [msgs]);
  useEffect(() => () => stopAudio(), []);

  const callTutor = async (history: Msg[]) => {
    setBusy(true);
    setErr("");
    let acc = "";
    setMsgs([...history, { role: "assistant", text: "" }]);
    try {
      const turns: TutorTurn[] = [
        { role: "user", content: scenarioIntro(scn!) },
        ...history.map((m) => ({ role: m.role, content: m.text })),
      ];
      await aiTutor(turns, (delta) => {
        acc += delta;
        setMsgs([...history, { role: "assistant", text: acc }]);
      });
      const enOnly = acc
        .split("\n")
        .filter((l) => !l.trim().startsWith("📝") && !l.trim().startsWith("✅"))
        .join(" ")
        .replace(/[📝✅]/g, "")
        .trim();
      if (enOnly) speak(enOnly);
    } catch {
      setErr("No se pudo hablar con Alex. Revisa tu conexión e inténtalo de nuevo.");
      setMsgs(history);
    } finally {
      setBusy(false);
    }
  };

  const start = (s: ChatScenario) => {
    setScn(s);
    setMsgs([]);
    setOver(false);
    // primer turno lo dispara el useEffect de abajo (scn cambia)
  };

  useEffect(() => {
    if (scn && msgs.length === 0 && !busy && !over) {
      void callTutor([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scn]);

  const send = () => {
    const t = input.trim();
    if (!t || busy || over) return;
    setInput("");
    void callTutor([...msgs, { role: "user", text: t }]);
  };

  const finish = () => {
    if (busy || over) return;
    setOver(true);
    void callTutor([
      ...msgs,
      {
        role: "user",
        text: "Please end the role-play now and give me a short final evaluation IN SPANISH (2-4 lines): what I did well and what to improve.",
      },
    ]);
  };

  if (!aiAvailable()) {
    return (
      <div className="fade-in">
        <h1 className="h-display" style={{ fontSize: 24, margin: "6px 4px 14px" }}>
          💬 Diálogo con Alex
        </h1>
        <div className="card" style={{ textAlign: "center" }}>
          <span className="end-emoji">🔌</span>
          <p>
            El tutor de conversación necesita el <b>servidor LexiUp</b>, que aún no está desplegado.
          </p>
          <p className="muted" style={{ fontSize: 14 }}>
            Cuando el proxy de IA esté en línea, aquí practicarás standups, entrevistas y más con "Alex", con correcciones
            en español.
          </p>
        </div>
      </div>
    );
  }

  if (!scn) {
    return (
      <div className="fade-in">
        <h1 className="h-display" style={{ fontSize: 24, margin: "6px 4px 4px" }}>
          💬 Diálogo con Alex
        </h1>
        <p className="muted" style={{ margin: "0 4px 14px", fontSize: 14 }}>
          Elige un escenario; Alex conversa en inglés y corrige tus errores en español.
        </p>
        {CHAT_SCNS.map((s) => (
          <button key={s.id} className="mode-btn" onClick={() => start(s)}>
            <span className="m-ico">{s.ico}</span>
            <span className="m-txt">
              <span className="m-h">{s.name}</span>
              <span className="m-d">{s.desc}</span>
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "6px 0 10px" }}>
        <button
          className="icon-btn"
          onClick={() => {
            stopAudio();
            setScn(null);
          }}
          aria-label="Cambiar escenario"
        >
          ←
        </button>
        <h1 className="h-display" style={{ fontSize: 20 }}>
          {scn.ico} {scn.name}
        </h1>
        <span className="spacer" style={{ flex: 1 }} />
        {!over && (
          <button className="chip" onClick={finish} disabled={busy || msgs.length < 2}>
            🏁 Terminar y evaluar
          </button>
        )}
      </div>

      <div className="chat-list" ref={listRef}>
        {msgs.map((m, i) => {
          const lines = m.text.split("\n");
          const fixes = lines.filter((l) => l.trim().startsWith("📝"));
          const rest = lines.filter((l) => !l.trim().startsWith("📝")).join("\n").trim();
          return (
            <div key={i} className={"bubble " + (m.role === "user" ? "me" : "alex")}>
              {rest || (busy && i === msgs.length - 1 ? "…" : "")}
              {fixes.map((f, j) => (
                <span key={j} className="fix">
                  {f}
                </span>
              ))}
              {m.role === "assistant" && rest && (
                <button
                  className="icon-btn inline"
                  style={{ marginLeft: 6 }}
                  onClick={() => speak(rest.replace(/[📝✅]/g, ""))}
                  aria-label="Escuchar"
                >
                  🔊
                </button>
              )}
            </div>
          );
        })}
        {err && <div className="feedback no">{err}</div>}
      </div>

      {!over ? (
        <div className="chat-input-row">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Escribe en inglés…"
            disabled={busy}
          />
          <button className="send-btn" onClick={send} disabled={busy || !input.trim()} aria-label="Enviar">
            ➤
          </button>
        </div>
      ) : (
        !busy && (
          <button className="mode-btn" onClick={() => setScn(null)}>
            <span className="m-ico">🔄</span>
            <span className="m-txt">
              <span className="m-h">Otro escenario</span>
              <span className="m-d">Vuelve a la lista de situaciones.</span>
            </span>
          </button>
        )
      )}
    </div>
  );
}
