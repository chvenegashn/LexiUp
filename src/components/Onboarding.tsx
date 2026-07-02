import { useState } from "react";
import { OB_SLIDES } from "../data";
import { setOnboarded } from "../lib/settings";

export default function Onboarding() {
  const [i, setI] = useState(0);
  const s = OB_SLIDES[i];
  const last = i === OB_SLIDES.length - 1;
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Bienvenida">
      <div className="sheet" style={{ textAlign: "center" }}>
        <span className="end-emoji">{s.ico}</span>
        <h2 className="h-display" style={{ fontSize: 22 }}>
          {s.t}
        </h2>
        <p className="muted" style={{ fontSize: 15 }}>
          {s.d}
        </p>
        <div className="ob-dots">
          {OB_SLIDES.map((_, j) => (
            <i key={j} className={j === i ? "on" : ""} />
          ))}
        </div>
        <div className="ob-nav">
          <button className="chip" onClick={() => setOnboarded()}>
            Saltar
          </button>
          <button className="nav-btn primary" style={{ flex: "none", padding: "12px 22px" }} onClick={() => (last ? setOnboarded() : setI(i + 1))}>
            {last ? "¡Empezar!" : "Siguiente →"}
          </button>
        </div>
      </div>
    </div>
  );
}
