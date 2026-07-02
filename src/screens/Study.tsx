import { SECTIONS_META } from "./sectionsMeta";
import { go } from "../state/nav";

/** Pestaña Estudiar: acceso directo a todas las secciones. */
export default function Study() {
  return (
    <div className="fade-in">
      <h1 className="h-display" style={{ fontSize: 24, margin: "6px 4px 14px" }}>
        ¿Qué practicamos?
      </h1>
      <div className="sec-grid">
        {SECTIONS_META.map((s) => (
          <button
            key={s.id}
            className="sec-tile"
            onClick={() => {
              if (s.id === "chat") go({ name: "tab", tab: "chat" });
              else if (s.id === "gram") go({ name: "gram" });
              else if (s.id === "read") go({ name: "read" });
              else go({ name: "section", section: s.id });
            }}
          >
            <span className="g-ico">{s.ico}</span>
            <span className="g-name">{s.name}</span>
            <span className="g-desc">{s.desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
