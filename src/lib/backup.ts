/** Respaldo export/import — mismo formato JSON que el vanilla (BK_KEYS). */
import { BK_KEYS, storageGetRaw, storageSetRaw } from "./storage";

export async function exportBackup(): Promise<void> {
  const data: Record<string, string> = {};
  for (const k of BK_KEYS) {
    const v = await storageGetRaw(k);
    if (v != null) data[k] = v;
  }
  const blob = new Blob([JSON.stringify({ app: "LexiUp", version: 1, date: new Date().toISOString(), data }, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "lexiup-respaldo-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Restaura un respaldo. Devuelve true si se importó algo. */
export async function importBackup(file: File): Promise<boolean> {
  try {
    const txt = await file.text();
    const parsed = JSON.parse(txt) as { data?: Record<string, string> };
    const data = parsed.data || (parsed as unknown as Record<string, string>);
    let count = 0;
    for (const k of BK_KEYS) {
      if (typeof data[k] === "string") {
        storageSetRaw(k, data[k]);
        count++;
      }
    }
    return count > 0;
  } catch {
    return false;
  }
}
