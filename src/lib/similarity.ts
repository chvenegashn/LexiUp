/** Similitud para el chequeo de pronunciación — portado 1:1 del vanilla. */

export function normWord(s: string): string {
  return ("" + s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function lev(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => {
    const r = new Array<number>(n + 1).fill(0);
    r[0] = i;
    return r;
  });
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  return d[m][n];
}

export function simRatio(a: string, b: string): number {
  a = normWord(a);
  b = normWord(b);
  if (!a || !b) return 0;
  const L = Math.max(a.length, b.length);
  return L ? 1 - lev(a, b) / L : 0;
}
