import { useState } from "react";
import { GRAM_CARDS } from "../data";
import { speakTap } from "../lib/tts";
import { go } from "../state/nav";

export default function Grammar() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="fade-in">
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "6px 0 12px" }}>
        <button className="icon-btn" onClick={() => go({ name: "tab", tab: "study" })} aria-label="Volver">
          ←
        </button>
        <h1 className="h-display" style={{ fontSize: 22 }}>
          📐 Gramática esencial
        </h1>
      </div>
      <p className="muted" style={{ margin: "0 4px 14px", fontSize: 14 }}>
        12 lecciones con ejemplos audibles del mundo IT.
      </p>
      {GRAM_CARDS.map((g, i) => (
        <div key={i} className="acc-item">
          <button className="acc-head" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
            <span style={{ flex: 1 }}>
              {g.t}
              <span className="a-pat">{g.p}</span>
            </span>
            <span>{open === i ? "▾" : "▸"}</span>
          </button>
          {open === i && (
            <div className="acc-body fade-in">
              <p style={{ marginTop: 0 }}>{g.e}</p>
              {g.ex.map((ex, j) => (
                <div key={j} className="exline">
                  <button className="icon-btn inline" onClick={() => speakTap(ex)} aria-label="Escuchar ejemplo">
                    🔊
                  </button>
                  <span>{ex}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
