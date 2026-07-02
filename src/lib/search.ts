/** Buscador global sobre los 5 conjuntos — portado del vanilla. */
import { IRREGULAR_VERBS, TOPICS, VERBS } from "../data";
import { allVocabAll, allWorkAll } from "./pools";

export interface SearchResult {
  badge: string;
  a: string;
  b: string;
  say: string;
}

export function globalSearch(q: string): SearchResult[] {
  q = q.toLowerCase().trim();
  if (q.length < 2) return [];
  const out: SearchResult[] = [];
  const push = (badge: string, a: string, b: string, say: string) => {
    if (out.length < 20) out.push({ badge, a, b, say });
  };
  for (const v of VERBS) {
    if (v.b.toLowerCase().includes(q) || v.es.toLowerCase().includes(q)) push("🧩", `${v.b} → ${v.p}`, v.es, v.p);
  }
  for (const v of IRREGULAR_VERBS) {
    if (out.length >= 20) break;
    if (v.b.toLowerCase().includes(q) || v.es.toLowerCase().includes(q))
      push("🌀", `${v.b} → ${v.past} → ${v.pp}`, v.es, v.b + ", " + v.past + ", " + v.pp);
  }
  for (const w of allVocabAll()) {
    if (out.length >= 20) break;
    if (w.w.toLowerCase().includes(q) || w.es.toLowerCase().includes(q)) push("📚", w.w, w.es, w.w);
  }
  for (const t in TOPICS) {
    for (const w of TOPICS[t]) {
      if (out.length >= 20) break;
      if (w.w.toLowerCase().includes(q) || w.es.toLowerCase().includes(q)) push("🗂", w.w, w.es, w.w);
    }
  }
  for (const p of allWorkAll()) {
    if (out.length >= 20) break;
    if (p.es.toLowerCase().includes(q) || p.en.toLowerCase().includes(q)) push("💼", p.en, p.es, p.en);
  }
  return out;
}
