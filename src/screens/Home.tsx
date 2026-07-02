import { useMemo, useState } from "react";
import { SECTIONS_META } from "./sectionsMeta";
import { globalSearch } from "../lib/search";
import { dayNum, dueFilter, srsPrefix, srsStats, srsStore } from "../lib/srs";
import { dailyDoneDayStore, goalStore, saveGoal } from "../lib/progress";
import { irregPool, packVerbs, topicPool, vocabPool, workPool } from "../lib/pools";
import { speak } from "../lib/tts";
import { useStore } from "../lib/useStore";
import { filtersStore, startDaily } from "../state/session";
import { go } from "../state/nav";
import type { SectionId } from "../lib/types";

function sectionDueCount(id: SectionId): number {
  const f = filtersStore.get();
  if (id === "read" || id === "chat" || id === "gram") return 0;
  if (id === "verbs") return dueFilter(packVerbs(f.pack, f.edFilter), (v) => v.b, "v:").length;
  if (id === "irreg") return dueFilter(irregPool(f.irregFilter), (v) => v.b, "i:").length;
  if (id === "work") return dueFilter(workPool(f.workCat), (x) => x.es, "p:").length;
  if (id === "topic") return dueFilter(topicPool(f.topic), (x) => x.w, srsPrefix(id)).length;
  return dueFilter(vocabPool(f.level), (x) => x.w, "w:").length;
}

function Calendar() {
  const srs = useStore(srsStore);
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = dayNum();
  const first = new Date(y, m, 1);
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  // lunes-primero, día alineado con dayNum() UTC (mediodía local, igual que el vanilla)
  const lead = (first.getDay() + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const dows = ["L", "M", "X", "J", "V", "S", "D"];
  return (
    <div className="cal-grid">
      {dows.map((d) => (
        <span key={d} className="cal-cell dow">
          {d}
        </span>
      ))}
      {cells.map((d, i) => {
        if (d == null) return <span key={"e" + i} className="cal-cell" />;
        const epoch = Math.floor(new Date(y, m, d, 12).getTime() / 86400000);
        const hit = !!srs.days["" + epoch];
        const isToday = epoch === today;
        return (
          <span key={d} className={"cal-cell" + (hit ? " hit" : "") + (isToday ? " today" : "")}>
            {d}
          </span>
        );
      })}
    </div>
  );
}

export default function Home() {
  const srs = useStore(srsStore);
  const goal = useStore(goalStore);
  const dailyDone = useStore(dailyDoneDayStore);
  const [q, setQ] = useState("");
  const stats = srsStats();
  const today = dayNum();
  const doneToday = srs.days["" + today] || 0;
  const results = useMemo(() => globalSearch(q), [q]);
  const dailyIsDone = dailyDone === today;

  return (
    <div className="fade-in">
      <section className="card hero">
        <h1 className="h-display">
          {dailyIsDone ? "¡Meta del día cumplida!" : "Tu inglés de IT, cada día"}
        </h1>
        <p className="hero-sub">
          {stats.due > 0
            ? `Tienes ${stats.due} tarjeta${stats.due === 1 ? "" : "s"} vencida${stats.due === 1 ? "" : "s"} de repaso.`
            : "Sin repasos pendientes — el repaso espaciado traerá lo siguiente a su tiempo."}
        </p>
        {dailyIsDone ? (
          <button className="hero-done" onClick={() => startDaily()}>
            ✅ Hoy completada · otra ronda
          </button>
        ) : (
          <button className="hero-cta" onClick={() => startDaily()}>
            🎯 Práctica de hoy
          </button>
        )}
      </section>

      <div className="stat-row">
        <div className="stat s-fire">
          <span className="s-val">{stats.streak}</span>
          <span className="s-lbl">🔥 racha · días</span>
        </div>
        <div className="stat s-ok">
          <span className="s-val">{stats.mastered}</span>
          <span className="s-lbl">✓ dominadas</span>
        </div>
        <div className="stat s-due">
          <span className="s-val">{stats.due}</span>
          <span className="s-lbl">⏰ por repasar</span>
        </div>
      </div>

      <section className="card">
        <div className="goal-head">
          <span>
            Meta diaria · {doneToday}/{goal}
          </span>
          <span className="goal-edit">
            <button aria-label="Bajar meta" onClick={() => saveGoal(goal - 5)}>
              −
            </button>
            <button aria-label="Subir meta" onClick={() => saveGoal(goal + 5)}>
              +
            </button>
          </span>
        </div>
        <div className="goal-bar">
          <div className="goal-fill" style={{ width: Math.min(100, (doneToday / goal) * 100) + "%" }} />
        </div>
        <Calendar />
      </section>

      <div className="search-box">
        <span>🔎</span>
        <input
          placeholder="Buscar en verbos, vocabulario y frases…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Buscador global"
        />
        {q && (
          <button className="icon-btn" style={{ border: "none", boxShadow: "none" }} onClick={() => setQ("")} aria-label="Limpiar">
            ✕
          </button>
        )}
      </div>
      {q.trim().length >= 2 && (
        <section className="card" style={{ marginTop: 10 }}>
          {results.length === 0 && <p className="muted">Sin resultados para “{q}”.</p>}
          {results.map((r, i) => (
            <div key={i} className="sr-row">
              <span>{r.badge}</span>
              <div className="sr-mid">
                <b>{r.a}</b>
                <span className="sr-es">{r.b}</span>
              </div>
              <button className="icon-btn" onClick={() => speak(r.say)} aria-label={`Escuchar ${r.a}`}>
                🔊
              </button>
            </div>
          ))}
        </section>
      )}

      <h2 className="section-title">Secciones</h2>
      <div className="sec-grid">
        {SECTIONS_META.map((s) => {
          const due = sectionDueCount(s.id);
          return (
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
              {due > 0 && <span className="g-due">{due}</span>}
              <span className="g-ico">{s.ico}</span>
              <span className="g-name">{s.name}</span>
              <span className="g-desc">{s.desc}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
