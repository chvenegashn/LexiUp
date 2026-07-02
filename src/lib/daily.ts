/** Práctica de hoy — plan diario portado 1:1 del vanilla. */
import { IRREGULAR_VERBS, VERBS } from "../data";
import { buildIrregDeck, buildVocabDeck, buildWorkDeck, shuffle } from "./decks";
import { allVocabAll, allWorkAll } from "./pools";
import { dueFilter, srsStore } from "./srs";
import type { DailyKind, DeckCard, IrregVerb, Verb, VocabEntry, WorkPhrase } from "./types";

interface DailySel {
  k: DailyKind;
  x: Verb | IrregVerb | VocabEntry | WorkPhrase;
}

export interface DailyDeck {
  deck: DeckCard[];
  kinds: DailyKind[];
}

export function dailyPlan(): { reviews: DailySel[]; newW: DailySel[]; newP: DailySel[] } {
  const dueV = dueFilter(VERBS, (v) => v.b, "v:");
  const dueI = dueFilter(IRREGULAR_VERBS, (v) => v.b, "i:");
  const dueW = dueFilter(allVocabAll(), (x) => x.w, "w:");
  const dueP = dueFilter(allWorkAll(), (x) => x.es, "p:");
  const reviews = shuffle<DailySel>([
    ...dueV.map((x) => ({ k: "verbs" as const, x })),
    ...dueI.map((x) => ({ k: "irreg" as const, x })),
    ...dueW.map((x) => ({ k: "vocab" as const, x })),
    ...dueP.map((x) => ({ k: "work" as const, x })),
  ]).slice(0, 12);
  const items = srsStore.get().items;
  const newW = shuffle(allVocabAll().filter((x) => !items["w:" + x.w]))
    .slice(0, 5)
    .map((x) => ({ k: "vocab" as const, x }));
  const newP = shuffle(allWorkAll().filter((x) => !items["p:" + x.es]))
    .slice(0, 3)
    .map((x) => ({ k: "work" as const, x }));
  return { reviews, newW, newP };
}

/** Construye el mazo mixto del día. Devuelve null si no hay nada que practicar. */
export function buildDailyDeck(): DailyDeck | null {
  const p = dailyPlan();
  const sel = [...p.reviews, ...shuffle([...p.newW, ...p.newP])];
  if (!sel.length) return null;
  const byK: Record<DailyKind, DailySel["x"][]> = { verbs: [], irreg: [], vocab: [], work: [] };
  sel.forEach((s) => byK[s.k].push(s.x));
  const built: Record<DailyKind, DeckCard[]> = {
    verbs: byK.verbs as Verb[],
    irreg: buildIrregDeck(byK.irreg as IrregVerb[]),
    vocab: buildVocabDeck(byK.vocab as VocabEntry[]),
    work: buildWorkDeck(byK.work as WorkPhrase[], allWorkAll()),
  };
  const pos: Record<DailyKind, number> = { verbs: 0, irreg: 0, vocab: 0, work: 0 };
  return {
    deck: sel.map((s) => built[s.k][pos[s.k]++]),
    kinds: sel.map((s) => s.k),
  };
}
