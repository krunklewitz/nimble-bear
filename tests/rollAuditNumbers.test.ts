// Audit 2026-12-17: the numbers behind the abilities that were missing or wrong: what they add, and what they cost.
import { describe, expect, it, vi } from "vitest";
import { attackTags, changeRoll, costDifference, describe as describeRoll, laterOptions, optionsFor, performRoll, readExtra, rollCosts, toggleOption, type RollRequest } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { STAT_IDS } from "../src/data/schema";
import { createCharacter } from "../src/rules/build";
import { derive, type Sheet, type SheetAction } from "../src/rules/derive";
import { scriptedRng as dice } from "../src/rules/dice";
import { toDice } from "../src/rules/formula";
import { payUse } from "../src/rules/play";
import type { Character } from "../src/rules/persistence/character";
import { rollTargetFor } from "../src/ui/sheet/rollTarget";
import { heroes } from "./helpers/heroes";

const content = getContent();
const must = <T>(x: T | undefined | null): T => {
  if (x === undefined || x === null) throw new Error("missing");
  return x;
};
/** Built once for each class: leveling heroes to 20 is slow. */
const built = new Map<string, Character[]>();
const all = (cls: string): Character[] => {
  const list = built.get(cls) ?? heroes(cls, 4);
  built.set(cls, list);
  return list;
};
/** A hero of this class with these roll options, resources at the numbers given. */
function having(cls: string, options: string[], res: Record<string, number> = {}): { c: Character; s: Sheet } {
  const found = all(cls).find((h) => options.every((o) => derive(content, h).rollOptions.some((x) => x.id === o)));
  if (!found) throw new Error(`no ${cls} with ${options.join()}`);
  const c = structuredClone(found);
  for (const [id, current] of Object.entries(res)) c.play.resources[id] = { current };
  return { c, s: derive(content, c) };
}
const action = (s: Sheet, id: string) => {
  const a = s.actions.find((x) => x.id === id);
  if (!a) throw new Error(`no ${id} in ${s.actions.map((x) => x.id).join()}`);
  return a;
};
const melee = (s: Sheet) => {
  const a = s.actions.find((x) => x.kind === "weapon" && rollTargetFor(x).group === "melee") ?? s.actions.find((x) => x.id.startsWith("attack.") && x.roll && !x.range);
  if (!a) throw new Error("no melee weapon");
  return a;
};
function request(s: Sheet, a: SheetAction, toggles: string[] = [], more: Partial<RollRequest> = {}, uses: Record<string, number> = {}, group = rollTargetFor(a).group): RollRequest {
  const t = rollTargetFor(a);
  return { kind: t.kind, label: a.name, action: a, advantage: 0, rushed: 0, toggles, options: optionsFor(s, t.kind, { group, action: a.id, tags: attackTags(a, group) }, uses), ...more };
}
const simple = (a: SheetAction, formula: string): SheetAction => ({ ...a, roll: { ...must(a.roll), dice: toDice(formula, {}), formula, vicious: false } as SheetAction["roll"] });
const spell = (s: Sheet, id: string, kind = "damage"): SheetAction => {
  const def = must(content.spells.get(id));
  return { id, name: def.name, kind: "spell", text: "", sourceId: id, actions: 2, reach: def.reach, range: def.range, roll: { kind, dice: toDice(must(def.roll).dice, s.scope), formula: must(def.roll).dice, canMiss: kind === "damage", canCrit: kind === "damage", vicious: 0 } } as unknown as SheetAction;
};

vi.setConfig({ testTimeout: 30000 }); // leveling heroes to 20 is slow on a busy machine

