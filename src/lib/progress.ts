/**
 * Estado persistente de usuario: frases propias, generadas, vocab generado,
 * irregulares dominados, meta diaria, día de práctica completada.
 * Mismas claves y formatos que el vanilla.
 */
import { KEYS, storageGet, storageSet } from "./storage";
import { createStore } from "./store";
import type { MyPhrase, VocabEntry, VocabLevel, WorkPhrase } from "./types";

export type GenVocab = Record<VocabLevel, VocabEntry[]>;

export const myPhrasesStore = createStore<MyPhrase[]>([]);
export const genPhrasesStore = createStore<WorkPhrase[]>([]);
export const genVocabStore = createStore<GenVocab>({ foundation: [], advanced: [], mastery: [], phd: [] });
export const irregMasteredStore = createStore<Set<string>>(new Set());
export const goalStore = createStore<number>(20);
export const dailyDoneDayStore = createStore<number>(-1);

export async function loadProgress(): Promise<void> {
  const [myp, genp, genv, irr, goal, daily] = await Promise.all([
    storageGet<MyPhrase[]>(KEYS.myphrases),
    storageGet<WorkPhrase[]>(KEYS.genphrases),
    storageGet<GenVocab>(KEYS.genvocab),
    storageGet<string[]>(KEYS.irregprog),
    storageGet<number>(KEYS.goal),
    storageGet<{ d: number }>(KEYS.daily),
  ]);
  if (Array.isArray(myp)) myPhrasesStore.set(myp);
  if (Array.isArray(genp)) genPhrasesStore.set(genp);
  if (genv && typeof genv === "object") {
    genVocabStore.set({
      foundation: genv.foundation || [],
      advanced: genv.advanced || [],
      mastery: genv.mastery || [],
      phd: genv.phd || [],
    });
  }
  if (Array.isArray(irr)) irregMasteredStore.set(new Set(irr));
  if (typeof goal === "number" && goal >= 5 && goal <= 100) goalStore.set(goal);
  if (daily && typeof daily.d === "number") dailyDoneDayStore.set(daily.d);
}

export function saveMyPhrases(v: MyPhrase[]): void {
  myPhrasesStore.set(v);
  storageSet(KEYS.myphrases, v);
}
export function saveGenPhrases(v: WorkPhrase[]): void {
  genPhrasesStore.set(v);
  storageSet(KEYS.genphrases, v);
}
export function saveGenVocab(v: GenVocab): void {
  genVocabStore.set(v);
  storageSet(KEYS.genvocab, v);
}
export function saveIrregMastered(v: Set<string>): void {
  irregMasteredStore.set(new Set(v));
  storageSet(KEYS.irregprog, [...v]);
}
export function saveGoal(v: number): void {
  const g = Math.min(100, Math.max(5, v));
  goalStore.set(g);
  storageSet(KEYS.goal, g);
}
export function saveDailyDone(day: number): void {
  dailyDoneDayStore.set(day);
  storageSet(KEYS.daily, { d: day });
}
