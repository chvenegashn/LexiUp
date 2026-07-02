import { useEffect, useRef, useState } from "react";
import { LEVEL_META, TOPIC_META, WP_CATS, wordEmoji } from "../data";
import { aiAvailable, aiExample } from "../lib/ai";
import { dayNum, srsRecord, srsStats } from "../lib/srs";
import { saveDailyDone } from "../lib/progress";
import { lev, normWord, simRatio } from "../lib/similarity";
import { speak, speakTap, stopAudio } from "../lib/tts";
import { ED_EXAMPLE, ED_LABEL, syllableSay, whyText } from "../lib/verbs";
import type { DeckCard, IrregCard, SectionId, Verb, VocabCard, WorkCard } from "../lib/types";
import AudioBar from "../components/AudioBar";
import { filtersStore, startDaily, startSession } from "../state/session";
import { go, type PlaySession } from "../state/nav";

interface Ans {
  chosen: number;
  correct: boolean;
  solved?: boolean;
  firstTry?: boolean;
  typed?: string;
  pct?: number;
  revealed?: boolean;
}

const exCache: Record<string, string> = {};

function isVerb(c: DeckCard): c is Verb {
  return "k" in c && "p" in c;
}
function isIrreg(c: DeckCard): c is IrregCard {
  return "pp" in c;
}
function isVocab(c: DeckCard): c is VocabCard {
  return "w" in c && !("pp" in c);
}

