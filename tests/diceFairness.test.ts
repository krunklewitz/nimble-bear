// The dice are fair (user request 2026-12-11). Every roll's numbers come from cryptoRng (Web Crypto) before any dice
// are drawn, so these tests check cryptoRng and the rolling code with chi-square tests. Each test fails only if a
// result would happen by chance less than about once in a million runs, so a fair die doesn't make them flaky.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cryptoRng } from "../src/platform/random";
import { rollD20, rollPlain } from "../src/rules/dice";
import { toDice } from "../src/rules/formula";

/** Chi-square statistic for observed counts against expected counts. */
const chiSquare = (observed: number[], expected: number[]) => observed.reduce((s, o, i) => s + (o - (expected[i] ?? 0)) ** 2 / (expected[i] ?? 1), 0);
/** The chi-square value exceeded by chance about once in a million (Wilson-Hilferty, z = 4.75). */
const limit = (df: number) => df * (1 - 2 / (9 * df) + 4.75 * Math.sqrt(2 / (9 * df))) ** 3;

describe("dice are fair", () => {
  afterEach(() => vi.restoreAllMocks());

  for (const sides of [2, 3, 4, 6, 8, 10, 12, 20, 100]) {
    it(`d${sides}: every face comes up equally often`, () => {
      const n = sides * 2000;
      const counts = new Array<number>(sides).fill(0);
      for (let i = 0; i < n; i++) {
        const v = cryptoRng(sides);
        expect(Number.isInteger(v) && v >= 1 && v <= sides).toBe(true);
        counts[v - 1] = (counts[v - 1] ?? 0) + 1;
      }
      expect(chiSquare(counts, new Array<number>(sides).fill(n / sides))).toBeLessThan(limit(sides - 1));
    });
  }

  it("one roll doesn't affect the next (pairs of d6 are spread evenly)", () => {
    const n = 72_000;
    const counts = new Array<number>(36).fill(0);
    let prev = cryptoRng(6);
    for (let i = 0; i < n; i++) {
      const v = cryptoRng(6);
      counts[(prev - 1) * 6 + (v - 1)] = (counts[(prev - 1) * 6 + (v - 1)] ?? 0) + 1;
      prev = v;
    }
    expect(chiSquare(counts, new Array<number>(36).fill(n / 36))).toBeLessThan(limit(35));
  });

  it("advantage keeps the higher d20 as often as the maths says ((2k-1)/400 for k)", () => {
    const n = 80_000;
    const counts = new Array<number>(20).fill(0);
    for (let i = 0; i < n; i++) {
      const r = rollD20({ modifier: 0, advantage: 1 }, cryptoRng);
      counts[r.natural - 1] = (counts[r.natural - 1] ?? 0) + 1;
    }
    expect(chiSquare(counts, counts.map((_, i) => (n * (2 * (i + 1) - 1)) / 400))).toBeLessThan(limit(19));
  });

  it("disadvantage keeps the lower d20 as often as the maths says ((41-2k)/400 for k)", () => {
    const n = 80_000;
    const counts = new Array<number>(20).fill(0);
    for (let i = 0; i < n; i++) {
      const r = rollD20({ modifier: 0, advantage: -1 }, cryptoRng);
      counts[r.natural - 1] = (counts[r.natural - 1] ?? 0) + 1;
    }
    expect(chiSquare(counts, counts.map((_, i) => (n * (41 - 2 * (i + 1))) / 400))).toBeLessThan(limit(19));
  });

  it("2d6 totals follow the usual triangle (7 most often, 2 and 12 least)", () => {
    const n = 72_000;
    const spec = toDice("2d6", {});
    const counts = new Array<number>(11).fill(0);
    for (let i = 0; i < n; i++) {
      const t = rollPlain(spec, cryptoRng).total;
      counts[t - 2] = (counts[t - 2] ?? 0) + 1;
    }
    expect(chiSquare(counts, counts.map((_, i) => (n * (6 - Math.abs(i + 2 - 7))) / 36))).toBeLessThan(limit(10));
  });

  it("random numbers that would favour low faces are thrown away (no modulo bias)", () => {
    // 2^32 isn't a multiple of 6, so the top 4 values would make 1-4 slightly likelier. They must be rerolled.
    const values = [0xffffffff, 0xfffffffc, 5];
    vi.spyOn(crypto, "getRandomValues").mockImplementation(<T extends ArrayBufferView | null>(buf: T): T => {
      if (buf instanceof Uint32Array) buf[0] = values.shift() ?? 0;
      return buf;
    });
    expect(cryptoRng(6)).toBe(6);
    expect(values).toHaveLength(0);
  });
});
