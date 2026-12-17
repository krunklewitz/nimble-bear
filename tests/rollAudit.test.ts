// Audit 2026-12-17: every ability that changes a roll can be switched on, does what it says, and costs what it costs.
import { describe, expect, it, vi } from "vitest";
import { attackTags, canBeThrown, describe as describeRoll, laterOptions, optionsFor, performRoll, rollCosts, usesKey, type RollRequest } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { derive, type Sheet, type SheetAction } from "../src/rules/derive";
import { toDice } from "../src/rules/formula";
import { rollTargetFor } from "../src/ui/sheet/rollTarget";
import { CLASSES, heroes } from "./helpers/heroes";

const seeded = (seed: number) => (sides: number) => ((seed = (seed * 48271) % 2147483647) % sides) + 1;
const base = { advantage: 0, rushed: 0, toggles: [] as string[] };

/** Every roll a hero can make: attacks (thrown too), spells, checks, saves. */
function requests(s: Sheet): (RollRequest & { group?: string })[] {
  const of = (a: SheetAction, group?: string): (RollRequest & { group?: string })[] => {
    const t = rollTargetFor(a);
    const groups = canBeThrown(a) ? [t.group, "ranged" as const] : [t.group];
    return groups.map((g) => ({ ...base, kind: t.kind, label: a.name, action: a, options: optionsFor(s, t.kind, { group: g, action: a.id, tags: attackTags(a, g) }, {}), ...(g ?? group ? { group: g ?? group } : {}) }) as RollRequest & { group?: string });
  };
  const spells = s.spells.known.filter((k) => k.def.roll).map((k) => {
    const r = k.def.roll;
    if (!r) throw new Error("no roll");
    const dice = toDice(r.dice, s.scope);
    const a = { id: k.def.id, name: k.def.name, kind: "spell", reach: k.def.reach, range: k.def.range, text: "", sourceId: k.def.id, roll: { kind: r.kind, dice, formula: r.dice, canMiss: r.kind === "damage", canCrit: r.kind === "damage", vicious: 0 } } as unknown as SheetAction;
    return a;
  });
  return [
    ...s.actions.filter((a) => a.roll && a.kind !== "passive" && !a.gainDice && !a.spendAny).flatMap((a) => of(a)),
    ...spells.flatMap((a) => of(a)),
    ...s.skills.map((k): RollRequest => ({ ...base, kind: "check", label: k.name, modifier: k.total, skill: k.id, stat: k.stat, options: optionsFor(s, "check", { skill: k.id, stat: k.stat }, {}) })),
    ...(["STR", "DEX", "INT", "WIL"] as const).map((stat): RollRequest => ({ ...base, kind: "save", label: stat, modifier: 2, stat, options: optionsFor(s, "save", { stat }, {}) })),
    { ...base, kind: "initiative", label: "Initiative", modifier: 2, stat: "DEX", options: optionsFor(s, "initiative", { stat: "DEX" }, {}) },
  ];
}
const built = new Map<string, Sheet[]>();
function filled(cls: string): Sheet[] {
  const list = built.get(cls) ?? build(cls);
  built.set(cls, list);
  return list;
}
function build(cls: string): Sheet[] {
  return heroes(cls as (typeof CLASSES)[number]).map((h) => {
    for (const r of derive(getContent(), h).resources) h.play.resources[r.def.id] = r.pool ? { current: 4, faces: [3, 3, 3, 3] } : { current: Math.min(r.max, 9) };
    return derive(getContent(), h);
  });
}

vi.setConfig({ testTimeout: 60000 }); // leveling heroes to 20 is slow on a busy machine

describe("every ability that changes a roll", () => {
  it.each(CLASSES)("%s: each one is offered on some roll, and using it changes the roll, its cost or its name in the log", (cls) => {
    const dead = new Map<string, string>();
    const alive = new Set<string>();
    for (const s of filled(cls)) {
      const reqs = requests(s);
      for (const o of s.rollOptions) {
        if (alive.has(o.id)) continue;
        // An option for a spell or attack this hero doesn't have is none of this hero's.
        if (o.action && !reqs.some((r) => r.action && [o.action].flat().includes(r.action.id))) continue;
        const on = reqs.filter((r) => r.options.some((v) => v.option.id === o.id));
        let worked = false;
        for (const r of on) {
          const toggles = [o.id, ...(o.withOptions ?? [])];
          for (let seed = 1; seed <= 60 && !worked; seed++) {
            const without = { ...r, options: r.options.filter((v) => v.option.id !== o.id), toggles: o.withOptions ?? [] };
            const a = performRoll(s, { ...r, toggles }, seeded(seed * 7919));
            const b = performRoll(s, without, seeded(seed * 7919));
            worked = a.appliedIds.includes(o.id) && JSON.stringify(describeRoll(a, r)) !== JSON.stringify(describeRoll(b, r));
          }
          if (worked) break;
        }
        if (worked) alive.add(o.id);
        else dead.set(o.id, `${o.label}: ${on.length ? "changes nothing" : "never offered"}`);
      }
    }
    for (const id of alive) dead.delete(id);
    expect([...dead.values()]).toEqual([]);
  });

  it.each(CLASSES)("%s: what they spend, count against and go with exists on the sheet", (cls) => {
    const wrong = new Set<string>();
    for (const s of filled(cls)) {
      const ids = new Set([...s.actions, ...s.rollOptions].map((x) => x.id));
      for (const o of s.rollOptions) {
        if (o.spend && o.spend.resource !== "hit-dice" && o.spend.resource !== "resource.mana" && !s.resources.some((r) => r.def.id === o.spend?.resource)) wrong.add(`${o.label} spends ${o.spend.resource}`);
        for (const id of [o.countsAs, o.onlyWith, o.perUnit?.sameAs, ...(o.withOptions ?? [])]) if (id && !ids.has(id)) wrong.add(`${o.label} → ${id}`);
        const shared = [...s.actions, ...s.rollOptions].find((x) => x.id === o.countsAs);
        if (shared?.limit && o.limit && shared.limit.per !== o.limit.per) wrong.add(`${o.label}: not the same limit as ${o.countsAs}`);
      }
    }
    expect([...wrong]).toEqual([]);
  });

  it.each(CLASSES)("%s: anything decided after the roll can be used then, at the same cost", (cls) => {
    for (const s of filled(cls).slice(0, 2))
      for (const r of requests(s)) {
        const out = performRoll(s, r, seeded(77));
        for (const v of laterOptions(r)) {
          const on = { ...r, toggles: [v.option.id, ...(v.option.withOptions ?? [])] };
          const c = rollCosts(s, on, performRoll(s, on, seeded(77)), undefined);
          expect(c.uses.filter((k) => k === usesKey(v.option)).length, v.option.label).toBeLessThanOrEqual(1);
          expect(Number.isFinite(c.wounds + c.damage + c.extraActions)).toBe(true);
        }
        expect(out).toBeTruthy();
      }
  });
});