export default function Player({ session }: { session: PlaySession }) {
  const { deck, mode, kinds, daily, dictation, invExam } = session;
  const [idx, setIdx] = useState(0);
  const [ans, setAns] = useState<(Ans | null)[]>(() => new Array(deck.length).fill(null));
  const [dir, setDir] = useState<"l" | "r">("l");
  const attempts = useRef(0);
  const counters = useRef({ ok: 0, no: 0 });
  const touchX = useRef<number | null>(null);

  const done = idx >= deck.length;
  const card = done ? null : deck[idx];
  const cardSection: SectionId = daily && kinds && idx < deck.length ? kinds[idx] : session.section;
  const a = done ? null : ans[idx];

  useEffect(() => {
    stopAudio();
    attempts.current = 0;
  }, [idx]);
  useEffect(() => () => stopAudio(), []);

  const record = (word: string, ok: boolean) => {
    if (ok) counters.current.ok++;
    else counters.current.no++;
    srsRecord(cardSection, word, ok);
  };

  const setA = (v: Ans) => setAns((prev) => prev.map((x, i) => (i === idx ? v : x)));
  const nav = (d: number) => {
    setDir(d > 0 ? "l" : "r");
    setIdx((i) => Math.max(0, i + d));
  };

  // navegación bloqueada hasta responder (examen y quizzes de estudio)
  const edFilter = filtersStore.get().edFilter;
  const canNext = (() => {
    if (done || !card) return false;
    if (mode === "study" && isVerb(card) && cardSection === "verbs") return edFilter !== "all" || !!(a && a.solved);
    if (mode === "exam" || dictation || invExam) return !!a;
    return true; // flashcards: navegación libre
  })();

  const score = ans.filter((x) => x && x.correct).length;
  const statusText = done
    ? mode === "exam"
      ? `Examen · ${score} / ${deck.length}`
      : daily
        ? "Hoy · completada"
        : `Estudio · ${deck.length} / ${deck.length}`
    : mode === "exam"
      ? `Examen · ${idx + 1} / ${deck.length} · ✓ ${score}`
      : `${daily ? "Hoy" : dictation ? "Dictado" : session.reviewing ? "Repaso" : "Estudio"} · ${idx + 1} / ${deck.length}`;

  // racha visual dentro de la sesión
  let curStreak = 0;
  for (let i = 0; i <= idx && i < ans.length; i++) {
    const x = ans[i];
    const good = mode === "exam" ? x && x.correct : x && x.solved && x.firstTry;
    if (good) curStreak++;
    else curStreak = 0;
  }

  const exit = () => {
    stopAudio();
    if (daily) go({ name: "tab", tab: "home" });
    else go({ name: "section", section: session.section });
  };

  return (
    <div
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null || done) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) < 60) return;
        if (dx < 0 && canNext) nav(1);
        else if (dx > 0 && idx > 0) nav(-1);
      }}
    >
      <div className="player-top">
        <button className="icon-btn" onClick={exit} aria-label="Salir">
          ✕
        </button>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: (done ? 100 : (idx / deck.length) * 100) + "%" }} />
        </div>
        <span className="p-status">{statusText}</span>
        {curStreak > 1 && !done && <span className="streak-pill">🔥 {curStreak}</span>}
      </div>

      {done ? (
        daily ? (
          <DailyEnd ok={counters.current.ok} no={counters.current.no} />
        ) : (
          <End session={session} ans={ans} counters={counters.current} />
        )
      ) : (
        <div key={idx} className={dir === "l" ? "slide-l" : "slide-r"}>
          {isVerb(card!) && cardSection === "verbs" && (
            <VerbQuiz
              v={card as Verb}
              a={a}
              mode={mode}
              attempts={attempts}
              record={record}
              onAnswer={setA}
            />
          )}
          {isIrreg(card!) && (
            <IrregQuiz it={card as IrregCard} a={a} mode={mode} attempts={attempts} record={record} onAnswer={setA} advance={() => nav(1)} />
          )}
          {isVocab(card!) && (cardSection === "vocab" || cardSection === "topic") && (
            <VocabQuiz
              it={card as VocabCard}
              a={a}
              mode={mode}
              dictation={dictation}
              section={cardSection}
              attempts={attempts}
              record={record}
              onAnswer={setA}
              advance={() => nav(1)}
            />
          )}
          {!isVerb(card!) && !isIrreg(card!) && !isVocab(card!) && (
            <WorkQuiz
              it={card as WorkCard}
              a={a}
              mode={mode}
              dictation={dictation}
              attempts={attempts}
              record={record}
              onAnswer={setA}
              advance={() => nav(1)}
            />
          )}
          <div className="card-nav">
            <button className="nav-btn" disabled={idx === 0} onClick={() => nav(-1)}>
              ← Atrás
            </button>
            <button className="nav-btn primary" disabled={!canNext} onClick={() => nav(1)}>
              Siguiente →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Verbos -ed ---------------- */
function VerbQuiz({
  v,
  a,
  mode,
  attempts,
  record,
  onAnswer,
}: {
  v: Verb;
  a: Ans | null;
  mode: string;
  attempts: React.MutableRefObject<number>;
  record: (w: string, ok: boolean) => void;
  onAnswer: (a: Ans) => void;
}) {
  const [wrongTried, setWrongTried] = useState<string[]>([]);
  useEffect(() => setWrongTried([]), [v.b]);
  const K = ["id", "t", "d"] as const;
  const answered = mode === "exam" ? !!a : !!(a && a.solved);
  const chosenK = a && a.chosen >= 0 ? K[a.chosen] : null;

  const choose = (k: (typeof K)[number]) => {
    if (answered) return;
    if (attempts.current === 0) record(v.b, k === v.k);
    attempts.current++;
    if (mode === "study" && k !== v.k) {
      setWrongTried((w) => [...w, k]);
      return;
    }
    onAnswer({ chosen: K.indexOf(k), correct: k === v.k, solved: true, firstTry: attempts.current === 1 });
    speak(v.p);
  };

  const ok = chosenK === v.k;
  return (
    <div className="card qcard">
      <p className="q-sub">Verbo regular (-ed){mode === "exam" ? " · examen" : ""}</p>
      <h2 className="q-word" onClick={() => speakTap(v.b)}>
        {v.b}
      </h2>
      <p className="q-sub">{v.es}</p>
      <p className="q-sub">
        pasado: <b>{v.p}</b>{" "}
        <button className="icon-btn inline" onClick={() => speakTap(v.p)} aria-label="Escuchar pasado">
          🔊
        </button>
      </p>
      <AudioBar word={v.b} pronTarget={v.p} repList={[v.b, v.p]} />
      <p className="q-sub" style={{ marginTop: 14 }}>
        ¿Cómo se pronuncia el <b>-ed</b>?
      </p>
      <div className="opts" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
        {K.map((k) => {
          let cls = "opt";
          if (answered) {
            if (k === v.k) cls += " good";
            else if (k === chosenK) cls += " bad";
            else cls += " dim";
          } else if (wrongTried.includes(k)) cls += " bad dim";
          return (
            <button key={k} className={cls} disabled={answered || wrongTried.includes(k)} onClick={() => choose(k)}>
              <span style={{ display: "block", fontSize: 17 }}>{ED_LABEL[k]}</span>
              <span style={{ display: "block", fontSize: 12, opacity: 0.75 }}>{ED_EXAMPLE[k]}</span>
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={"feedback " + (ok ? "ok" : "no")}>
          {ok ? (
            <>
              Correcto — <b>{ED_LABEL[v.k]}</b>. “{v.b}” {whyText(v.b, v.k)}, so you say <b>{syllableSay(v)}</b>.
            </>
          ) : (
            <>
              Casi — es <b>{ED_LABEL[v.k]}</b>. “{v.b}” {whyText(v.b, v.k)}, so you say <b>{syllableSay(v)}</b>.
            </>
          )}
        </div>
      )}
      {!answered && wrongTried.length > 0 && (
        <div className="feedback no">Casi — inténtalo otra vez. ({ED_LABEL[wrongTried[wrongTried.length - 1] as "id" | "t" | "d"]} no aplica para “{v.b}”.)</div>
      )}
    </div>
  );
}

/* ---------------- Irregulares ---------------- */
function IrregQuiz({
  it,
  a,
  mode,
  attempts,
  record,
  onAnswer,
  advance,
}: {
  it: IrregCard;
  a: Ans | null;
  mode: string;
  attempts: React.MutableRefObject<number>;
  record: (w: string, ok: boolean) => void;
  onAnswer: (a: Ans) => void;
  advance: () => void;
}) {
  const forms = [...new Set([it.b, it.past, it.pp].filter(Boolean))];
  if (mode !== "exam") {
    return (
      <div className="card qcard">
        <p className="q-sub">Verbo irregular</p>
        <h2 className="q-word" onClick={() => speakTap(it.b)}>
          {it.b}
        </h2>
        <p className="q-sub">{it.es}</p>
        <p className="q-phrase">
          {forms.map((f, i) => (
            <span key={f}>
              {i > 0 && <span className="muted"> → </span>}
              <b style={{ cursor: "pointer" }} onClick={() => speakTap(f)}>
                {f}
              </b>
            </span>
          ))}
        </p>
        <AudioBar word={it.b} pronTarget={it.past} repList={forms} />
        <div className="mark-row">
          <button
            className="mark-btn no"
            onClick={() => {
              record(it.b, false);
              advance();
            }}
          >
            ✗ Difícil
          </button>
          <button
            className="mark-btn ok"
            onClick={() => {
              record(it.b, true);
              advance();
            }}
          >
            ✓ La sé
          </button>
        </div>
      </div>
    );
  }
  const answered = !!a;
  const choose = (i: number) => {
    if (answered) return;
    if (attempts.current === 0) record(it.b, i === it.correct);
    attempts.current++;
    onAnswer({ chosen: i, correct: i === it.correct });
    speak(it.past + ", " + it.pp);
  };
  return (
    <div className="card qcard">
      <p className="q-sub">Verbo irregular · examen</p>
      <h2 className="q-word" onClick={() => speakTap(it.b)}>
        {it.b}
      </h2>
      <p className="q-sub">{it.es}</p>
      <AudioBar word={it.b} pronTarget={it.past} repList={forms} />
      <p className="q-sub" style={{ marginTop: 14 }}>
        Elige <b>pasado · participio</b>
      </p>
      <div className="opts">
        {it.opts.map((o, i) => {
          let cls = "opt";
          if (answered) {
            if (i === it.correct) cls += " good";
            else if (i === a!.chosen) cls += " bad";
            else cls += " dim";
          }
          return (
            <button key={i} className={cls} disabled={answered} onClick={() => choose(i)}>
              {o}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={"feedback " + (a!.correct ? "ok" : "no")}>
          {a!.correct ? "Correcto — " : "Casi — "}
          <b>
            {it.b} → {it.past} · {it.pp}
          </b>
          {it.reg ? " (también acepta la forma regular)" : ""}
        </div>
      )}
    </div>
  );
}

/* ---------------- Vocabulario / Temas ---------------- */
function VocabQuiz({
  it,
  a,
  mode,
  dictation,
  section,
  attempts,
  record,
  onAnswer,
  advance,
}: {
  it: VocabCard;
  a: Ans | null;
  mode: string;
  dictation: boolean;
  section: SectionId;
  attempts: React.MutableRefObject<number>;
  record: (w: string, ok: boolean) => void;
  onAnswer: (a: Ans) => void;
  advance: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [showOpts, setShowOpts] = useState(false);
  const [wrongTried, setWrongTried] = useState<number[]>([]);
  const [example, setExample] = useState<string | null>(exCache["voc:" + it.w] || null);
  useEffect(() => {
    setTyped("");
    setShowOpts(false);
    setWrongTried([]);
    setExample(exCache["voc:" + it.w] || null);
  }, [it.w]);
  const answeredNow = !!a;
  useEffect(() => {
    if (dictation && !answeredNow) {
      const t = setTimeout(() => speak(it.w), 300);
      return () => clearTimeout(t);
    }
  }, [it.w, dictation, answeredNow]);

  const f = filtersStore.get();
  const topicMeta = TOPIC_META.find((t) => t.id === f.topic);
  const label =
    section === "topic" && topicMeta
      ? `${topicMeta.ico} ${topicMeta.name} · ${LEVEL_META[it.level]?.ico ?? ""}`
      : `${LEVEL_META[it.level]?.ico ?? ""} ${LEVEL_META[it.level]?.name ?? ""}`;
  const emoji = wordEmoji(it.w);

  const loadExample = () => {
    const key = "voc:" + it.w;
    if (exCache[key]) return setExample(exCache[key]);
    if (!aiAvailable()) {
      const fb = `The word "${it.w}" appears often in academic writing.`;
      exCache[key] = fb;
      return setExample(fb);
    }
    setExample("Escribiendo un ejemplo…");
    aiExample(it.w)
      .then((t) => {
        exCache[key] = t;
        setExample(t);
      })
      .catch(() => {
        const fb = `The word "${it.w}" appears often in academic writing.`;
        exCache[key] = fb;
        setExample(fb);
      });
  };

  /* --- dictado --- */
  if (dictation) {
    const answered = !!a;
    const check = () => {
      const t = typed.trim();
      if (!t) return;
      const ok = normWord(t) === normWord(it.w) || lev(normWord(t), normWord(it.w)) <= 1;
      if (attempts.current === 0) record(it.w, ok);
      attempts.current++;
      onAnswer({ chosen: -1, correct: ok, solved: true, typed: t });
      speak(it.w);
    };
    return (
      <div className="card qcard">
        <p className="q-sub">{label} · dictado</p>
        <div className="audio-bar">
          <button className="a-btn" onClick={() => speak(it.w)}>
            🔊
          </button>
          <button className="a-btn" onClick={() => speak(it.w, true)}>
            🐢
          </button>
        </div>
        {answered ? (
          <>
            <h2 className="q-word">{it.w}</h2>
            <p className="q-sub">{it.es}</p>
            <div className={"feedback " + (a!.correct ? "ok" : "no")}>
              {a!.correct ? `Correcto — escribiste “${a!.typed}”.` : (
                <>
                  Casi — era <b>{it.w}</b>; escribiste “{a!.typed}”.
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="q-sub">Escucha 🔊 y escribe la palabra</p>
            <input
              className="dict-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && check()}
              placeholder="Escribe lo que oíste…"
              maxLength={60}
              autoCapitalize="off"
              autoComplete="off"
            />
            <div className="card-nav">
              <button className="nav-btn primary" onClick={check}>
                ✓ Comprobar
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  /* --- examen inverso ES→EN --- */
  if (mode === "exam" && it.inv) {
    const answered = !!a;
    const settle = (ok: boolean, typedV: string, chosen = -1) => {
      if (attempts.current === 0) record(it.w, ok);
      attempts.current++;
      onAnswer({ chosen, correct: ok, solved: true, typed: typedV });
      speak(it.w);
    };
    const check = () => {
      const t = typed.trim();
      if (!t) return;
      settle(normWord(t) === normWord(it.w) || lev(normWord(t), normWord(it.w)) <= 1, t);
    };
    return (
      <div className="card qcard">
        <p className="q-sub">{label} · examen inverso</p>
        <p className="q-phrase">{it.es}</p>
        {answered ? (
          <>
            <h2 className="q-word" onClick={() => speakTap(it.w)}>
              {it.w}
            </h2>
            <div className={"feedback " + (a!.correct ? "ok" : "no")}>
              {a!.correct ? "Correcto" : "Casi"} — <b>{it.w}</b>
              {a!.typed ? ` · escribiste “${a!.typed}”` : ""}{" "}
              <button className="icon-btn inline" onClick={() => speakTap(it.w)}>
                🔊
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="q-sub">
              Escríbelo en <b>inglés</b> (o pide opciones)
            </p>
            <input
              className="dict-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && check()}
              placeholder="Escribe la palabra en inglés…"
              maxLength={60}
              autoCapitalize="off"
              autoComplete="off"
            />
            <div className="card-nav">
              <button className="nav-btn primary" onClick={check}>
                ✓ Comprobar
              </button>
              {!showOpts && (
                <button className="nav-btn" onClick={() => setShowOpts(true)}>
                  💡 Ver opciones
                </button>
              )}
            </div>
            {showOpts && (
              <div className="opts">
                {it.opts.map((o, i) => (
                  <button key={i} className="opt" onClick={() => settle(i === it.correct, "", i)}>
                    {o}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  /* --- estudio = flashcard --- */
  if (mode !== "exam") {
    return (
      <div className="card qcard">
        <p className="q-sub">{label}</p>
        {emoji && <span className="q-emoji">{emoji}</span>}
        <h2 className="q-word" onClick={() => speakTap(it.w)}>
          {it.w}
        </h2>
        <p className="q-sub" style={{ fontSize: 17, fontWeight: 700 }}>
          {it.es}
        </p>
        <AudioBar word={it.w} pronTarget={it.w} repList={[it.w]} />
        <div className="mark-row">
          <button
            className="mark-btn no"
            onClick={() => {
              record(it.w, false);
              advance();
            }}
          >
            ✗ Difícil
          </button>
          <button
            className="mark-btn ok"
            onClick={() => {
              record(it.w, true);
              advance();
            }}
          >
            ✓ La sé
          </button>
        </div>
      </div>
    );
  }

  /* --- examen normal EN→ES --- */
  const answered = !!a;
  const choose = (i: number) => {
    if (answered) return;
    if (attempts.current === 0) record(it.w, i === it.correct);
    attempts.current++;
    onAnswer({ chosen: i, correct: i === it.correct, solved: true, firstTry: attempts.current === 1 });
    speak(it.w);
    loadExample();
  };
  return (
    <div className="card qcard">
      <p className="q-sub">{label} · examen</p>
      {emoji && <span className="q-emoji">{emoji}</span>}
      <h2 className="q-word" onClick={() => speakTap(it.w)}>
        {it.w}
      </h2>
      <AudioBar word={it.w} pronTarget={it.w} repList={[it.w]} />
      <p className="q-sub" style={{ marginTop: 14 }}>
        ¿Qué significa?
      </p>
      <div className="opts">
        {it.opts.map((o, i) => {
          let cls = "opt";
          if (answered) {
            if (i === it.correct) cls += " good";
            else if (i === a!.chosen) cls += " bad";
            else cls += " dim";
          } else if (wrongTried.includes(i)) cls += " bad dim";
          return (
            <button key={i} className={cls} disabled={answered || wrongTried.includes(i)} onClick={() => choose(i)}>
              {o}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={"feedback " + (a!.correct ? "ok" : "no")}>
          {a!.correct ? "Correcto — " : "Casi — "}
          <b>{it.w}</b> = {it.es}.
          {example && (
            <span style={{ display: "block", marginTop: 6, fontStyle: "italic" }}>
              {example}{" "}
              <button className="icon-btn inline" onClick={() => speak(example)}>
                🔊
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Trabajo ---------------- */
function WorkQuiz({
  it,
  a,
  mode,
  dictation,
  attempts,
  record,
  onAnswer,
  advance,
}: {
  it: WorkCard;
  a: Ans | null;
  mode: string;
  dictation: boolean;
  attempts: React.MutableRefObject<number>;
  record: (w: string, ok: boolean) => void;
  onAnswer: (a: Ans) => void;
  advance: () => void;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => setTyped(""), [it.es]);
  const cat = WP_CATS.find((c) => c.id === it.c) || { ico: "💼", name: "Trabajo" };
  const answered = !!a;
  useEffect(() => {
    if (dictation && !answered) {
      const t = setTimeout(() => speak(it.en), 300);
      return () => clearTimeout(t);
    }
  }, [it.en, dictation, answered]);

  if (dictation) {
    const check = () => {
      const t = typed.trim();
      if (!t) return;
      const r = simRatio(t, it.en);
      const ok = r >= 0.85;
      const pct = Math.round(r * 100);
      if (attempts.current === 0) record(it.es, ok);
      attempts.current++;
      onAnswer({ chosen: -1, correct: ok, solved: true, typed: t, pct });
      speak(it.en);
    };
    return (
      <div className="card qcard">
        <p className="q-sub">
          {cat.ico} {cat.name} · dictado
        </p>
        <div className="audio-bar">
          <button className="a-btn" onClick={() => speak(it.en)}>
            🔊
          </button>
          <button className="a-btn" onClick={() => speak(it.en, true)}>
            🐢
          </button>
        </div>
        {answered ? (
          <>
            <p className="q-phrase">{it.en}</p>
            <p className="q-sub">{it.es}</p>
            <div className={"feedback " + (a!.correct ? "ok" : "no")}>
              {a!.correct ? `Correcto (${a!.pct}% de coincidencia).` : `Casi (${a!.pct}%) — compara tu versión: “${a!.typed}”.`}
            </div>
          </>
        ) : (
          <>
            <p className="q-sub">Escucha 🔊 y escribe la frase</p>
            <input
              className="dict-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && check()}
              placeholder="Escribe lo que oíste…"
              maxLength={200}
              autoCapitalize="off"
              autoComplete="off"
            />
            <div className="card-nav">
              <button className="nav-btn primary" onClick={check}>
                ✓ Comprobar
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  if (mode === "exam") {
    const choose = (i: number) => {
      if (answered) return;
      if (attempts.current === 0) record(it.es, i === it.correct);
      attempts.current++;
      onAnswer({ chosen: i, correct: i === it.correct });
      speak(it.en);
    };
    return (
      <div className="card qcard">
        <p className="q-sub">
          {cat.ico} {cat.name} · examen
        </p>
        <p className="q-phrase">{it.es}</p>
        <p className="q-sub">¿Cómo lo dices en inglés?</p>
        <div className="opts" style={{ textAlign: "left" }}>
          {it.opts.map((o, i) => {
            let cls = "opt";
            if (answered) {
              if (i === it.correct) cls += " good";
              else if (i === a!.chosen) cls += " bad";
              else cls += " dim";
            }
            return (
              <button key={i} className={cls} style={{ textAlign: "left" }} disabled={answered} onClick={() => choose(i)}>
                {o}
              </button>
            );
          })}
        </div>
        {answered && (
          <div className={"feedback " + (a!.correct ? "ok" : "no")}>
            {a!.correct ? "Correcto — " : "Casi — "}
            <b>{it.en}</b>{" "}
            <button className="icon-btn inline" onClick={() => speakTap(it.en)}>
              🔊
            </button>
          </div>
        )}
      </div>
    );
  }

  /* estudio: leer ES, decirlo, revelar EN */
  const revealed = a && a.revealed;
  return (
    <div className="card qcard">
      <p className="q-sub">
        {cat.ico} {cat.name}
      </p>
      <p className="q-phrase">{it.es}</p>
      {revealed ? (
        <>
          <p className="q-phrase" style={{ color: "var(--brand-deep)" }}>
            {it.en}
          </p>
          <AudioBar word={it.en} pronTarget={it.en} repList={[it.en]} />
          <div className="mark-row">
            <button
              className="mark-btn no"
              onClick={() => {
                record(it.es, false);
                advance();
              }}
            >
              ✗ Difícil
            </button>
            <button
              className="mark-btn ok"
              onClick={() => {
                record(it.es, true);
                advance();
              }}
            >
              ✓ La sé
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="q-sub">Dilo en inglés y comprueba 👇</p>
          <button
            className="flash-reveal"
            style={{ display: "block", width: "100%" }}
            onClick={() => {
              onAnswer({ chosen: -1, correct: true, solved: true, revealed: true });
              speak(it.en);
            }}
          >
            👁 Mostrar en inglés
          </button>
        </>
      )}
    </div>
  );
}

/* ---------------- Pantallas de fin ---------------- */
function End({ session, ans, counters }: { session: PlaySession; ans: (Ans | null)[]; counters: { ok: number; no: number } }) {
  const { deck, mode, section } = session;
  if (mode === "exam") {
    const total = deck.length;
    const sc = ans.filter((x) => x && x.correct).length;
    const pct = total ? Math.round((sc / total) * 100) : 0;
    const pass = pct >= 70;
    const missed = deck.map((v, i) => ({ v, a: ans[i] })).filter((o) => o.a && !o.a.correct);
    return (
      <div className="card qcard fade-in">
        <span className="end-emoji">{pass ? "🏅" : "📖"}</span>
        <h2 className="h-display" style={{ fontSize: 40, color: pass ? "var(--good)" : "var(--coral)" }}>
          {pct}%
        </h2>
        <p className="q-sub">
          <b>{pass ? "APROBADO" : "A REFORZAR"}</b> · {sc} de {total} correctos
        </p>
        {missed.length > 0 ? (
          <div style={{ textAlign: "left", marginTop: 12 }}>
            <p className="q-sub">
              <b>Para repasar ({missed.length}):</b>
            </p>
            {missed.map((o, i) => (
              <MissedRow key={i} card={o.v} a={o.a!} />
            ))}
          </div>
        ) : (
          <p className="q-sub">¡Perfecto! Ningún error.</p>
        )}
        <div className="card-nav">
          <button className="nav-btn primary" onClick={() => startSession(section, "exam", { inv: session.invExam })}>
            Repetir examen ↻
          </button>
          <button className="nav-btn" onClick={() => go({ name: "section", section })}>
            ≡ Cambiar modo
          </button>
        </div>
      </div>
    );
  }
  const total = deck.length;
  const ft = ans.filter((x) => x && x.firstTry).length;
  const pct = total ? Math.round((ft / total) * 100) : 0;
  let msg: string;
  if (section === "vocab" || section === "topic") {
    msg =
      pct >= 90
        ? "Dominas este conjunto. Pasa al siguiente."
        : pct >= 70
          ? "Muy bien. Repasa las pocas palabras que fallaste."
          : pct >= 50
            ? "Buen avance. Vuelve a estudiar para fijar el vocabulario."
            : "Sigue practicando; el repaso espaciado funciona mejor que una sola sesión.";
  } else if (section === "irreg") {
    msg =
      pct >= 90
        ? "Dominas los irregulares. Las 3 formas ya te salen solas."
        : pct >= 70
          ? "Muy bien. Repasa los pocos pares que fallaste."
          : pct >= 50
            ? "Buen avance. Estudia por patrón (i→a→u, -ought, invariables)."
            : "Sigue practicando. Agrupa por patrón: invariables, 2 formas iguales y 3 formas.";
  } else {
    msg =
      pct >= 90
        ? "Dominado. Acertaste casi todo al primer intento."
        : pct >= 70
          ? "Muy bien. La regla ya es casi automática."
          : pct >= 50
            ? "Buen avance. Repasa los casos /t/ vs /d/ con la prueba de la garganta."
            : "Sigue practicando. Primero busca terminación /t/ o /d/ (→ /ɪd/), luego sonora (/d/) o sorda (/t/).";
  }
  return (
    <div className="card qcard fade-in">
      <span className="end-emoji">🎓</span>
      <h2 className="h-display" style={{ fontSize: 40 }}>
        {pct}%
      </h2>
      <p className="q-sub">
        {ft} de {total} al primer intento
      </p>
      {counters.ok + counters.no > 0 && (
        <p className="q-sub">
          Memoria: ✓ {counters.ok} acertadas · ✗ {counters.no} difíciles — las difíciles volverán en tu 🔁 Repaso.
        </p>
      )}
      <p className="q-sub" style={{ marginTop: 8 }}>
        {msg}
      </p>
      <div className="card-nav">
        <button className="nav-btn primary" onClick={() => startSession(section, "study", { dict: session.dictation })}>
          Estudiar de nuevo ↻
        </button>
        <button className="nav-btn" onClick={() => go({ name: "section", section })}>
          ≡ Cambiar modo
        </button>
      </div>
    </div>
  );
}

function MissedRow({ card, a }: { card: DeckCard; a: Ans }) {
  if (isVerb(card)) {
    const K = ["id", "t", "d"] as const;
    return (
      <div className="sr-row">
        <div className="sr-mid">
          <b>
            {card.b} → {card.p}
          </b>
          <span className="sr-es">
            {ED_LABEL[card.k]} · tu resp.: {a.chosen >= 0 ? ED_LABEL[K[a.chosen]] : a.typed || "—"}
          </span>
        </div>
      </div>
    );
  }
  if (isIrreg(card)) {
    return (
      <div className="sr-row">
        <div className="sr-mid">
          <b>
            {card.b} → {card.past} · {card.pp}
          </b>
          <span className="sr-es">tu resp.: {a.chosen >= 0 ? card.opts[a.chosen] : a.typed || "—"}</span>
        </div>
      </div>
    );
  }
  if (isVocab(card)) {
    return (
      <div className="sr-row">
        <div className="sr-mid">
          <b>{card.inv ? `${card.es} = ${card.w}` : `${card.w} = ${card.es}`}</b>
          <span className="sr-es">tu resp.: {a.chosen >= 0 ? card.opts[a.chosen] : a.typed || "—"}</span>
        </div>
      </div>
    );
  }
  const w = card as WorkCard;
  return (
    <div className="sr-row">
      <div className="sr-mid">
        <b>{w.es}</b>
        <span className="sr-es">
          {w.en} · tu resp.: {a.chosen >= 0 ? w.opts[a.chosen] : a.typed || "—"}
        </span>
      </div>
    </div>
  );
}

function DailyEnd({ ok, no }: { ok: number; no: number }) {
  useEffect(() => {
    saveDailyDone(dayNum());
  }, []);
  const st = srsStats();
  return (
    <div className="card qcard fade-in">
      <span className="end-emoji">🎉</span>
      <h2 className="h-display" style={{ fontSize: 26 }}>
        ¡Práctica de hoy completada!
      </h2>
      <div className="hstats">
        <div className="hstat">
          <span className="hs-val" style={{ color: "var(--good)" }}>
            {ok}
          </span>
          <span className="hs-lbl">✓ acertadas</span>
        </div>
        <div className="hstat">
          <span className="hs-val" style={{ color: "var(--bad)" }}>
            {no}
          </span>
          <span className="hs-lbl">✗ difíciles</span>
        </div>
        <div className="hstat">
          <span className="hs-val" style={{ color: "var(--coral)" }}>
            {st.streak}
          </span>
          <span className="hs-lbl">🔥 racha · días</span>
        </div>
      </div>
      <p className="q-sub">
        {no > 0 ? `Las ${no} difíciles volverán mañana en tu repaso.` : "Todo dominado — el repaso espaciado traerá lo siguiente a su tiempo."}
      </p>
      <div className="card-nav">
        <button className="nav-btn primary" onClick={() => startDaily()}>
          🎯 Otra ronda
        </button>
        <button className="nav-btn" onClick={() => go({ name: "tab", tab: "home" })}>
          🏠 Inicio
        </button>
      </div>
    </div>
  );
}
