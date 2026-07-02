/**
 * Cliente del proxy de IA (.NET 8) — nunca llama a api.anthropic.com directo (§5 del plan).
 * URL base por `VITE_PROXY_URL`; sin ella las funciones IA quedan deshabilitadas
 * y la UI muestra su estado degradado.
 */

const BASE: string = (import.meta.env.VITE_PROXY_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
const JWT_KEY = "lexiup:jwt";

export function aiAvailable(): boolean {
  return BASE.length > 0;
}

let token: string | null = null;

async function deviceToken(): Promise<string> {
  if (token) return token;
  const cached = sessionStorage.getItem(JWT_KEY);
  if (cached) {
    token = cached;
    return cached;
  }
  const res = await fetch(BASE + "/v1/auth/device", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ platform: "web", attestationToken: "" }),
  });
  if (!res.ok) throw new Error("auth " + res.status);
  const d = (await res.json()) as { token: string };
  token = d.token;
  sessionStorage.setItem(JWT_KEY, d.token);
  return d.token;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const jwt = await deviceToken();
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + jwt },
    body: JSON.stringify(body),
  });
  if (res.status === 401) {
    // JWT vencido: renovar una vez
    token = null;
    sessionStorage.removeItem(JWT_KEY);
    return post<T>(path, body);
  }
  if (!res.ok) throw new Error(path + " " + res.status);
  return (await res.json()) as T;
}

export async function aiExample(verb: string, kind?: string): Promise<string> {
  const d = await post<{ text: string }>("/v1/ai/example", { verb, kind: kind ?? null });
  return d.text;
}

export async function aiVocab(level: string, count: number): Promise<string> {
  const d = await post<{ text: string }>("/v1/ai/vocab", { level, count });
  return d.text;
}

export async function aiPhrase(category: string): Promise<string> {
  const d = await post<{ text: string }>("/v1/ai/phrase", { category });
  return d.text;
}

export async function aiTranslate(text: string): Promise<string> {
  const d = await post<{ text: string }>("/v1/ai/translate", { text });
  return d.text;
}

export interface TutorTurn {
  role: "user" | "assistant";
  content: string;
}

/** Tutor "Alex" vía SSE. Llama onDelta con cada fragmento; devuelve el texto completo. */
export async function aiTutor(turns: TutorTurn[], onDelta: (text: string) => void): Promise<string> {
  const jwt = await deviceToken();
  const res = await fetch(BASE + "/v1/ai/tutor", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + jwt },
    body: JSON.stringify({ turns }),
  });
  if (!res.ok || !res.body) throw new Error("tutor " + res.status);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const j = JSON.parse(payload) as { text?: string; delta?: string };
        const t = j.text ?? j.delta ?? "";
        if (t) {
          full += t;
          onDelta(t);
        }
      } catch {
        full += payload;
        onDelta(payload);
      }
    }
  }
  return full;
}
