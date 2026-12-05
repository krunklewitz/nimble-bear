// Every dice button on every monster in the GM's private files (git-ignored; skipped where they
// don't exist) rolls correctly: each result is recomputed here from its dice, independently of
// the dice engine, with normal rolls, forced crits and forced 1s, at advantage, none and
// disadvantage. Rules: Core Rules 3.2 PDF 5 (advantage) and PDF 8 (Primary Die, miss, crit,
// Vicious); GMG 3.0 PDF 4 (minions) and PDF 14 (d44/d66/d88). Contains no monster data.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { RolledDie, Rng } from "../src/rules/dice";
import { describeMinionRoll, describeMonsterRoll, findDice, rollMinions, rollMonster, type DiceMention, type MonsterRollInput, type MonsterRollOne } from "../src/rules/monsterRolls";

const dir = join(process.cwd(), "private", "monsters");
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".nimble-monsters.json")) : [];

interface Monster {
  name: string;
  minion: boolean;
  abilities: { name: string; text: string }[];
}

/** Random dice, optionally with the first roll forced (max for a crit, 1 for a miss). */
function rngFrom(seed: number, first?: "max" | "one"): Rng {
  let s = seed + 1;
  let n = 0;
  return (sides) => {
    n++;
    if (n === 1 && first) return first === "max" ? sides : 1;
    s = (s * 48271) % 2147483647;
    return (s % sides) + 1;
  };
}

/** Checks one roll against the rules; returns what's wrong, or "". */
function check(input: MonsterRollInput, r: MonsterRollOne): string {
  const g = input.spec.groups[0];
  if (!g) return "no dice";
  const base = r.dice.filter((d) => d.role === "base" || d.role === "extra");
  const kept = base.filter((d) => d.kept);
  const sum = (ds: RolledDie[]) => ds.reduce((t, d) => t + d.value, 0);
  if (r.dice.some((d) => d.value < 1 || d.value > d.sides || !Number.isInteger(d.value))) return "die out of range";
  if (g.tens) {
    if (kept.length !== 2 || r.miss || r.crit) return "d44/d66/d88 should be two kept dice, no miss or crit";
    const want = (kept[0]?.value ?? 0) * 10 + (kept[1]?.value ?? 0);
    return r.total === want ? "" : `tens total ${r.total}, expected ${want}`;
  }
  if (!input.attack) {
    if (r.miss || r.crit || base.length !== g.count || kept.length !== g.count) return "plain roll had a miss/crit or wrong dice";
    const want = sum(kept) + input.spec.flat;
    return r.total === want ? "" : `plain total ${r.total}, expected ${want}`;
  }
  // Attack: |advantage| extra dice of the first group, the lowest (advantage) or highest (disadvantage) dropped.
  const extras = Math.abs(input.advantage);
  if (base.length !== g.count + extras || kept.length !== g.count) return `attack kept ${kept.length} of ${base.length} dice`;
  const dropped = base.filter((d) => !d.kept);
  if (extras && input.advantage > 0 && dropped.some((d) => kept.some((k) => k.value < d.value))) return "advantage dropped a higher die";
  if (extras && input.advantage < 0 && dropped.some((d) => kept.some((k) => k.value > d.value))) return "disadvantage dropped a lower die";
  const primary = kept[0];
  if (!primary?.primary) return "Primary Die isn't the leftmost kept die";
  const shouldMiss = input.canMiss && primary.value === 1;
  if (r.miss !== shouldMiss) return `miss ${r.miss}, expected ${shouldMiss} (Primary ${primary.value})`;
  if (shouldMiss) return r.total === 0 ? "" : "a miss did damage";
  const shouldCrit = input.canCrit && primary.value === primary.sides;
  if (r.crit !== shouldCrit) return `crit ${r.crit}, expected ${shouldCrit} (Primary ${primary.value}/${primary.sides})`;
  const boom = r.dice.filter((d) => d.role === "explosion");
  const vic = r.dice.filter((d) => d.role === "vicious");
  if (!shouldCrit && (boom.length || vic.length)) return "extra dice without a crit";
  if (shouldCrit) {
    // Roll the Primary Die again and add it, again every time it rolls max.
    if (boom.length < 1 || boom.length !== r.explosions) return "crit without its explosion dice";
    if (boom.slice(0, -1).some((d) => d.value !== primary.sides) || boom[boom.length - 1]?.value === primary.sides) return "explosions stopped or continued wrongly";
    if (boom.some((d) => d.sides !== primary.sides)) return "explosion die of the wrong size";
    if (vic.length !== (input.vicious ? boom.length : 0)) return "wrong number of Vicious dice";
  }
  const want = Math.max(0, sum(r.dice.filter((d) => d.kept)) + input.spec.flat);
  return r.total === want ? "" : `attack total ${r.total}, expected ${want}`;
}

describe.skipIf(files.length === 0)("monster dice buttons roll correctly", () => {
  for (const f of files) {
    it(f, () => {
      const monsters = (JSON.parse(readFileSync(join(dir, f), "utf8")) as { monsters: Monster[] }).monsters;
      const problems: string[] = [];
      let rolls = 0;
      for (const m of monsters) {
        for (const a of m.abilities) {
          for (const d of findDice(a.text, a.name) as DiceMention[]) {
            const where = `${m.name} · ${a.name} · ${d.text}`;
            const g = d.spec.groups[0];
            if (m.minion && !g?.tens && d.attack) {
              // Minions: one die each, 1s miss, no crit, flat bonus once per hit.
              for (let seed = 0; seed < 12; seed++) {
                const r = rollMinions(d.spec, 1 + (seed % 4), rngFrom(seed));
                const hits = r.dice.filter((x) => x.value !== 1);
                const want = hits.reduce((t, x) => t + x.value, 0) + hits.length * d.spec.flat;
                if (r.total !== want || r.hits !== hits.length || r.dice.length !== 1 + (seed % 4)) problems.push(`${where}: minion total ${r.total} (${r.hits} hits), expected ${want} (${hits.length} hits)`);
                if (describeMinionRoll(d.spec, r).total !== r.total) problems.push(`${where}: minion summary total differs`);
                rolls++;
              }
              continue;
            }
            for (const advantage of [-1, 0, 1, 2]) {
              const input: MonsterRollInput = { spec: d.spec, times: d.repeat, attack: d.attack && !g?.tens, canMiss: d.canMiss, canCrit: d.canCrit, vicious: d.vicious, advantage: d.attack || g?.tens ? advantage : 0 };
              for (const first of [undefined, "max", "one"] as const) {
                for (let seed = 0; seed < (first ? 2 : 8); seed++) {
                  const out = rollMonster(input, rngFrom(seed * 7 + advantage, first));
                  rolls++;
                  if (out.length !== Math.max(1, d.repeat)) problems.push(`${where}: rolled ${out.length}×, expected ${d.repeat}×`);
                  for (const r of out) {
                    const p = check(input, r);
                    if (p) problems.push(`${where} (adv ${advantage}): ${p}`);
                  }
                  const shown = describeMonsterRoll(input, out);
                  if (shown.total !== out.reduce((t, r) => t + r.total, 0)) problems.push(`${where}: summary total differs`);
                  if (!/→ \d+/.test(shown.summary)) problems.push(`${where}: summary "${shown.summary}"`);
                }
              }
            }
          }
        }
      }
      // A whole book rolls thousands of buttons; a hand-converted file (rotf) only a few.
      expect(rolls).toBeGreaterThan(/^(gmg|mm)\./.test(f) ? 1000 : 0);
      expect([...new Set(problems)].slice(0, 40)).toEqual([]);
    });
  }
});
