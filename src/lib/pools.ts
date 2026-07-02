/** Pools de contenido por sección — equivalentes a vocabPool/topicPool/workPool/packVerbs del vanilla. */
import { IRREGULAR_VERBS, TOPICS, VERBS, VERBS_CORE, VERBS_TECH, VOCAB_LEVELS } from "../data";
import { irregBucket } from "./decks";
import { genPhrasesStore, genVocabStore, myPhrasesStore } from "./progress";
import type { EdKind, IrregVerb, Verb, VocabEntry, VocabLevel, WorkPhrase } from "./types";
import { WORK_PHRASES } from "../data";

export type VerbPack = "all" | "core" | "tech";
export type IrregFilter = "all" | "inv" | "two" | "three";

export function packVerbs(pack: VerbPack, edFilter: EdKind | "all"): Verb[] {
  let p = pack === "tech" ? VERBS_TECH : pack === "core" ? VERBS_CORE : VERBS;
  if (edFilter !== "all") p = p.filter((v) => v.k === edFilter);
  return p;
}

export function irregPool(filter: IrregFilter): IrregVerb[] {
  return filter === "all" ? IRREGULAR_VERBS : IRREGULAR_VERBS.filter((v) => irregBucket(v) === filter);
}

export function vocabPool(level: VocabLevel): VocabEntry[] {
  return (VOCAB_LEVELS[level] || []).concat(genVocabStore.get()[level] || []);
}

export function topicPool(topic: string): VocabEntry[] {
  return TOPICS[topic] || [];
}

export function allVocabAll(): VocabEntry[] {
  const gen = genVocabStore.get();
  let a: VocabEntry[] = [];
  for (const lv of Object.keys(VOCAB_LEVELS) as VocabLevel[]) {
    a = a.concat(VOCAB_LEVELS[lv] || []).concat(gen[lv] || []);
  }
  return a;
}

export function allWorkAll(): WorkPhrase[] {
  return [
    ...WORK_PHRASES,
    ...genPhrasesStore.get(),
    ...myPhrasesStore.get().map((p) => ({ c: "mine", es: p.es, en: p.en })),
  ];
}

export function workPool(cat: string): WorkPhrase[] {
  const all = allWorkAll();
  return cat === "all" ? all : all.filter((p) => p.c === cat);
}