describe("Commander: Combat Dice", () => {
  const CD = "resource.commander.combat-dice";
  it("a tactic rolls its die, spends one, and only one is on at a time", () => {
    const { s } = having("class.commander", ["roll.commander.heavy-strike", "roll.commander.lunging-strike"], { [CD]: 3 });
    const a = simple(melee(s), "1d8");
    const r = request(s, a);
    const heavy = must(r.options.find((v) => v.option.id === "roll.commander.heavy-strike"));
    const lunge = must(r.options.find((v) => v.option.id === "roll.commander.lunging-strike"));
    expect(toggleOption(toggleOption([], heavy, r.options), lunge, r.options)).toEqual([lunge.option.id]);
    const on = { ...r, toggles: [heavy.option.id] };
    const hit = performRoll(s, on, (sides) => Math.min(sides, 3));
    expect(rollCosts(s, on, hit).spend).toEqual([{ resource: CD, amount: 1 }]);
    const miss = performRoll(s, on, () => 1);
    expect(describeRoll(miss, on).miss).toBe(true);
    expect(rollCosts(s, on, miss).spend).toEqual([]);
  });
  it("Inerrant Strike after a miss: the attack hits, adds its die and costs one; on a hit it costs nothing", () => {
    const { s } = having("class.commander", ["roll.commander.inerrant-strike"], { [CD]: 3 });
    const r = request(s, simple(melee(s), "1d8"));
    const out = performRoll(s, r, dice([1]));
    const later = changeRoll(s, r, out, { toggles: ["roll.commander.inerrant-strike"] }, (n) => Math.min(n, 4));
    expect(describeRoll(later.out, later.req).miss).toBe(false);
    expect(describeRoll(later.out, later.req).detail.join()).toMatch(/Inerrant Strike damage: \+/);
    expect(costDifference(rollCosts(s, r, out), rollCosts(s, later.req, later.out)).spend).toEqual([{ resource: CD, amount: 1 }]);
    const on = { ...r, toggles: ["roll.commander.inerrant-strike"] };
    expect(rollCosts(s, on, performRoll(s, on, () => 4)).spend).toEqual([]);
  });
});

describe("Zephyr: Momentum, Wounds and Hit Dice", () => {
  const M = "resource.zephyr.momentum";
  it("Momentum adds its damage per point and is spent on a hit only", () => {
    const { s } = having("class.zephyr", ["roll.zephyr.momentum"], { [M]: 10 });
    const r = request(s, simple(action(s, "attack.weapon.unarmed-strike"), "1d8"), ["roll.zephyr.momentum"], { units: { "roll.zephyr.momentum": 6 } });
    const plain = describeRoll(performRoll(s, { ...r, toggles: [] }, () => 4), r).total;
    const out = performRoll(s, r, () => 4);
    // Kinetic Marvel (level 20): +2 damage each.
    expect(describeRoll(out, r).total - plain).toBe(12);
    expect(rollCosts(s, r, out).spend).toEqual([{ resource: M, amount: 6 }]);
    expect(rollCosts(s, r, performRoll(s, r, () => 1)).spend).toEqual([]);
  });
  it("Piercing Blows: 2 Momentum for each advantage", () => {
    const { s } = having("class.zephyr", ["roll.zephyr.piercing-blows"], { [M]: 10 });
    const r = request(s, simple(action(s, "attack.weapon.unarmed-strike"), "1d8"), ["roll.zephyr.piercing-blows"], { units: { "roll.zephyr.piercing-blows": 2 } });
    const out = performRoll(s, r, dice([2, 5, 7]));
    expect(out.kind === "attack" && out.rolled.length).toBe(3);
    expect(rollCosts(s, r, out).spend).toEqual([{ resource: M, amount: 4 }]);
  });
  it("Infuse Strength adds Hit Dice and spends them", () => {
    const { s } = having("class.zephyr", ["roll.zephyr.infuse-strength"]);
    const r = request(s, simple(action(s, "attack.weapon.unarmed-strike"), "1d6"), ["roll.zephyr.infuse-strength"], { units: { "roll.zephyr.infuse-strength": 2 } });
    const out = performRoll(s, r, () => 3);
    expect(out.kind === "attack" && out.result.dice.filter((d) => d.role === "bonus").map((d) => d.sides)).toEqual([8, 8]);
    expect(rollCosts(s, r, out).spend).toEqual([{ resource: "hit-dice", amount: 2 }]);
  });
  it("Bring the Pain: 10 Momentum for 1 Wound", () => {
    const c = structuredClone(must(all("class.zephyr").find((h) => derive(content, h).actions.some((a) => a.id === "action.zephyr.pain.bring-the-pain"))));
    c.play.resources[M] = { current: 2 };
    const s = derive(content, c);
    const before = c.play.wounds;
    payUse(c, s, action(s, "action.zephyr.pain.bring-the-pain"));
    expect(c.play.wounds).toBe(before + 1);
    expect(derive(content, c).resources.find((x) => x.def.id === M)?.current).toBe(12);
  });
  it("Cleaving Gale turns a hit into a crit for a Wound, and a natural crit costs nothing", () => {
    const { s } = having("class.zephyr", ["roll.zephyr.hurricanes.cleaving-gale"]);
    const r = request(s, simple(melee(s), "1d8"), ["roll.zephyr.hurricanes.cleaving-gale"]);
    const hit = performRoll(s, r, (n) => Math.min(n, 3));
    expect(hit.kind === "attack" && hit.result.crit).toBe(true);
    expect(rollCosts(s, r, hit).wounds).toBe(1);
    const faces = [8];
    expect(rollCosts(s, r, performRoll(s, r, () => faces.shift() ?? 2)).wounds).toBe(0);
    expect(rollCosts(s, r, performRoll(s, r, () => 1)).wounds).toBe(0);
  });
  it("Mighty Soul: after a failed save, +STR for each Wound", () => {
    const { s } = having("class.zephyr", ["roll.zephyr.martial-arts.mighty-soul-save"]);
    const id = "roll.zephyr.martial-arts.mighty-soul-save";
    const r: RollRequest = { kind: "save", label: "DEX save", modifier: 1, stat: "DEX", advantage: 0, rushed: 0, toggles: [], options: optionsFor(s, "save", { stat: "DEX" }, {}) };
    const out = performRoll(s, r, dice([6]));
    expect(laterOptions(r).map((v) => v.option.id)).toContain(id);
    const later = changeRoll(s, r, out, { toggles: [id], units: { [id]: 2 } }, dice([]));
    expect(describeRoll(later.out, later.req).total).toBe(7 + 2 * (s.scope.STR ?? 0));
    expect(rollCosts(s, later.req, later.out).wounds).toBe(2);
  });
});

