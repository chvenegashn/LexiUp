/**
 * Capa de persistencia compatible con el contrato `lexiup:*` del vanilla.
 *
 * El vanilla usa `window.storage` (API get/set del entorno artifact/Capacitor);
 * en la web desplegada ese objeto no existe. Aquí: si `window.storage` está
 * presente se usa (misma fuente que el vanilla en Capacitor); si no,
 * `localStorage`. Los valores siempre se guardan como JSON string, igual que
 * el vanilla (`JSON.stringify` en cada set).
 */

interface KVStorage {
  get(key: string): Promise<{ value: string | null } | null>;
  set(key: string, value: string): Promise<void>;
  delete?(key: string): Promise<void>;
}

declare global {
  interface Window {
    storage?: KVStorage;
  }
}

function native(): KVStorage | null {
  if (typeof window !== "undefined" && window.storage && typeof window.storage.get === "function") {
    return window.storage;
  }
  return null;
}

export async function storageGet<T>(key: string): Promise<T | null> {
  try {
    const n = native();
    const raw = n ? (await n.get(key))?.value ?? null : localStorage.getItem(key);
    if (raw == null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: unknown): void {
  try {
    const raw = JSON.stringify(value);
    const n = native();
    if (n) void n.set(key, raw);
    else localStorage.setItem(key, raw);
  } catch {
    /* almacenamiento lleno o bloqueado: se ignora, igual que el vanilla */
  }
}

export async function storageGetRaw(key: string): Promise<string | null> {
  try {
    const n = native();
    return n ? (await n.get(key))?.value ?? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSetRaw(key: string, raw: string): void {
  try {
    const n = native();
    if (n) void n.set(key, raw);
    else localStorage.setItem(key, raw);
  } catch {
    /* ignorar */
  }
}

export const KEYS = {
  srs: "lexiup:srs",
  daily: "lexiup:daily",
  goal: "lexiup:goal",
  myphrases: "lexiup:myphrases",
  genphrases: "lexiup:genphrases",
  genvocab: "lexiup:genvocab",
  irregprog: "lexiup:irregprog",
  voicecfg: "lexiup:voicecfg",
  theme: "lexiup:theme",
  onboarded: "lexiup:onboarded",
  textscale: "lexiup:textscale",
} as const;

/** Claves incluidas en el respaldo export/import — mismas que el vanilla. */
export const BK_KEYS: string[] = [
  KEYS.srs,
  KEYS.myphrases,
  KEYS.genphrases,
  KEYS.genvocab,
  KEYS.irregprog,
  KEYS.voicecfg,
  KEYS.theme,
  KEYS.daily,
  KEYS.goal,
  KEYS.onboarded,
  KEYS.textscale,
];
