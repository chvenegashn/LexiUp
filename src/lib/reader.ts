/** Parsers del lector (TXT/MD/PDF/EPUB) y tokenizado — portado del vanilla. */

declare global {
  interface Window {
    pdfjsLib?: {
      GlobalWorkerOptions: { workerSrc: string };
      getDocument(o: { data: ArrayBuffer }): { promise: Promise<PdfDoc> };
    };
    JSZip?: {
      loadAsync(data: ArrayBuffer): Promise<ZipFile>;
    };
  }
}

interface PdfDoc {
  numPages: number;
  getPage(p: number): Promise<{ getTextContent(): Promise<{ items: { str: string }[] }> }>;
}

interface ZipEntry {
  async(type: "string"): Promise<string>;
}

interface ZipFile {
  files: Record<string, unknown>;
  file(path: string): ZipEntry | null;
}

function loadScript(src: string): Promise<void> {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => res();
    s.onerror = () => rej(new Error("load " + src));
    document.head.appendChild(s);
  });
}

export function htmlToText(h: string): string {
  const d = document.createElement("div");
  d.innerHTML = ("" + h)
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/(p|div|h[1-6]|li|br|tr)>/gi, "\n");
  return (d.textContent || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function parsePDF(file: File): Promise<string> {
  if (!window.pdfjsLib) {
    await loadScript("https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js");
    window.pdfjsLib!.GlobalWorkerOptions.workerSrc =
      "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
  }
  const pdf = await window.pdfjsLib!.getDocument({ data: await file.arrayBuffer() }).promise;
  let out = "";
  for (let p = 1; p <= pdf.numPages; p++) {
    const pg = await pdf.getPage(p);
    const tc = await pg.getTextContent();
    out += tc.items.map((i) => i.str).join(" ") + "\n\n";
  }
  return out;
}

export async function parseEPUB(file: File): Promise<string> {
  if (!window.JSZip) {
    await loadScript("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js");
  }
  const zip = await window.JSZip!.loadAsync(await file.arrayBuffer());
  let opfPath: string | null = null;
  let order: string[] = [];
  let baseDir = "";
  const cont = zip.file("META-INF/container.xml");
  if (cont) {
    const x = await cont.async("string");
    const m = x.match(/full-path="([^"]+)"/);
    if (m) opfPath = m[1];
  }
  if (opfPath && zip.file(opfPath)) {
    baseDir = opfPath.split("/").slice(0, -1).join("/");
    if (baseDir) baseDir += "/";
    const opf = await zip.file(opfPath)!.async("string");
    const man: Record<string, string> = {};
    let mm: RegExpExecArray | null;
    const r1 = /<item\b[^>]*?id="([^"]+)"[^>]*?href="([^"]+)"[^>]*>/gi;
    while ((mm = r1.exec(opf))) man[mm[1]] = mm[2];
    const r2 = /<item\b[^>]*?href="([^"]+)"[^>]*?id="([^"]+)"[^>]*>/gi;
    while ((mm = r2.exec(opf))) man[mm[2]] = mm[1];
    const sr = /<itemref\b[^>]*?idref="([^"]+)"/gi;
    let sm: RegExpExecArray | null;
    while ((sm = sr.exec(opf))) {
      const href = man[sm[1]];
      if (href) order.push(baseDir + href.replace(/^\.\//, ""));
    }
  }
  if (!order.length) order = Object.keys(zip.files).filter((f) => /\.x?html?$/i.test(f)).sort();
  let out = "";
  for (const path of order) {
    const f = zip.file(path) || zip.file(decodeURIComponent(path));
    if (!f) continue;
    out += htmlToText(await f.async("string")) + "\n\n";
  }
  return out;
}

export interface RdWord {
  text: string;
  start: number; // índice de carácter en el texto completo
}

export function tokenize(text: string): RdWord[] {
  const words: RdWord[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) words.push({ text: m[0], start: m.index });
  return words;
}

/** Trozos de ~200 caracteres cortados en fin de oración/espacio, con offset de inicio. */
export function chunks(text: string): { text: string; start: number }[] {
  const out: { text: string; start: number }[] = [];
  let pos = 0;
  while (pos < text.length) {
    let end = Math.min(pos + 220, text.length);
    if (end < text.length) {
      const slice = text.slice(pos, end);
      const cutAt = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("\n"), slice.lastIndexOf("? "), slice.lastIndexOf("! "));
      if (cutAt > 80) end = pos + cutAt + 1;
      else {
        const sp = slice.lastIndexOf(" ");
        if (sp > 80) end = pos + sp;
      }
    }
    const t = text.slice(pos, end);
    if (t.trim()) out.push({ text: t, start: pos });
    pos = end;
  }
  return out;
}
