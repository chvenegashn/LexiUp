// Extrae los datasets del index.html vanilla evaluando su <script> con stubs de DOM.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

const SRC = "/Users/CesarVenegas/DesarrolloLexiUp/lexiup-pwa/www/index.html";
const OUT = process.argv[2] || "/Users/CesarVenegas/DesarrolloLexiUp/lexiup-react/src/data";

const html = fs.readFileSync(SRC, "utf8");
const js = html.split("<script>")[1].split("</script>")[0];

// ---- stubs de DOM ----
const elStub = () => new Proxy(function () {}, {
  get(t, p) {
    if (p === "classList") return { add() {}, remove() {}, toggle() {}, contains: () => false };
    if (p === "style") return new Proxy({}, { get: () => "", set: () => true });
    if (p === "getContext") return () => new Proxy({}, { get: (t2, p2) => (p2 === "createLinearGradient" ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
    if (p === "toDataURL") return () => "data:,";
    if (p === "textContent" || p === "innerHTML" || p === "value" || p === "href") return "";
    if (p === "addEventListener" || p === "setAttribute" || p === "appendChild" || p === "focus" || p === "remove") return () => {};
    if (p === "querySelector" || p === "getElementById") return () => elStub();
    if (p === "querySelectorAll") return () => [];
    if (p === Symbol.toPrimitive) return () => "";
    return elStub();
  },
  set: () => true,
  apply: () => elStub(),
});

const documentStub = new Proxy({}, {
  get(t, p) {
    if (p === "getElementById" || p === "createElement" || p === "querySelector") return () => elStub();
    if (p === "querySelectorAll") return () => [];
    if (p === "documentElement" || p === "head" || p === "body") return elStub();
    if (p === "addEventListener") return () => {};
    return () => elStub();
  },
  set: () => true,
});

const ctx = {
  console,
  document: documentStub,
  navigator: { userAgent: "node", language: "es" },
  location: { href: "http://localhost/", protocol: "http:" },
  matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
  fetch: () => new Promise(() => {}),
  URL: { createObjectURL: () => "blob:" },
  Blob: class { constructor() {} },
  setTimeout, clearTimeout, setInterval, clearInterval,
  speechSynthesis: { getVoices: () => [], addEventListener() {}, cancel() {} },
  Audio: class { constructor() {} play() { return Promise.resolve(); } },
  requestAnimationFrame: () => 0,
  alert() {}, confirm: () => false,
  addEventListener() {}, removeEventListener() {},
};
ctx.window = new Proxy(ctx, {
  get(t, p) { return p in t ? t[p] : undefined; },
  set(t, p, v) { t[p] = v; return true; },
});
ctx.globalThis = ctx.window;

vm.createContext(ctx);

const NAMES = [
  "BASES", "IRREGULAR", "EXC", "DOUBLE", "TRANS", "CORE_EXTRA", "TECH", "CORE_EXTRA2",
  "IRREGULAR_VERBS", "VOCAB", "VOCAB_LEVELS", "LEVEL_META", "WORD2ENTRY",
  "TOPIC_META", "TOPIC_HEADS", "TOPICS", "WP_CATS", "WORK_PHRASES",
  "GRAM_CARDS", "CHAT_SCNS", "WORD_EMOJI", "CONCRETE_VERBS", "HELP", "OB_SLIDES",
  "GEN_DESC", "WP_GEN_DESC", "VERBS_CORE", "VERBS_TECH", "VERBS", "SECTIONS_META",
];
const epilogue = `\n;__CAPTURE__({${NAMES.map((n) => `${n}: (typeof ${n}!=="undefined"?${n}:null)`).join(",")}});`;

let captured = null;
ctx.__CAPTURE__ = (o) => { captured = o; };
try {
  vm.runInContext(js + epilogue, ctx, { filename: "lexiup2.js" });
} catch (e) {
  console.error("Segunda pasada falló:", e.message);
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });
const report = {};
for (const [k, v] of Object.entries(captured)) {
  if (v === null) { report[k] = "MISSING"; continue; }
  const plain = typeof v?.has === "function" && typeof v?.add === "function" ? [...v] : v;
  const json = JSON.stringify(plain, null, 0);
  fs.writeFileSync(path.join(OUT, k.toLowerCase() + ".json"), json);
  report[k] = Array.isArray(plain) ? `array[${plain.length}]` : typeof plain === "object" ? `object{${Object.keys(plain).length}}` : typeof plain;
}
console.log(JSON.stringify(report, null, 2));
