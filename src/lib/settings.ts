/** Tema, escala tipográfica y onboarding — mismas claves que el vanilla. */
import { KEYS, storageGet, storageSet } from "./storage";
import { createStore } from "./store";

export type ThemePref = "auto" | "light" | "dark";

export const themeStore = createStore<ThemePref>("auto");
export const textScaleStore = createStore<number>(1);
export const onboardedStore = createStore<boolean>(true); // true hasta cargar, para no parpadear

export function applyTheme(pref: ThemePref): void {
  const root = document.documentElement;
  if (pref === "auto") {
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.setAttribute("data-theme", dark ? "dark" : "light");
  } else {
    root.setAttribute("data-theme", pref);
  }
}

export function setTheme(pref: ThemePref): void {
  themeStore.set(pref);
  storageSet(KEYS.theme, pref);
  applyTheme(pref);
}

export function applyTextScale(v: number): void {
  // igual que el vanilla: zoom del documento
  (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = v === 1 ? "" : String(v);
}

export function setTextScale(v: number): void {
  const s = Math.min(1.4, Math.max(0.9, Math.round(v * 10) / 10));
  textScaleStore.set(s);
  storageSet(KEYS.textscale, s);
  applyTextScale(s);
}

export function setOnboarded(): void {
  onboardedStore.set(true);
  storageSet(KEYS.onboarded, true);
}

export async function loadSettings(): Promise<void> {
  const [theme, scale, ob] = await Promise.all([
    storageGet<ThemePref>(KEYS.theme),
    storageGet<number>(KEYS.textscale),
    storageGet<boolean>(KEYS.onboarded),
  ]);
  if (theme === "auto" || theme === "light" || theme === "dark") themeStore.set(theme);
  if (typeof scale === "number" && scale >= 0.9 && scale <= 1.4) textScaleStore.set(scale);
  onboardedStore.set(!!ob);
  applyTheme(themeStore.get());
  applyTextScale(textScaleStore.get());
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (themeStore.get() === "auto") applyTheme("auto");
  });
}
