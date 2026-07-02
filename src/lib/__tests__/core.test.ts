import { describe, expect, it } from "vitest";
import { IRREGULAR_VERBS, VERBS, VOCAB_LEVELS, WORK_PHRASES } from "../../data";
import { buildIrregDeck, buildVocabDeck, buildVocabDeckInv, buildWorkDeck, irregBucket, irregOptions } from "../decks";
import { lev, normWord, simRatio } from "../similarity";
import { SRS_INT } from "../srs";
import { edSound, pastForm, regPast, syllableSay } from "../verbs";

describe("edSound + pastForm — equivalencia con el vanilla (1495 verbos)", () => {
  it("clasifica el sonido -ed igual que el dataset extraído", () => {
    for (const v of VERBS) {
      expect(edSound(v.b), `edSound(${v.b})`).toBe(v.k);
    }
  });
  it("genera el pasado igual que el dataset extraído", () => {
    for (const v of VERBS) {
      expect(pastForm(v.b), `pastForm(${v.b})`).toBe(v.p);
    }
  });
  it("syllableSay produce sílabas coherentes", () => {
    const want = VERBS.find((v) => v.b === "want");
    if (want) expect(syllableSay(want)).toBe("want-ed".replace("ed", "-ed").replace("--", "-"));
    const work = VERBS.find((v) => v.b === "work");
    if (work) expect(syllableSay(work)).toBe("workt");
  });
});

describe("irregulares", () => {
  it("regPast", () => {
    expect(regPast("love")).toBe("loved");
    expect(regPast("try")).toBe("tried");
    expect(regPast("play")).toBe("played");
    expect(regPast("work")).toBe("worked");
  });
  it("buckets: inv/two/three cubren los 200", () => {
    const counts = { inv: 0, two: 0, three: 0 };
    for (const v of IRREGULAR_VERBS) counts[irregBucket(v)]++;
    expect(counts.inv + counts.two + counts.three).toBe(200);
    expect(counts.inv).toBeGreaterThan(0);
    expect(counts.three).toBeGreaterThan(0);
  });
  it("irregOptions nunca ofrece la forma regular en verbos duales", () => {
    for (const v of IRREGULAR_VERBS.filter((x) => x.reg)) {
      const { wrong } = irregOptions(v);
      const reg = regPast(v.b);
      for (const w of wrong) {
        expect(w.includes(reg), `${v.b}: distractor ${w} contiene regular ${reg}`).toBe(false);
      }
    }
  });
  it("buildIrregDeck: 4 opciones, correcta señalada", () => {
    const deck = buildIrregDeck(IRREGULAR_VERBS.slice(0, 30));
    for (const c of deck) {
      expect(c.opts).toHaveLength(4);
      expect(c.opts[c.correct]).toBe(c.past + " · " + c.pp);
    }
  });
});

describe("mazos de vocabulario y trabajo", () => {
  const pool = VOCAB_LEVELS.foundation.slice(0, 40);
  it("buildVocabDeck: opción correcta es la traducción", () => {
    for (const c of buildVocabDeck(pool)) {
      expect(c.opts[c.correct]).toBe(c.es);
      expect(new Set(c.opts).size).toBe(c.opts.length);
    }
  });
  it("buildVocabDeckInv: opción correcta es la palabra EN", () => {
    for (const c of buildVocabDeckInv(pool)) {
      expect(c.opts[c.correct]).toBe(c.w);
      expect(c.inv).toBe(true);
    }
  });
  it("buildWorkDeck: opción correcta es la frase EN", () => {
    for (const c of buildWorkDeck(WORK_PHRASES.slice(0, 20), WORK_PHRASES)) {
      expect(c.opts[c.correct]).toBe(c.en);
    }
  });
});

describe("SRS", () => {
  it("intervalos Leitner intactos", () => {
    expect(SRS_INT).toEqual([0, 1, 3, 7, 14, 30]);
  });
});

describe("similitud (pronunciación)", () => {
  it("normWord quita acentos y símbolos", () => {
    expect(normWord("Café-Bar!")).toBe("cafebar");
    expect(normWord("  Hello   World ")).toBe("hello world");
  });
  it("lev y simRatio", () => {
    expect(lev("kitten", "sitting")).toBe(3);
    expect(simRatio("deploy", "deploy")).toBe(1);
    expect(simRatio("deploy", "diploy")).toBeCloseTo(1 - 1 / 6);
  });
});
