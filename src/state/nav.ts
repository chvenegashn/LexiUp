/** Navegación por estado (sin router): pantalla actual + parámetros de sesión. */
import { createStore } from "../lib/store";
import type { DailyKind, DeckCard, Mode, SectionId } from "../lib/types";

export type Tab = "home" | "study" | "chat" | "settings";

export interface PlaySession {
  section: SectionId; // sección activa (en daily, la de cada tarjeta va en kinds)
  mode: Mode;
  deck: DeckCard[];
  kinds: DailyKind[] | null; // solo práctica diaria
  reviewing: boolean;
  invExam: boolean;
  dictation: boolean;
  daily: boolean;
}

export type Screen =
  | { name: "tab"; tab: Tab }
  | { name: "section"; section: SectionId }
  | { name: "play"; session: PlaySession }
  | { name: "read" }
  | { name: "gram" };

export const screenStore = createStore<Screen>({ name: "tab", tab: "home" });

export function go(s: Screen): void {
  screenStore.set(s);
  window.scrollTo({ top: 0 });
}
