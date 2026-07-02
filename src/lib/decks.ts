/** Construcción de mazos y opciones — portado 1:1 del vanilla. */
import type { IrregCard, IrregVerb, VocabCard, VocabEntry, WorkCard, WorkPhrase } from "./types";
import { regPast } from "./verbs";

export const EXAM_SIZE = 20;

export function shuffle<T>(a: readonly T[]): T[] {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export function irregBucket(v: IrregVerb): "inv" | "two" | "three" {
  const b = ("" + v.b).toLowerCase();
  const p = ("" + v.past).toLowerCase();
  const pp = ("" + v.pp).toLowerCase();
  if (b === p && p === pp) return "inv";
  if (p === pp) return "two";
  return "three";
}

export function irregOptions(v: IrregVerb): { correct: string; wrong: string[] } {
  const SEP = " · ";
  const correct = v.past + SEP + v.pp;
  const reg = regPast(v.b);
  let cands: string[];
  if (v.reg) {
    // forma dual: el pasado regular también es válido → nunca ofrecerlo como distractor
    cands = [v.pp + SEP + v.pp, v.pp + SEP + v.past].filter((c) => {
      const p = c.split(SEP);
      return p[0] !== reg && p[1] !== reg;
    });
  } else {
    cands = [v.past + SEP + v.past, v.pp + SEP + v.pp, v.pp + SEP + v.past, reg + SEP + reg, reg + SEP + v.pp];
  }
  const wrong: string[] = [];
  cands.forEach((c) => {
    if (c !== correct && !wrong.includes(c)) wrong.push(c);
  });
  return { correct, wrong };
}

export function buildIrregDeck(pool: IrregVerb[]): IrregCard[] {
  return pool.map((v) => {
    const { correct, wrong } = irregOptions(v);
    const w = wrong.slice();
    let guard = 0;
    while (w.length < 3 && guard++ < 60) {
      const o = pool[Math.floor(Math.random() * pool.length)];
      const c = o.past + " · " + o.pp;
      if (c !== correct && !w.includes(c)) w.push(c);
    }
    const opts = shuffle([correct, ...w.slice(0, 3)]);
    return { b: v.b, es: v.es, past: v.past, pp: v.pp, g: v.g, reg: v.reg, opts, correct: opts.indexOf(correct) };
  });
}

export function buildVocabDeck(pool: VocabEntry[]): VocabCard[] {
  return pool.map((it) => {
    const others = pool.filter((x) => x.es !== it.es);
    const picks = shuffle(others).slice(0, 3).map((x) => x.es);
    const opts = shuffle([it.es, ...picks]);
    return { w: it.w, es: it.es, level: it.level, opts, correct: opts.indexOf(it.es) };
  });
}

/** Inverso ES→EN: la pregunta es la traducción; las opciones, palabras en inglés. */
export function buildVocabDeckInv(pool: VocabEntry[]): VocabCard[] {
  return pool.map((it) => {
    const others = shuffle(pool.filter((x) => x.w !== it.w)).slice(0, 3).map((x) => x.w);
    const opts = shuffle([it.w, ...others]);
    return { w: it.w, es: it.es, level: it.level, inv: true, opts, correct: opts.indexOf(it.w) };
  });
}

export function buildWorkDeck(pool: WorkPhrase[], allPhrases: WorkPhrase[]): WorkCard[] {
  const allEn = allPhrases.map((p) => p.en);
  return pool.map((p) => {
    const others = shuffle(allEn.filter((e) => e !== p.en)).slice(0, 3);
    const opts = shuffle([p.en, ...others]);
    return { c: p.c, es: p.es, en: p.en, opts, correct: opts.indexOf(p.en) };
  });
}
