/**
 * SRS Leitner de 6 cajas — portado 1:1 del vanilla.
 * Claves: `v:`|`i:`|`w:`|`p:` + palabra. `d` = día-época de vencimiento.
 */
import { KEYS, storageGet, storageSet } from "./storage";
import { createStore } from "./store";
import type { SectionId } from "./types";

export const SRS_INT = [0, 1, 3, 7, 14, 30]; // días por caja (0–5)

export interface SrsItem {
  b: number; // caja 0–5
  d: number; // día de vencimiento
}

export interface SrsState {
  items: Record<string, SrsItem>;
  days: Record<string, number>; // día-época → tarjetas respondidas
}

export const srsStore = createStore<SrsState>({ items: {}, days: {} });

export function dayNum(): number {
  return Math.floor(Date.now() / 86400000);
}

export async function loadSRS(): Promise<void> {
  const v = await storageGet<SrsState>(KEYS.srs);
  if (v && v.items && v.days) srsStore.set(v);
}

let saveT: ReturnType<typeof setTimeout> | null = null;
function saveSRS(): void {
  if (saveT) clearTimeout(saveT);
  saveT = setTimeout(() => storageSet(KEYS.srs, srsStore.get()), 400);
}

export function srsPrefix(section: SectionId): "v:" | "i:" | "w:" | "p:" {
  return section === "verbs" ? "v:" : section === "irreg" ? "i:" : section === "work" ? "p:" : "w:";
}

/** Registra un resultado. Devuelve el estado actualizado. */
export function srsRecord(section: SectionId, word: string, ok: boolean): void {
  if (!word) return;
  const today = dayNum();
  const k = srsPrefix(section) + word;
  srsStore.set((s) => {
    const prev = s.items[k] || { b: 0, d: today };
    const b = ok ? Math.min(5, (prev.b || 0) + 1) : 0;
    const it = { b, d: today + SRS_INT[b] };
    return {
      items: { ...s.items, [k]: it },
      days: { ...s.days, ["" + today]: (s.days["" + today] || 0) + 1 },
    };
  });
  saveSRS();
}

export function dueFilter<T>(arr: T[], getW: (x: T) => string, prefix: string): T[] {
  const t = dayNum();
  const items = srsStore.get().items;
  return arr.filter((x) => {
    const it = items[prefix + getW(x)];
    return it && it.b < 5 && it.d <= t;
  });
}

export function srsStats(): { mastered: number; due: number; streak: number } {
  const s = srsStore.get();
  const t = dayNum();
  let mastered = 0;
  let due = 0;
  for (const k in s.items) {
    const it = s.items[k];
    if (it.b >= 4) mastered++;
    else if (it.d <= t) due++;
  }
  let streak = 0;
  let d = t;
  if (!s.days["" + d]) d--; // hoy aún sin actividad: cuenta desde ayer
  while (s.days["" + d]) {
    streak++;
    d--;
  }
  return { mastered, due, streak };
}
