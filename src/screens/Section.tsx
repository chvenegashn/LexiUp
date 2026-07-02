import { useState } from "react";
import { GEN_DESC, LEVEL_META, TOPIC_META, WP_CATS, WP_GEN_DESC } from "../data";
import { LEVEL_IDS } from "../data";
import { aiAvailable, aiPhrase, aiTranslate, aiVocab } from "../lib/ai";
import { dueFilter, srsPrefix } from "../lib/srs";
import { irregPool, packVerbs, topicPool, vocabPool, workPool } from "../lib/pools";
import {
  genPhrasesStore,
  genVocabStore,
  myPhrasesStore,
  saveGenPhrases,
  saveGenVocab,
  saveMyPhrases,
} from "../lib/progress";
import { useStore } from "../lib/useStore";
import { srsStore } from "../lib/srs";
import type { SectionId, WorkPhrase } from "../lib/types";
import { SECTIONS_META } from "./sectionsMeta";
import { filtersStore, startSession } from "../state/session";
import { go } from "../state/nav";

const ED_CHIPS = [
  { id: "all", name: "Todos" },
  { id: "id", name: "/ɪd/" },
  { id: "t", name: "/t/" },
  { id: "d", name: "/d/" },
] as const;

const IRREG_CHIPS = [
  { id: "all", name: "Todos" },
  { id: "inv", name: "Invariables" },
  { id: "two", name: "2 formas" },
  { id: "three", name: "3 formas" },
] as const;