describe("Hexbinder and Mage", () => {
  it("Futuresight Dice can be rolled and kept (nothing filled them before)", () => {
    const c = must(heroes("class.hexbinder", 1, 6)[0]);
    const s = derive(content, c);
    const a = action(s, "action.hexbinder.futuresight");
    const r: RollRequest = { kind: "plain", label: a.name, action: a, advantage: 0, rushed: 0, toggles: [], options: [] };
    const out = performRoll(s, r, () => 3);
    expect(out.kind === "plain" && out.pool?.faces.length).toBeGreaterThan(0);
  });
  it("Doomed maximizes the dice and counts against its own 1/encounter", () => {
    const { s } = having("class.hexbinder", ["roll.hexbinder.doomed"]);
    const r = request(s, simple(action(s, must(s.actions.find((a) => a.name === "Hex")).id), "2d6"), ["roll.hexbinder.doomed"]);
    const out = performRoll(s, r, () => 2);
    expect(out.kind === "attack" && out.rolled.map((d) => d.value)).toEqual([6, 6]);
    expect(rollCosts(s, r, out).uses).toContain("action.hexbinder.afflictions.doomed");
  });
  it("Power Surge hurts the mage by 4; Embercaster is 3d4 for 1 mana and ignores disadvantage", () => {
    const { s } = having("class.mage", ["roll.mage.flame.embercaster"], { "resource.mana": 9 });
    const r = request(s, spell(s, "spell.fire.flame-dart"), ["roll.mage.flame.embercaster"], { advantage: -2 });
    const out = performRoll(s, r, () => 2);
    expect(out.kind === "attack" && out.rolled.map((d) => d.sides)).toEqual([4, 4, 4]);
    expect(rollCosts(s, r, out).spend).toEqual([{ resource: "resource.mana", amount: 1 }]);
    const surge = having("class.mage", ["roll.mage.surges.power-surge"]).s;
    const q = request(surge, spell(surge, "spell.fire.flame-dart"), ["roll.mage.surges.power-surge"]);
    expect(rollCosts(surge, q, performRoll(surge, q, () => 2)).damage).toBe(4);
  });
  it("Shatter: +20 instead of more dice on a crit, and vs Hampered any die can crit", () => {
    const c = must(all("class.mage")[0]);
    const s = derive(content, c);
    const a = simple(spell(s, "spell.ice.shatter"), "3d6");
    const anyDie = must(content.spells.get("spell.ice.shatter")?.options?.[1]).id;
    const r = request(s, a);
    expect(r.options.some((v) => v.option.id === anyDie)).toBe(true);
    const normal = performRoll(s, r, dice([6, 2, 2]));
    expect(describeRoll(normal, r).total).toBe(30);
    expect(describeRoll(performRoll(s, r, dice([2, 6, 2])), r).crit).toBe(false);
    const on = { ...r, toggles: [anyDie] };
    expect(describeRoll(performRoll(s, on, dice([2, 6, 2])), on).total).toBe(30);
  });
});

