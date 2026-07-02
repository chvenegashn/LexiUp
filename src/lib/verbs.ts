/** Clasificador -ed y formas de pasado — portado 1:1 del vanilla. */
import { DOUBLE, EXC } from "../data";
import type { EdKind, Verb } from "./types";

const VOWELS = new Set(["a", "e", "i", "o", "u"]);

export function edSound(w: string): EdKind {
  if (EXC[w]) return EXC[w];
  if (w.endsWith("e")) {
    const s2 = w.slice(-2);
    if (s2 === "te" || s2 === "de") return "id";
    if (s2 === "ce") return "t";
    if (s2 === "ke" || s2 === "pe" || s2 === "fe") return "t";
    return "d"; // ze, ge, ve, le, me, ne, re, vocal+e
  }
  const last = w.slice(-1);
  const s2 = w.slice(-2);
  if (last === "t" || last === "d") return "id";
  if (last === "p" || last === "k" || last === "x") return "t";
  if (s2 === "ss" || s2 === "sh" || s2 === "ch" || s2 === "gh" || s2 === "ph") return "t";
  if (last === "f") return "t";
  return "d"; // b,g,m,n,l,r,w,y, vocales, ng...
}

export function whyText(w: string, k: EdKind): string {
  if (k === "id") {
    const lastSoundD = w.endsWith("d") || w.endsWith("de");
    return lastSoundD ? "ends in a /d/ sound" : "ends in a /t/ sound";
  }
  if (k === "t") return "ends in a voiceless sound (no throat vibration)";
  return "ends in a voiced sound (vowel, or b·g·v·z·m·n·l·r)";
}

export function pastForm(w: string): string {
  if (w.endsWith("e")) return w + "d";
  const last = w.slice(-1);
  const prev = w.slice(-2, -1);
  if (last === "y") {
    return VOWELS.has(prev) ? w + "ed" : w.slice(0, -1) + "ied";
  }
  if (DOUBLE.has(w)) return w + last + "ed";
  return w + "ed";
}

/** Pronunciación silabeada del pasado, para el botón "cómo suena". */
export function syllableSay(v: Verb): string {
  if (v.k === "id") return v.p.slice(0, -2) + "-" + v.p.slice(-2);
  if (v.k === "t") return v.b.replace(/e$/, "") + "t";
  return v.b.replace(/e$/, "") + "d";
}

/** Pasado regular "ingenuo" — usado para distractores de irregulares. */
export function regPast(b: string): string {
  b = ("" + b).toLowerCase();
  if (/e$/.test(b)) return b + "d";
  if (/[^aeiou]y$/.test(b)) return b.slice(0, -1) + "ied";
  return b + "ed";
}

export const ED_LABEL: Record<EdKind, string> = { id: "/ɪd/", t: "/t/", d: "/d/" };
export const ED_EXAMPLE: Record<EdKind, string> = { id: "want-ed", t: "workt", d: "playd" };