export default function Section({ section }: { section: SectionId }) {
  const filters = useStore(filtersStore);
  useStore(srsStore);
  useStore(genVocabStore);
  useStore(genPhrasesStore);
  const myPhrases = useStore(myPhrasesStore);
  const [newPhrase, setNewPhrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState("");
  const meta = SECTIONS_META.find((s) => s.id === section)!;

  const dueCount = (() => {
    if (section === "verbs") return dueFilter(packVerbs(filters.pack, filters.edFilter), (v) => v.b, "v:").length;
    if (section === "irreg") return dueFilter(irregPool(filters.irregFilter), (v) => v.b, "i:").length;
    if (section === "work") return dueFilter(workPool(filters.workCat), (x) => x.es, "p:").length;
    if (section === "topic") return dueFilter(topicPool(filters.topic), (x) => x.w, srsPrefix(section)).length;
    return dueFilter(vocabPool(filters.level), (x) => x.w, "w:").length;
  })();

  const poolSize = (() => {
    if (section === "verbs") return packVerbs(filters.pack, filters.edFilter).length;
    if (section === "irreg") return irregPool(filters.irregFilter).length;
    if (section === "work") return workPool(filters.workCat).length;
    if (section === "topic") return topicPool(filters.topic).length;
    return vocabPool(filters.level).length;
  })();

  const set = (patch: Partial<typeof filters>) => filtersStore.set((f) => ({ ...f, ...patch }));

  const genVocabAI = async () => {
    if (!aiAvailable() || busy) return;
    setBusy(true);
    setAiMsg("Generando palabras nuevas…");
    try {
      const raw = await aiVocab(filters.level, 10);
      const parsed = JSON.parse(raw.replace(/^[^[]*/, "").replace(/[^\]]*$/, "")) as { w: string; es: string }[];
      const cur = genVocabStore.get();
      const existing = new Set([...vocabPool(filters.level).map((x) => x.w)]);
      const fresh = parsed
        .filter((x) => x && x.w && x.es && !existing.has(x.w.toLowerCase()))
        .map((x) => ({ w: x.w.toLowerCase(), es: x.es, level: filters.level }));
      saveGenVocab({ ...cur, [filters.level]: [...cur[filters.level], ...fresh] });
      setAiMsg(fresh.length ? `✓ ${fresh.length} palabras nuevas añadidas.` : "No llegaron palabras nuevas.");
    } catch {
      setAiMsg("No se pudo generar. Intenta más tarde.");
    } finally {
      setBusy(false);
    }
  };

  const genPhrasesAI = async () => {
    if (!aiAvailable() || busy) return;
    setBusy(true);
    setAiMsg("Generando frases nuevas…");
    try {
      const cat = filters.workCat === "all" || filters.workCat === "mine" ? "meet" : filters.workCat;
      const raw = await aiPhrase(cat);
      const parsed = JSON.parse(raw.replace(/^[^[]*/, "").replace(/[^\]]*$/, "")) as { es: string; en: string }[];
      const cur = genPhrasesStore.get();
      const existing = new Set(workPool("all").map((p) => p.en.toLowerCase()));
      const fresh: WorkPhrase[] = parsed
        .filter((x) => x && x.es && x.en && !existing.has(x.en.toLowerCase()))
        .map((x) => ({ c: cat, es: x.es, en: x.en }));
      saveGenPhrases([...cur, ...fresh]);
      setAiMsg(fresh.length ? `✓ ${fresh.length} frases nuevas añadidas.` : "No llegaron frases nuevas.");
    } catch {
      setAiMsg("No se pudo generar. Intenta más tarde.");
    } finally {
      setBusy(false);
    }
  };

  const addMyPhrase = async () => {
    const es = newPhrase.trim();
    if (!es || busy) return;
    setNewPhrase("");
    if (aiAvailable()) {
      setBusy(true);
      setAiMsg("Traduciendo…");
      try {
        const en = await aiTranslate(es);
        saveMyPhrases([...myPhrasesStore.get(), { es, en: en || "" }]);
        setAiMsg(en ? "✓ Frase añadida y traducida." : "Frase añadida; traduce con ✨ cuando haya conexión.");
      } catch {
        saveMyPhrases([...myPhrasesStore.get(), { es, en: "" }]);
        setAiMsg("Frase añadida sin traducción (proxy no disponible).");
      } finally {
        setBusy(false);
      }
    } else {
      saveMyPhrases([...myPhrasesStore.get(), { es, en: "" }]);
      setAiMsg("Frase guardada. La traducción IA requiere el servidor LexiUp.");
    }
  };

  return (
    <div className="fade-in">
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "6px 0 12px" }}>
        <button className="icon-btn" onClick={() => go({ name: "tab", tab: "study" })} aria-label="Volver">
          ←
        </button>
        <h1 className="h-display" style={{ fontSize: 22 }}>
          {meta.ico} {meta.name}
        </h1>
      </div>

      {/* -------- filtros por sección -------- */}
      {section === "verbs" && (
        <>
          <div className="chips">
            {(["all", "core", "tech"] as const).map((p) => (
              <button key={p} className={"chip" + (filters.pack === p ? " active" : "")} onClick={() => set({ pack: p })}>
                {p === "all" ? "Todos" : p === "core" ? "Núcleo" : "💻 Tech"}
              </button>
            ))}
          </div>
          <div className="chips">
            {ED_CHIPS.map((c) => (
              <button
                key={c.id}
                className={"chip" + (filters.edFilter === c.id ? " active" : "")}
                onClick={() => set({ edFilter: c.id })}
              >
                {c.name}
              </button>
            ))}
          </div>
        </>
      )}
      {section === "irreg" && (
        <div className="chips">
          {IRREG_CHIPS.map((c) => (
            <button
              key={c.id}
              className={"chip" + (filters.irregFilter === c.id ? " active" : "")}
              onClick={() => set({ irregFilter: c.id })}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      {section === "vocab" && (
        <div className="chips">
          {LEVEL_IDS.map((lv) => (
            <button key={lv} className={"chip" + (filters.level === lv ? " active" : "")} onClick={() => set({ level: lv })}>
              {LEVEL_META[lv].ico} {LEVEL_META[lv].name}
            </button>
          ))}
        </div>
      )}
      {section === "topic" && (
        <div className="chips">
          {TOPIC_META.map((t) => (
            <button key={t.id} className={"chip" + (filters.topic === t.id ? " active" : "")} onClick={() => set({ topic: t.id })}>
              {t.ico} {t.name}
            </button>
          ))}
        </div>
      )}
      {section === "work" && (
        <div className="chips">
          <button className={"chip" + (filters.workCat === "all" ? " active" : "")} onClick={() => set({ workCat: "all" })}>
            Todas
          </button>
          {WP_CATS.map((c) => (
            <button key={c.id} className={"chip" + (filters.workCat === c.id ? " active" : "")} onClick={() => set({ workCat: c.id })}>
              {c.ico} {c.name}
            </button>
          ))}
          <button className={"chip" + (filters.workCat === "mine" ? " active" : "")} onClick={() => set({ workCat: "mine" })}>
            ⭐ Mis frases ({myPhrases.length})
          </button>
        </div>
      )}

      <p className="muted" style={{ margin: "4px 4px 12px", fontSize: 13.5 }}>
        {poolSize} tarjetas en este conjunto{dueCount > 0 ? ` · ${dueCount} vencidas de repaso` : ""}
      </p>

      {/* -------- modos -------- */}
      <button className="mode-btn" onClick={() => startSession(section, "study")} disabled={poolSize === 0}>
        <span className="m-ico">📖</span>
        <span className="m-txt">
          <span className="m-h">Estudiar</span>
          <span className="m-d">
            {section === "verbs"
              ? "Cada verbo con su pasado, audio y regla del -ed."
              : section === "irreg"
                ? "Las 3 formas con audio; marca ✓/✗ para tu memoria."
                : section === "work"
                  ? "Lee en español, dilo en inglés y comprueba."
                  : "Flashcards con audio; marca ✓/✗ para tu memoria."}
          </span>
        </span>
      </button>
      <button className="mode-btn exam" onClick={() => startSession(section, "exam")} disabled={poolSize === 0}>
        <span className="m-ico">🏆</span>
        <span className="m-txt">
          <span className="m-h">Examen</span>
          <span className="m-d">20 preguntas al azar, una oportunidad por tarjeta.</span>
        </span>
      </button>
      {(section === "vocab" || section === "topic") && (
        <button className="mode-btn exam" onClick={() => startSession(section, "exam", { inv: true })} disabled={poolSize === 0}>
          <span className="m-ico">🔄</span>
          <span className="m-txt">
            <span className="m-h">Examen inverso ES→EN</span>
            <span className="m-d">Ves la traducción y escribes la palabra en inglés.</span>
          </span>
        </button>
      )}
      {(section === "vocab" || section === "topic" || section === "work") && (
        <button className="mode-btn" onClick={() => startSession(section, "study", { dict: true })} disabled={poolSize === 0}>
          <span className="m-ico">🎧</span>
          <span className="m-txt">
            <span className="m-h">Dictado</span>
            <span className="m-d">Escucha y escribe lo que oíste.</span>
          </span>
        </button>
      )}
      <button
        className="mode-btn"
        onClick={() => startSession(section, "study", { review: true })}
        disabled={dueCount === 0}
      >
        <span className="m-ico">🔁</span>
        <span className="m-txt">
          <span className="m-h">Repaso ({dueCount})</span>
          <span className="m-d">Solo las tarjetas vencidas del repaso espaciado.</span>
        </span>
      </button>

      {/* -------- IA -------- */}
      {section === "vocab" && (
        <button className="mode-btn" onClick={genVocabAI} disabled={busy || !aiAvailable()}>
          <span className="m-ico">✨</span>
          <span className="m-txt">
            <span className="m-h">Generar palabras nuevas (IA)</span>
            <span className="m-d">
              {aiAvailable() ? GEN_DESC[filters.level] ?? "Añade vocabulario nuevo a este nivel." : "Requiere el servidor LexiUp (próximamente)."}
            </span>
          </span>
        </button>
      )}
      {section === "work" && (
        <>
          <button className="mode-btn" onClick={genPhrasesAI} disabled={busy || !aiAvailable()}>
            <span className="m-ico">✨</span>
            <span className="m-txt">
              <span className="m-h">Generar frases nuevas (IA)</span>
              <span className="m-d">
                {aiAvailable()
                  ? WP_GEN_DESC[filters.workCat] ?? "Añade frases nuevas a esta categoría."
                  : "Requiere el servidor LexiUp (próximamente)."}
              </span>
            </span>
          </button>
          <div className="card">
            <b>⭐ Añadir frase propia</b>
            <p className="muted" style={{ fontSize: 13, margin: "4px 0 10px" }}>
              Escribe una frase en español que uses en tu trabajo; la IA la traduce.
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="dict-input"
                style={{ marginTop: 0, textAlign: "left" }}
                value={newPhrase}
                onChange={(e) => setNewPhrase(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addMyPhrase()}
                placeholder="P. ej.: ¿Puedes revisar mi pull request?"
                maxLength={200}
              />
              <button className="send-btn" onClick={addMyPhrase} disabled={busy || !newPhrase.trim()} aria-label="Añadir frase">
                ＋
              </button>
            </div>
            {filters.workCat === "mine" && myPhrases.length > 0 && (
              <div style={{ marginTop: 10 }}>
                {myPhrases.map((p, i) => (
                  <div key={i} className="sr-row">
                    <div className="sr-mid">
                      <b>{p.es}</b>
                      <span className="sr-es">{p.en || "— sin traducir —"}</span>
                    </div>
                    <button
                      className="icon-btn"
                      aria-label="Eliminar frase"
                      onClick={() => saveMyPhrases(myPhrases.filter((_, j) => j !== i))}
                    >
                      🗑
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
      {aiMsg && (
        <p className="muted" style={{ margin: "2px 4px", fontSize: 13.5 }} aria-live="polite">
          {aiMsg}
        </p>
      )}
    </div>
  );
}
