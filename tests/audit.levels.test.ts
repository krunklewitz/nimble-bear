// Oathsworn, Berserker and Hunter from level 1 to 20, checked against the level tables on each class's PDF 3 and the
// printed quick builds (PDF 9), and every roll they can make, through the built-in dice and a dice tray.
import { describe, expect, it, vi } from "vitest";
import { optionsFor, performRoll, attackTags, rollCosts, type RollRequest } from "../src/app/rolls";
import { rollWithThrownDice } from "../src/app/physicalDice";
import { getContent } from "../src/data/content";
import { derive, type Sheet } from "../src/rules/derive";
import { featureWhens, playFeatures } from "../src/rules/playGroups";
import { createCharacter } from "../src/rules/build";
import type { Character } from "../src/rules/persistence/character";
import { rollTargetFor } from "../src/ui/sheet/rollTarget";
import { heroes } from "./helpers/heroes";

const content = getContent();
const NEW = ["class.oathsworn", "class.berserker", "class.hunter"];
const step = (lvl: number, steps: Record<number, number>) => Object.entries(steps).filter(([l]) => Number(l) <= lvl).at(-1)?.[1] ?? 0;
const pool = (s: Sheet, id: string) => s.resources.find((r) => r.def.id === id);
const seeded = (seed: number) => (sides: number) => ((seed = (seed * 48271) % 2147483647) % sides) + 1;

vi.setConfig({ testTimeout: 30000 }); // leveling heroes to 20 is slow on a busy machine

describe("level by level", () => {
  for (const cls of NEW)
    it(cls, () => {
      for (let lvl = 1; lvl <= 20; lvl++)
        for (const h of heroes(cls, 1, lvl)) {
          const s = derive(content, h);
          const at = `${s.subclass?.name ?? "no subclass"} level ${lvl}`;
          const sub = s.subclass?.id ?? "";
          expect(s.level, at).toBe(lvl);
          expect(s.hitDice.max, at).toBe(lvl);
          // +1 key stat at 4, 8, 12, 16 and secondary at 5, 9, 13, 17, then 2 more at 20.
          const bumps = [4, 5, 8, 9, 12, 13, 16, 17].filter((l) => l <= lvl).length + (lvl === 20 ? 2 : 0);
          expect(s.stats.STR + s.stats.DEX + s.stats.INT + s.stats.WIL, at).toBe(3 + bumps);
          const key = Math.max(...(content.classes.get(cls)?.keyStats ?? []).map((k) => s.stats[k]));
          if (cls === "class.oathsworn") {
            const p = pool(s, "resource.oathsworn.judgment-dice");
            expect(p?.pool?.sides, at).toBe(step(lvl, { 1: 6, 3: 8, 5: 10, 8: 12, 10: 20 }));
            expect(p?.max, at).toBe(2 + (lvl >= 14 ? 1 : 0) + (sub.endsWith("vengeance") ? 1 : 0));
            expect(pool(s, "resource.oathsworn.lay-on-hands")?.max, at).toBe(5 * lvl);
            expect(s.mana?.max, at).toBe(lvl >= 2 ? s.stats.WIL + lvl : undefined);
            const tiers = s.spells.known.filter((k) => !k.aboveTier).map((k) => k.def.tier).filter((t): t is number => typeof t === "number");
            if (lvl >= 2) expect(Math.max(...tiers), at).toBe(step(lvl, { 2: 1, 4: 2, 6: 3, 8: 4, 10: 5, 13: 6, 17: 7 }));
            const zealot = optionsFor(s, "attack", { group: "melee", tags: ["weapon", "reach", "str"] }, {}).find((o) => o.option.id === "roll.oathsworn.zealot");
            expect(zealot?.maxUnits, at).toBe(lvl >= 2 ? step(lvl, { 2: 1, 4: 2, 6: 3, 8: 4, 10: 5, 13: 6, 17: 7 }) : undefined);
            expect(s.features.filter((f) => /sacred-decrees\./.test(f.def.id)).length, at).toBe([3, 6, 9, 12, 14, 16].filter((l) => l <= lvl).length);
            expect(playFeatures(s).some((x) => /tier-\d-spells/.test(x.feature.def.id)), at).toBe(false);
          }
          if (cls === "class.berserker") {
            const p = pool(s, "resource.berserker.fury-dice");
            const burning = sub.endsWith("burning-rage");
            const size = step(lvl, { 1: 0, 6: 1, 9: 2, 13: 3, 17: 4 });
            expect(p?.pool?.sides, at).toBe(burning ? 4 : 4 + 2 * size);
            expect(p?.max, at).toBe(key);
            const rage = s.actions.find((a) => a.id === "action.berserker.rage");
            expect(rage?.gainDice?.amount, at).toBe((lvl >= 5 ? 2 : 1) + (burning ? size : 0));
            expect(p?.pool?.min, at).toBe(lvl === 20 || (burning && lvl >= 15) ? 5 : 1);
          }
          if (cls === "class.hunter") {
            expect(s.speed, at).toBe(6 + (lvl >= 4 ? 2 : 0));
            expect(s.actions.some((a) => a.id === "action.hunter.hunters-mark"), at).toBe(true);
          }
        }
    });
});

