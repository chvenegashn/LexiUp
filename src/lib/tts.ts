/**
 * Audio TTS — motores dispositivo y online (Google Translate), con fallback,
 * repetición ×3/×5 y toque alternado lento. Portado del vanilla.
 * (El motor Piper WASM del vanilla queda pendiente; "piper" cae a dispositivo.)
 */
import { KEYS, storageGet, storageSet } from "./storage";
import { createStore } from "./store";

export type TtsEngine = "device" | "online" | "piper";

export const soundOnStore = createStore<boolean>(true);
export const voiceCfgStore = createStore<{ engine: TtsEngine; voiceName: string | null }>({
  engine: "device",
  voiceName: null,
});
export const enVoicesStore = createStore<SpeechSynthesisVoice[]>([]);

let chosenVoice: SpeechSynthesisVoice | null = null;
let pendingVoiceName: string | null = null;
let ttsAudioEl: HTMLAudioElement | null = null;
let ttsQueue: string[] = [];
let ttsTimer: ReturnType<typeof setTimeout> | null = null;
let ttsToken = 0;

const FEMALE =
  /(female|samantha|victoria|karen|moira|tessa|fiona|serena|allison|ava|susan|zoe|nicky|joana|kate|amelie|aria|jenny|zira|hazel|sonia|libby|michelle|catherine)/i;
const HIQ = /(natural|neural|enhanced|premium|online|siri|google)/i;

function voiceScore(v: SpeechSynthesisVoice): number {
  let s = 0;
  const n = v.name || "";
  if (HIQ.test(n)) s += 4;
  if (/enhanced|premium|natural|neural/i.test(n)) s += 3;
  if (FEMALE.test(n)) s += 2;
  if (/en[-_]?us/i.test(v.lang)) s += 1;
  if (v.localService === false) s += 1;
  return s;
}

export function pickVoice(): void {
  if (!("speechSynthesis" in window)) return;
  const vs = speechSynthesis.getVoices();
  if (!vs.length) return;
  const enVoices = vs.filter((v) => /^en/i.test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a));
  enVoicesStore.set(enVoices);
  if (pendingVoiceName) {
    const m = enVoices.find((v) => v.name === pendingVoiceName);
    if (m) {
      chosenVoice = m;
      pendingVoiceName = null;
    }
  }
  if (!chosenVoice || !enVoices.includes(chosenVoice)) {
    chosenVoice = enVoices[0] || vs[0] || null;
  }
}

export function setVoiceByName(name: string): void {
  const m = enVoicesStore.get().find((v) => v.name === name);
  if (m) chosenVoice = m;
  saveVoiceCfg();
}

export function setEngine(engine: TtsEngine): void {
  voiceCfgStore.set((c) => ({ ...c, engine }));
  saveVoiceCfg();
}

export function currentVoiceName(): string | null {
  return chosenVoice ? chosenVoice.name : null;
}

function saveVoiceCfg(): void {
  storageSet(KEYS.voicecfg, { engine: voiceCfgStore.get().engine, voiceName: chosenVoice ? chosenVoice.name : null });
}

export async function loadVoiceCfg(): Promise<void> {
  const c = await storageGet<{ engine: TtsEngine; voiceName: string | null }>(KEYS.voicecfg);
  if (c) {
    if (c.engine === "device" || c.engine === "online" || c.engine === "piper") {
      voiceCfgStore.set({ engine: c.engine, voiceName: c.voiceName ?? null });
    }
    if (c.voiceName) pendingVoiceName = c.voiceName;
  }
  if ("speechSynthesis" in window) {
    pickVoice();
    speechSynthesis.onvoiceschanged = pickVoice;
  }
}

function speakDevice(text: string, slow?: boolean): void {
  if (!("speechSynthesis" in window)) return;
  try {
    speechSynthesis.cancel();
    if (!chosenVoice) pickVoice();
    const u = new SpeechSynthesisUtterance(text);
    if (chosenVoice) {
      u.voice = chosenVoice;
      u.lang = chosenVoice.lang;
    } else {
      u.lang = "en-US";
    }
    u.rate = slow ? 0.4 : 0.95;
    u.pitch = 1.0;
    speechSynthesis.speak(u);
  } catch {
    /* sin soporte */
  }
}

function ttsEl(): HTMLAudioElement {
  if (!ttsAudioEl) {
    ttsAudioEl = new Audio();
    ttsAudioEl.setAttribute("playsinline", "true");
  }
  return ttsAudioEl;
}