describe("changing a roll", () => {
  const { s } = having("class.cheat", ["roll.cheat.twist-the-blade"]);
  const a = simple(melee(s), "1d6");
  it("raising the Primary Die to its max crits and rolls only the crit die; lowering it to 1 misses", () => {
    const r = { ...request(s, a), options: [] };
    const out = performRoll(s, r, dice([4]));
    const up = changeRoll(s, r, out, { dice: { 0: 6 } }, dice([2]));
    expect(describeRoll(up.out, up.req)).toMatchObject({ crit: true, total: 8 });
    // Changing it again keeps the crit die's value, and back down takes it away.
    const again = changeRoll(s, up.req, up.out, { extra: readExtra("5") ?? undefined }, dice([]));
    expect(describeRoll(again.out, again.req).total).toBe(13);
    const down = changeRoll(s, again.req, again.out, { dice: { 0: 1 } }, dice([]));
    expect(describeRoll(down.out, down.req)).toMatchObject({ miss: true, total: 0 });
    expect(describeRoll(down.out, down.req).detail.join()).toMatch(/Changed after the roll/);
  });
  it("a reroll drops the + from an earlier change", () => {
    const r = { ...request(s, a), options: [] };
    const up = changeRoll(s, r, performRoll(s, r, dice([2])), { dice: { 0: 4 } }, dice([]));
    const re = changeRoll(s, up.req, up.out, { dice: { 0: "reroll" } }, dice([3]));
    expect(describeRoll(re.out, re.req).total).toBe(3);
  });
  it("reads dice and numbers typed as an extra, and nothing else", () => {
    expect(readExtra("1d12+2")).toEqual({ groups: [{ count: 1, sides: 12, tens: false }], flat: 2 });
    expect(readExtra("+5")).toMatchObject({ flat: 5 });
    expect(readExtra("hello")).toBeNull();
    expect(readExtra("999d6")).toBeNull();
  });
  it("an extra die is added to checks and healing too", () => {
    const r: RollRequest = { kind: "check", label: "Might", modifier: 2, advantage: 0, rushed: 0, toggles: [], options: [], extra: readExtra("1d4") ?? undefined };
    expect(describeRoll(performRoll(s, r, dice([3, 10])), r).total).toBe(15);
  });
});

describe("ancestries and backgrounds", () => {
  const assign = Object.fromEntries(STAT_IDS.map((x, i) => [x, [2, 2, 0, -1][i] ?? 0]));
  const make = (ancestryId: string, backgroundId: string) => derive(content, createCharacter(content, { name: "A", classId: "class.cheat", ancestryId, ancestryChoices: {}, backgroundId, backgroundChoices: {}, statArrayId: "standard", assign, skillPoints: { perception: 4 }, languages: [], kit: "class" }, "a", "2026-11-29T00:00:00Z"));
  it("Draconic Heritage adds LVL+KEY on a hit and spends its use", () => {
    const s = make("ancestry.dragonborn", "background.acrobat");
    const id = "roll.ancestry.dragonborn.draconic-heritage";
    const r = request(s, simple(melee(s), "1d6"), [id]);
    const out = performRoll(s, r, () => 3);
    const without = { ...r, toggles: [] };
    expect(describeRoll(out, r).total - describeRoll(performRoll(s, without, () => 3), without).total).toBe((s.scope.LVL ?? 0) + (s.scope.KEY ?? 0));
    expect(rollCosts(s, r, out).spend).toEqual([{ resource: "resource.ancestry.dragonborn.draconic-heritage", amount: 1 }]);
  });
  it("every reroll background is offered after its rolls, and shares its card's counter", () => {
    for (const [bg, kinds] of [["background.so-dumb-im-smart-sometimes", [["save", "INT"]]], ["background.wily-underdog", [["save", "STR"]]]] as const) {
      const s = make("ancestry.human", bg);
      for (const [kind, stat] of kinds) {
        const r: RollRequest = { kind, label: stat, modifier: 0, stat, advantage: 0, rushed: 0, toggles: [], options: optionsFor(s, kind, { stat }, {}) };
        const v = must(laterOptions(r).find((x) => x.option.change === "reroll"));
        expect(v, bg).toBeTruthy();
        expect(s.actions.some((x) => x.id === v.option.countsAs), bg).toBe(true);
        const on = { ...r, toggles: [v.option.id] };
        expect(rollCosts(s, on, performRoll(s, on, dice([4]))).uses).toEqual([v.option.countsAs]);
      }
    }
    const might = optionsFor(make("ancestry.human", "background.wily-underdog"), "check", { skill: "might", stat: "STR" }, {});
    expect(might.some((v) => v.option.change === "reroll")).toBe(true);
  });
  it("Bumblewise: a WIL total of 1 or less counts as a natural 20", () => {
    const s = make("ancestry.human", "background.bumblewise");
    const r: RollRequest = { kind: "save", label: "WIL", modifier: -1, stat: "WIL", advantage: 0, rushed: 0, toggles: [], options: optionsFor(s, "save", { stat: "WIL" }, {}) };
    expect(describeRoll(performRoll(s, r, dice([2])), r).crit).toBe(true);
    expect(describeRoll(performRoll(s, r, dice([3])), r).crit).toBe(false);
  });
});