describe("the printed quick builds", () => {
  const ROWS = [
    { cls: "class.oathsworn", anc: "ancestry.human", stats: { STR: 2, DEX: -1, INT: 0, WIL: 2 }, hp: 17, defense: 7, speed: 6, weapon: "attack.weapon.club-mace", formula: /1d6\+STR/ },
    { cls: "class.berserker", anc: "ancestry.dragonborn", stats: { STR: 2, DEX: 2, INT: -1, WIL: 0 }, hp: 20, defense: 3, speed: 6, weapon: "attack.weapon.battleaxe", formula: /1d10\+STR/ },
    { cls: "class.hunter", anc: "ancestry.elf", stats: { STR: -1, DEX: 2, INT: 0, WIL: 2 }, hp: 13, defense: 5, speed: 7, weapon: "attack.weapon.shortbow", formula: /1d6\+DEX/ },
  ];
  for (const r of ROWS)
    it(r.cls, () => {
      const h = createCharacter(content, { name: "Q", classId: r.cls, ancestryId: r.anc, ancestryChoices: {}, backgroundId: "background.acrobat", backgroundChoices: {}, statArrayId: "standard", assign: r.stats, skillPoints: { perception: 4 }, languages: [], kit: "class" }, "q", "2026-12-15T00:00:00Z");
      const s = derive(content, h);
      expect([s.hp.max, s.defense.value, s.speed]).toEqual([r.hp, r.defense, r.speed]);
      expect(s.actions.find((a) => a.id === r.weapon)?.roll?.formula).toMatch(r.formula);
    });
});

describe("every roll adds up, with both dice rollers", () => {
  for (const cls of NEW)
    it(cls, async () => {
      const wrong = new Set<string>();
      let n = 0;
      for (const lvl of [1, 3, 7, 11, 15, 20])
        for (const h of heroes(cls, lvl === 20 ? 4 : 1, lvl)) {
          for (const r of derive(content, h).resources) h.play.resources[r.def.id] = r.pool ? { current: r.max, faces: Array.from({ length: r.max }, () => 3) } : { current: Math.min(r.max, 9) };
          const s = derive(content, h);
          for (const a of s.actions.filter((x) => x.kind !== "passive" && (x.roll || x.gainDice || x.spendAny))) {
            const t = rollTargetFor(a);
            const options = optionsFor(s, t.kind, { group: t.group, action: a.id, tags: attackTags(a, t.group) }, h.play.uses);
            for (const on of [[], ...options.filter((o) => o.how !== "reminder").map((o) => [o.option.id, ...(o.option.withOptions ?? [])])])
              for (let seed = 1; seed <= 6; seed++) {
                n++;
                const req: RollRequest = { kind: t.kind, label: a.name, action: a, advantage: (seed % 3) - 1, rushed: 0, toggles: on, options, amount: 2, dicePicked: [0] };
                const built = performRoll(s, req, seeded(seed * 7919));
                const rng = seeded(seed * 104729);
                const { result: thrown, error } = await rollWithThrownDice((r) => performRoll(s, req, r), async (g) => g.map((x) => Array.from({ length: x.count }, () => rng(x.sides))), seeded(5));
                if (error) wrong.add(`${a.name}: ${error}`);
                for (const out of [built, thrown]) {
                  const what = `${s.subclass?.name ?? ""} ${lvl} ${a.name} [${on.join()}]`;
                  if (out.kind === "attack") {
                    const r = out.result;
                    if (!Number.isInteger(r.total) || r.total < 0) wrong.add(`${what}: total ${r.total}`);
                    if (r.miss && r.total !== 0) wrong.add(`${what}: a miss deals ${r.total}`);
                    if (out.input.canMiss === false && r.miss) wrong.add(`${what}: missed but can't`);
                    if (!out.input.canCrit && r.crit) wrong.add(`${what}: crit but can't`);
                    for (const c of rollCosts(s, req, out, t.group).spend) if (c.amount !== "all" && c.amount < 1) wrong.add(`${what}: costs ${c.amount}`);
                  } else if (!Number.isInteger(out.kind === "plain" ? out.total : 0)) wrong.add(`${what}: not a number`);
                }
              }
          }
        }
      expect(n).toBeGreaterThan(500);
      expect([...wrong]).toEqual([]);
    });
});

/** Companion and area attacks never pick up dice or bonuses meant for the hero's own weapon attacks. */
it("set-aside dice are not added to Stormstrike or Explosive Judgment", () => {
  for (const h of heroes("class.oathsworn", 10, 20) as Character[]) {
    const s = derive(content, h);
    for (const a of s.actions.filter((x) => /stormstrike|explosive-judgment/.test(x.id)))
      expect(optionsFor(s, "attack", { action: a.id, tags: attackTags(a, undefined) }, {}).map((o) => o.option.id)).not.toContain("roll.oathsworn.judgment-dice");
  }
});

it("a companion's Keen Eyes is on My turn as well as Reactions", () => {
  const s = heroes("class.hunter", 4, 3).map((h) => derive(content, h)).find((x) => x.actions.some((a) => a.name === "Keen Eyes") && x.actions.some((a) => a.name === "Protect Me!"));
  const x = s && playFeatures(s).find((f) => f.feature.def.id === "feature.hunter.beastmaster.beastmaster");
  expect(x && featureWhens(x)).toEqual(["turn", "reaction"]);
});
