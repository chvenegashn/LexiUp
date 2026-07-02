/** Arranque de sesiones de práctica — equivalente a start() del vanilla. */
import { buildDailyDeck } from "../lib/daily";
import { EXAM_SIZE, buildIrregDeck, buildVocabDeck, buildVocabDeckInv, buildWorkDeck, shuffle } from "../lib/decks";
import { allWorkAll, irregPool, packVerbs, topicPool, vocabPool, workPool } from "../lib/pools";
import type { IrregFilter, VerbPack } from "../lib/pools";
import { dueFilter, srsPrefix } from "../lib/srs";
import { createStore } from "../lib/store";
import type { DeckCard, EdKind, Mode, SectionId, VocabEntry, VocabLevel, WorkPhrase } from "../lib/types";
import { go } from "./nav";

/** Filtros vivos por sección (no persistidos, igual que el vanilla). */
export const filtersStore = createStore({
  pack: "all" as VerbPack,
  edFilter: "all" as EdKind | "all",
  irregFilter: "all" as IrregFilter,
  level: "foundation" as VocabLevel,
  topic: "tech" as string,
  workCat: "all" as string,
});

export interface StartOpts {
  review?: boolean;
  inv?: boolean;
  dict?: boolean;
}

/** Construye el mazo según sección/modo/filtros. Devuelve false si no hay tarjetas. */
export function startSession(section: SectionId, mode: Mode, opts: StartOpts = {}): boolean {
  const f = filtersStore.get();
  const reviewing = !!opts.review;
  const dictation = !!opts.dict;
  const invExam = !!opts.inv && (section === "vocab" || section === "topic") && mode === "exam";
  let deck: DeckCard[];

  if (section === "vocab" || section === "topic") {
    let pool: VocabEntry[] = section === "topic" ? topicPool(f.topic) : vocabPool(f.level);
    if (reviewing) pool = dueFilter(pool, (x) => x.w, srsPrefix(section));
    const built = invExam ? buildVocabDeckInv(pool) : buildVocabDeck(pool);
    deck = mode === "exam" ? shuffle(built).slice(0, Math.min(EXAM_SIZE, built.length)) : shuffle(built);
  } else if (section === "work") {
    let pool: WorkPhrase[] = workPool(f.workCat);
    if (reviewing) pool = dueFilter(pool, (x) => x.es, "p:");
    const built = buildWorkDeck(pool, allWorkAll());
    deck = mode === "exam" ? shuffle(built).slice(0, Math.min(EXAM_SIZE, built.length)) : shuffle(built);
  } else if (section === "irreg") {
    let base = irregPool(f.irregFilter);
    if (reviewing) base = dueFilter(base, (v) => v.b, "i:");
    const built = buildIrregDeck(base);
    deck = mode === "exam" ? shuffle(built).slice(0, Math.min(EXAM_SIZE, built.length)) : shuffle(built);
  } else {
    let pool = packVerbs(f.pack, f.edFilter);
    if (reviewing) pool = dueFilter(pool, (v) => v.b, "v:");
    deck = mode === "exam" ? shuffle(pool).slice(0, Math.min(EXAM_SIZE, pool.length)) : shuffle(pool);
  }

  if (!deck.length) return false;
  go({
    name: "play",
    session: { section, mode, deck, kinds: null, reviewing, invExam, dictation, daily: false },
  });
  return true;
}

/** Práctica de hoy. Devuelve false si no hay contenido. */
export function startDaily(): boolean {
  const d = buildDailyDeck();
  if (!d) return false;
  go({
    name: "play",
    session: {
      section: "vocab",
      mode: "study",
      deck: d.deck,
      kinds: d.kinds,
      reviewing: false,
      invExam: false,
      dictation: false,
      daily: true,
    },
  });
  return true;
}