function chunkText(t: string): string[] {
  t = ("" + t).trim();
  const out: string[] = [];
  while (t.length > 190) {
    let cut = t.lastIndexOf(" ", 190);
    if (cut < 80) cut = 190;
    out.push(t.slice(0, cut));
    t = t.slice(cut).trim();
  }
  if (t) out.push(t);
  return out;
}

function ttsUrl(chunk: string): string {
  return "https://translate.google.com/translate_tts?ie=UTF-8&tl=en&client=tw-ob&q=" + encodeURIComponent(chunk);
}

function onlineFail(text: string, my: number): void {
  if (my !== ttsToken) return;
  ttsToken++;
  ttsQueue = [];
  try {
    const a = ttsEl();
    a.pause();
    a.removeAttribute("src");
  } catch {
    /* ignorar */
  }
  speakDevice(text); // fallback a la voz del dispositivo
}

function speakOnline(text: string): void {
  const a = ttsEl();
  try {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  } catch {
    /* ignorar */
  }
  const my = ++ttsToken;
  ttsQueue = chunkText(text);
  let started = false;
  a.onplaying = () => {
    started = true;
    if (ttsTimer) clearTimeout(ttsTimer);
  };
  a.onended = () => {
    if (my === ttsToken && ttsQueue.length) playChunk();
  };
  a.onerror = () => onlineFail(text, my);
  function playChunk(): void {
    if (my !== ttsToken || !ttsQueue.length) return;
    const chunk = ttsQueue.shift()!;
    a.src = ttsUrl(chunk);
    const p = a.play();
    if (p && p.catch) p.catch(() => onlineFail(text, my));
    if (ttsTimer) clearTimeout(ttsTimer);
    ttsTimer = setTimeout(() => {
      if (my === ttsToken && !started && (a.paused || a.readyState < 2)) onlineFail(text, my);
    }, 1700);
  }
  playChunk();
}

export function speak(text: string, slow?: boolean): void {
  if (!soundOnStore.get() || !text) return;
  const engine = voiceCfgStore.get().engine;
  if (engine === "online") return speakOnline(text);
  return speakDevice(text, slow); // "piper" pendiente → dispositivo
}

let _spkLastTxt = "";
let _spkCount = 0;

/** Cada 2.º toque consecutivo de la misma palabra = cámara lenta. */
export function speakTap(text: string): void {
  if (!text) return;
  if (text === _spkLastTxt) _spkCount++;
  else {
    _spkLastTxt = text;
    _spkCount = 1;
  }
  speak(text, _spkCount % 2 === 0);
}

export function stopAudio(): void {
  ttsToken++;
  ttsQueue = [];
  if (ttsTimer) clearTimeout(ttsTimer);
  try {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  } catch {
    /* ignorar */
  }
  try {
    const a = ttsEl();
    a.pause();
    a.removeAttribute("src");
  } catch {
    /* ignorar */
  }
}

/**
 * Drill de repetición: n series completas con 1 s de pausa entre locuciones.
 * Verbos (list=[presente,pasado]) → presente,pasado,… ; vocab (1 palabra) → palabra ×n.
 */
export function repeatSpeak(list: string[], n: number): void {
  if (!soundOnStore.get()) return;
  list = (list || []).filter(Boolean);
  if (!list.length) return;
  stopAudio();
  if (!("speechSynthesis" in window)) {
    speak(list[0]);
    return;
  }
  const seq: string[] = [];
  for (let k = 0; k < n; k++) seq.push(...list);
  const my = ++ttsToken;
  try {
    if (!chosenVoice) pickVoice();
  } catch {
    /* ignorar */
  }
  let i = 0;
  function next(): void {
    if (my !== ttsToken || i >= seq.length) return;
    let u: SpeechSynthesisUtterance;
    try {
      u = new SpeechSynthesisUtterance(seq[i]);
    } catch {
      return;
    }
    if (chosenVoice) {
      u.voice = chosenVoice;
      u.lang = chosenVoice.lang;
    } else u.lang = "en-US";
    u.rate = 0.92;
    u.pitch = 1.0;
    u.onend = () => {
      if (my !== ttsToken) return;
      i++;
      if (i < seq.length) ttsTimer = setTimeout(next, 1000);
    };
    try {
      speechSynthesis.speak(u);
    } catch {
      /* ignorar */
    }
  }
  next();
}
