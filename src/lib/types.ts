/** Tipos del dominio LexiUp — espejo de las estructuras del vanilla. */

export type EdKind = "id" | "t" | "d";

export interface Verb {
  b: string; // base
  p: string; // pasado
  k: EdKind; // sonido -ed
  why: string;
  es: string;
  cat: "core" | "tech";
}

export interface IrregVerb {
  b: string;
  past: string;
  pp: string;
  es: string;
  g: string; // agrupación visible ("3 formas", etc.)
  reg?: boolean; // acepta forma regular también
}

export interface IrregCard extends IrregVerb {
  opts: string[];
  correct: number;
}

export interface VocabEntry {
  w: string;
  es: string;
  level: VocabLevel;
}

export type VocabLevel = "foundation" | "advanced" | "mastery" | "phd";

export interface VocabCard extends VocabEntry {
  inv?: boolean;
  opts: string[];
  correct: number;
}

export interface WorkPhrase {
  c: string; // categoría
  es: string;
  en: string;
}

export interface WorkCard extends WorkPhrase {
  opts: string[];
  correct: number;
}

export interface GramCard {
  t: string;
  p: string;
  e: string;
  ex: string[];
}

export interface ChatScenario {
  id: string;
  ico: string;
  name: string;
  desc: string;
  en: string;
}

export interface MyPhrase {
  es: string;
  en: string;
}

export type SectionId = "verbs" | "irreg" | "vocab" | "topic" | "work" | "chat" | "gram" | "read";
export type Mode = "study" | "exam";
export type DailyKind = "verbs" | "irreg" | "vocab" | "work";

export interface Answer {
  correct: boolean; // acertó (primer intento en examen)
  solved: boolean; // llegó a resolverla
  firstTry: boolean;
}

/** Carta genérica del mazo: una de las cuatro formas. */
export type DeckCard = Verb | IrregCard | VocabCard | WorkCard;

export interface Meta {
  id: string;
  ico: string;
  name: string;
  desc?: string;
  sub?: string;
}
