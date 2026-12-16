// Oathsworn, Berserker and Hunter (added 2026-12-15): set-aside dice, spending on a roll, Thrill of the Hunt charges,
// and the subclass swaps. Expected values come from Oathsworn/Berserker/Hunter 3.0 PDF 3–8. Made-up heroes only.
import { describe, expect, it } from "vitest";
import { attackTags, describe as describeRoll, optionsFor, performRoll, rollCosts, type RollRequest } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { derive, type Sheet } from "../src/rules/derive";
import { scriptedRng } from "../src/rules/dice";
import type { Character } from "../src/rules/persistence/character";
import { applyDamage, checkUse, endCombat, gainResource, payUse, reactionCost, setPoolFaces, spendResource, startCombat, startTurn } from "../src/rules/play";
import { heroes } from "./helpers/heroes";

const content = getContent();
const at = (cls: string, level: number, sub?: string, stats: Partial<Record<"STR" | "DEX" | "INT" | "WIL", number>> = {}): Character => {
  const h = heroes(`class.${cls}`, 1, level).find((x) => !sub || derive(content, x).subclass?.id === `subclass.${cls}.${sub}`);
  if (!h?.build.stats) throw new Error(`no ${cls}`);
  Object.assign(h.build.stats.assign, stats);
  return h;
};
const give = (h: Character, itemId: string) => void h.play.inventory.push({ ...(h.play.inventory[0] as Character["play"]["inventory"][number]), itemId, equipped: false });
const action = (s: Sheet, id: string) => {
  const a = s.actions.find((x) => x.id === id);
  if (!a) throw new Error(`no ${id}`);
  return a;
};
/** Rolls like the roll window does, then pays what the options cost and gives what they earn. */
const roll = (h: Character, id: string, dice: number[], toggles: string[] = [], more: Partial<RollRequest> = {}) => {
  const s = derive(content, h);
  const a = action(s, id);
  const group = a.kind === "weapon" ? (a.range && !a.range.includes("thrown") ? "ranged" : "melee") : undefined;
  const kind = a.roll && ["damage", "aoe"].includes(a.roll.kind) ? "attack" : "plain";
  const options = optionsFor(s, kind, { group, action: id, tags: attackTags(a, group) }, h.play.uses);
  const req: RollRequest = { kind, label: a.name, action: a, advantage: 0, rushed: 0, toggles, options, ...more };
  const out = performRoll(s, req, scriptedRng(dice));
  if (out.kind === "plain" && out.pool) setPoolFaces(h, s, out.pool.resource, out.pool.faces);
  const costs = rollCosts(s, req, out, group);
  for (const c of costs.spend) spendResource(h, s, c.resource, c.amount);
  for (const c of costs.gain) gainResource(h, s, c.resource, c.amount);
  return { out, costs, req, total: out.kind === "attack" ? out.result.total : out.kind === "plain" ? out.total : 0 };
};
const faces = (h: Character, id: string) => derive(content, h).resources.find((r) => r.def.id === id)?.pool?.faces;
const count = (h: Character, id: string) => derive(content, h).resources.find((r) => r.def.id === id)?.current;

describe("Oathsworn", () => {
  const JD = "resource.oathsworn.judgment-dice";
  const JUDGE = "action.oathsworn.radiant-judgment";

  it("Judgment Dice grow with level: 2d6, d8, d10, d12, d20, then 3 dice", () => {
    const formula = (l: number) => action(derive(content, at("oathsworn", l, l >= 3 ? "refuge" : undefined)), JUDGE).roll?.formula;
    // The test heroes may have picked Reliable Justice from level 3 on, which rolls one more.
    expect(formula(1)).toBe("2d6");
    expect([3, 5, 8, 10].map((l) => formula(l)?.replace(/^\d+/, ""))).toEqual(["d8", "d10", "d12", "d20"]);
    expect(derive(content, at("oathsworn", 14, "refuge")).resources.find((r) => r.def.id === JD)?.max).toBe(3);
    expect(derive(content, at("oathsworn", 14, "vengeance")).resources.find((r) => r.def.id === JD)?.max).toBe(4);
  });

  it("are added to the next melee attack and used up, hit or miss", () => {
    const h = at("oathsworn", 1);
    roll(h, JUDGE, [4, 5]);
    expect(faces(h, JD)).toEqual([4, 5]);
    const str = derive(content, h).stats.STR;
    const hit = roll(h, "attack.weapon.club-mace", [3]);
    expect(hit.total).toBe(3 + str + 9);
    expect(faces(h, JD)).toEqual([]);
    roll(h, JUDGE, [6, 6]);
    expect(roll(h, "attack.weapon.club-mace", [1]).total).toBe(0);
    expect(faces(h, JD)).toEqual([]);
  });

  it("are only rolled when you have none, and go when combat ends", () => {
    const h = at("oathsworn", 1);
    roll(h, JUDGE, [1, 2]);
    expect(checkUse(h, derive(content, h), action(derive(content, h), JUDGE)).problems.join()).toContain("Only when you have no Judgment Dice");
    roll(h, JUDGE, [3, 3]);
    expect(faces(h, JD)).toEqual([3, 3]);
    endCombat(h, derive(content, h));
    expect(faces(h, JD)).toEqual([]);
  });

  it("Zealot adds 5 per mana, and a miss costs nothing", () => {
    const h = at("oathsworn", 4, "refuge", { WIL: 2 });
    const before = derive(content, h).mana?.current ?? 0;
    const plain = roll(h, "attack.weapon.club-mace", [3]).total;
    const z = roll(h, "attack.weapon.club-mace", [3], ["roll.oathsworn.zealot"], { units: { "roll.oathsworn.zealot": 2 } });
    expect(z.total).toBe(plain + 10);
    expect(derive(content, h).mana?.current).toBe(before - 2);
    roll(h, "attack.weapon.club-mace", [1], ["roll.oathsworn.zealot"], { units: { "roll.oathsworn.zealot": 2 } });
    expect(derive(content, h).mana?.current).toBe(before - 2);
    expect(z.req.options.find((o) => o.option.id === "roll.oathsworn.zealot")?.maxUnits).toBe(2);
  });

  it("Interpose is free from level 4; Lay on Hands is 5×LVL", () => {
    expect(reactionCost(derive(content, at("oathsworn", 3)), "Interpose")).toBe(1);
    const s = derive(content, at("oathsworn", 4));
    expect(reactionCost(s, "Interpose")).toBe(0);
    expect(s.resources.find((r) => r.def.id === "resource.oathsworn.lay-on-hands")?.max).toBe(20);
    expect(roll(at("oathsworn", 4), "action.oathsworn.lay-on-hands", [], [], { amount: 7 }).total).toBe(7);
  });

  it("Oathbreaker trades 3 Radiant spells for 3 Necrotic ones", () => {
    const known = derive(content, at("oathsworn", 4, "oathbreaker")).spells.known.map((k) => k.def.id);
    for (const id of ["spell.radiant.true-strike", "spell.radiant.heal", "spell.radiant.warding-bond"]) expect(known).not.toContain(id);
    for (const id of ["spell.necrotic.entice", "spell.necrotic.shadow-trap", "spell.necrotic.dread-visage", "spell.radiant.rebuke"]) expect(known).toContain(id);
  });
});

describe("Berserker", () => {
  const FD = "resource.berserker.fury-dice";
  const RAGE = "action.berserker.rage";
  const max = (h: Character) => derive(content, h).key;

  it("Fury Dice are added to every STR attack, stay after it, and the highest are kept at the max", () => {
    const h = at("berserker", 1);
    expect(max(h)).toBe(2);
    for (const d of [2, 3, 1]) roll(h, RAGE, [d]);
    expect(faces(h, FD)).toEqual([2, 3]);
    const { total } = roll(h, "attack.weapon.battleaxe", [5]);
    expect(total).toBe(5 + derive(content, h).stats.STR + 5);
    expect(faces(h, FD)).toEqual([2, 3]);
    give(h, "weapon.shortbow");
    expect(roll(h, "attack.weapon.shortbow", [5]).total).toBe(5 + derive(content, h).stats.DEX);
  });

  it("are lost at 0 HP until DEEP RAGE", () => {
    for (const [level, left] of [[17, 0], [18, 1]] as const) {
      const h = at("berserker", level, "red-mist");
      setPoolFaces(h, derive(content, h), FD, [4]);
      applyDamage(h, derive(content, h), 999);
      expect(faces(h, FD)).toHaveLength(left);
    }
  });

  it("That all you got?! takes STR+DEX off per die, plus the dice for a Mountainheart", () => {
    for (const [sub, extra] of [["red-mist", 0], ["mountainheart", 4]] as const) {
      const h = at("berserker", 3, sub);
      setPoolFaces(h, derive(content, h), FD, [1, 4]);
      const { STR, DEX } = derive(content, h).stats;
      expect(roll(h, "action.berserker.that-all-you-got", [], [], { dicePicked: [1] }).total).toBe(STR + DEX + extra);
    }
  });

  it("Burning Rage keeps d4s and rolls more of them; Pyromania makes them 5s", () => {
    const f = (l: number, sub: string) => action(derive(content, at("berserker", l, sub)), RAGE).roll?.formula;
    expect([5, 6, 17].map((l) => f(l, "red-mist"))).toEqual(["2d4", "2d6", "2d12"]);
    expect([5, 6, 9, 13, 17].map((l) => f(l, "burning-rage"))).toEqual(["2d4", "3d4", "4d4", "5d4", "6d4"]);
    const h = at("berserker", 15, "burning-rage");
    const { out, req } = roll(h, RAGE, [1, 2, 3, 4, 1]);
    const n = derive(content, h).resources.find((r) => r.def.id === FD)?.max ?? 0;
    expect(faces(h, FD)).toEqual(Array(Math.min(5, n)).fill(5));
    if (n < 5) expect(describeRoll(out, req).detail.join()).toContain(`${5 - n} discarded`);
  });

  it("BOUNDLESS FLAMES replaces BOUNDLESS RAGE, with its own stat picks", () => {
    const s = derive(content, at("berserker", 20, "burning-rage"));
    expect(s.features.find((f) => f.def.id === "feature.berserker.boundless-rage")?.replacedBy).toBe("feature.berserker.burning-rage.boundless-flames");
    expect(s.choices.filter((c) => c.choice.id.includes("capstone")).map((c) => c.choice.id)).toEqual(["choice.berserker.burning-rage.capstone-stats"]);
  });

  it("Death Blow adds the Fury Dice again on a crit instead of rolling more; Whirlwind can't miss or crit", () => {
    const h = at("berserker", 4, "red-mist");
    h.build.levels.forEach((l) => l.choices["choice.berserker.savage-arsenal"] && (l.choices["choice.berserker.savage-arsenal"] = ["feature.berserker.savage-arsenal.death-blow"]));
    setPoolFaces(h, derive(content, h), FD, [3]);
    const str = derive(content, h).stats.STR;
    expect(roll(h, "attack.weapon.battleaxe", [10], ["roll.berserker.death-blow"]).total).toBe(10 + str + 3 + 3);
    expect(roll(h, "attack.weapon.battleaxe", [10, 2]).total).toBe(10 + 2 + str + 3);
    h.build.levels.forEach((l) => l.choices["choice.berserker.savage-arsenal"] && (l.choices["choice.berserker.savage-arsenal"] = ["feature.berserker.savage-arsenal.whirlwind"]));
    const w = roll(h, "attack.weapon.battleaxe", [1], ["roll.berserker.whirlwind"]);
    expect(w.total).toBe(1 + str + 3);
    expect(w.costs.extraActions).toBe(1);
  });

  it("a free Rage uses that turn's Rage (GM ruling, RQ-059), and comes back next turn", () => {
    const h = at("berserker", 11, "mountainheart");
    const free = "action.berserker.mountainheart.titans-fury";
    startCombat(h, derive(content, h), content.core, 15, 12);
    startTurn(h, derive(content, h));
    payUse(h, derive(content, h), action(derive(content, h), free));
    expect(action(derive(content, h), RAGE).limit?.used).toBe(1);
    expect(checkUse(h, derive(content, h), action(derive(content, h), RAGE)).problems.join()).toContain("Already used");
    startTurn(h, derive(content, h));
    expect(action(derive(content, h), free).limit?.used).toBe(0);
  });

  it("starts with Battleaxe, Rations (meat) and Rope", () => {
    expect(at("berserker", 1).play.inventory.map((i) => i.itemId)).toEqual(expect.arrayContaining(["weapon.battleaxe", "gear.rations-meat", "gear.rope"]));
  });

  it("Enduring Rage: 2 actions while Dying", () => {
    expect(derive(content, at("berserker", 3)).actionsWhileDying).toBe(1);
    expect(derive(content, at("berserker", 4)).actionsWhileDying).toBe(2);
  });

  it("a Muscle Mage has no Savage Arsenal or weapon proficiency; spells need dice but don't spend them", () => {
    const h = at("berserker", 10, "muscle-mage");
    let s = derive(content, h);
    expect(s.features.filter((f) => f.pool === "berserker.savage-arsenal" && !f.replacedBy)).toEqual([]);
    expect(action(s, "attack.weapon.battleaxe").roll?.canCrit).toBe(false);
    const fist = "action.berserker.muscle-mage.thunderfist";
    expect(checkUse(h, s, action(s, fist)).problems.join()).toContain("Needs 3 Fury Dice");
    setPoolFaces(h, s, FD, [2, 2, 2]);
    s = derive(content, h);
    expect(checkUse(h, s, action(s, fist)).problems.join()).not.toContain("Needs");
    payUse(h, s, action(s, fist));
    expect(faces(h, FD)).toEqual([2, 2, 2]);
    expect(roll(h, fist, [9]).total).toBe(9 + s.stats.STR + 6);
    expect(action(derive(content, at("berserker", 11, "muscle-mage")), fist).needs?.amount).toBe(1);
  });
});

describe("Hunter", () => {
  const CH = "resource.hunter.thrill-of-the-hunt";
  const ADV = "roll.hunter.hunters-mark-advantage";
  const DMG = "roll.hunter.hunters-mark-damage";
  const picks = (h: Character, ...ids: string[]) => h.build.levels.forEach((l) => l.choices["choice.hunter.thrill-of-the-hunt"] && (l.choices["choice.hunter.thrill-of-the-hunt"] = ids.map((x) => `feature.hunter.toth.${x}`)));

  it("gains a charge for a melee hit or a ranged crit on the Quarry, and for nothing else", () => {
    const h = at("hunter", 2);
    roll(h, "attack.weapon.dagger", [3], [DMG]);
    expect(count(h, CH)).toBe(1);
    roll(h, "attack.weapon.dagger", [1], [DMG]);
    roll(h, "attack.weapon.dagger", [3]);
    roll(h, "attack.weapon.shortbow", [5], [DMG]);
    expect(count(h, CH)).toBe(1);
    roll(h, "attack.weapon.shortbow", [6, 2], [DMG]);
    expect(count(h, CH)).toBe(2);
    endCombat(h, derive(content, h));
    expect(count(h, CH)).toBe(0);
  });

  it("shots spend a charge, can't miss and never give one back", () => {
    const h = at("hunter", 3, "wild-heart");
    picks(h, "heavy-shot", "pinning-shot");
    gainResource(h, derive(content, h), CH, 3);
    const dex = derive(content, h).stats.DEX;
    expect(roll(h, "attack.weapon.shortbow", [1], ["roll.hunter.heavy-shot"]).total).toBe(1 + dex);
    expect(count(h, CH)).toBe(2);
    const pin = roll(h, "attack.weapon.shortbow", [6, 2, 3, 1], ["roll.hunter.pinning-shot", DMG]);
    expect(pin.total).toBe(6 + 2 + 3 + 1 + dex + 3);
    expect(pin.costs.extraActions).toBe(2);
    expect(count(h, CH)).toBe(1);
  });

  it("Hail of Arrows can't crit, Sharpshooter doubles, Vital Shot can double the Mark", () => {
    const h = at("hunter", 3, "wild-heart");
    picks(h, "hail-of-arrows", "sharpshooter");
    const dex = derive(content, h).stats.DEX;
    expect(roll(h, "attack.weapon.shortbow", [6], ["roll.hunter.hail-of-arrows"]).total).toBe(6 + dex);
    expect(roll(h, "attack.weapon.shortbow", [4], ["roll.hunter.sharpshooter", DMG]).total).toBe(2 * (4 + dex + 3));
    picks(h, "vital-shot", "decoy");
    expect(roll(h, "attack.weapon.shortbow", [4], ["roll.hunter.vital-shot", DMG, "roll.hunter.vital-shot-mark"]).total).toBe(4 + dex + 6);
    expect(roll(h, "attack.weapon.shortbow", [4], ["roll.hunter.vital-shot", "roll.hunter.vital-shot-mark"]).total).toBe(4 + dex);
  });

  it("Final Takedown crits and doubles the Mark", () => {
    const h = at("hunter", 5, "wild-heart");
    gainResource(h, derive(content, h), CH, 1);
    const s = derive(content, h);
    const t = roll(h, "attack.weapon.dagger", [1, 2], ["roll.hunter.final-takedown", DMG]);
    expect(t.out.kind === "attack" && t.out.result.crit).toBe(true);
    expect(t.total).toBe(4 + 2 + Math.max(s.stats.DEX, 0) + 10);
    expect(count(h, CH)).toBe(0);
  });

  it("one Hunter's Mark option at a time, both for a Dread Hunter", () => {
    const most = (h: Character) => optionsFor(derive(content, h), "attack", { group: "melee" }, {}).find((o) => o.option.id === ADV)?.exclusive?.max;
    expect(most(at("hunter", 11, "wild-heart"))).toBe(1);
    expect(most(at("hunter", 11, "shadowpath"))).toBe(2);
  });

  it("Wild Endurance, Veteran Stalker and Apex Predator give charges", () => {
    const h = at("hunter", 18, "shadowpath");
    startCombat(h, derive(content, h), content.core, 15, 12);
    const start = count(h, CH) ?? 0;
    expect(start).toBeGreaterThanOrEqual(1);
    startTurn(h, derive(content, h));
    expect(count(h, CH)).toBe(start + 1);
    applyDamage(h, derive(content, h), 999);
    expect(count(h, CH)).toBe(start + 2);
  });

  it("Wild Instinct costs a charge only when you have one", () => {
    const h = at("hunter", 3, "wild-heart");
    picks(h, "wild-instinct", "decoy");
    const cost = () => action(derive(content, h), "action.hunter.wild-instinct").resourceCost?.amount;
    expect(cost()).toBe(0);
    gainResource(h, derive(content, h), CH, 2);
    expect(cost()).toBe(1);
  });

  it("Impressive Form: +5 max HP and d10 Hit Dice", () => {
    const [a, b] = ["wild-heart", "pack"].map((s) => derive(content, at("hunter", 3, s)));
    expect(a?.hitDice.die).toBe("d10");
    expect(b?.hitDice.die).toBe("d8");
    expect(a?.hp.max).toBeGreaterThanOrEqual((b?.hp.max ?? 0) + 5);
  });

  it("a Beastmaster can take the companion's abilities instead of the first 2 picks", () => {
    const h = at("hunter", 7, "beastmaster");
    const set = (size: string, pick: string) =>
      h.build.levels.forEach((l) => {
        if (!l.choices["choice.hunter.beastmaster.companion"]) return;
        l.choices["choice.hunter.beastmaster.companion"] = [`choice.hunter.beastmaster.${size}`];
        l.choices[`choice.hunter.beastmaster.${size}-abilities`] = [`choice.hunter.beastmaster.${size}-abilities.${pick}`];
      });
    const early = () => derive(content, h).features.filter((f) => f.from === "feature.hunter.thrill-of-the-hunt-abilities");
    set("small", "keep");
    expect(early().every((f) => !f.replacedBy)).toBe(true);
    expect(derive(content, h).actions.some((a) => a.name === "Go for the Throat!")).toBe(false);
    set("small", "companion");
    expect(early().length).toBe(2);
    expect(early().every((f) => f.replacedBy)).toBe(true);
    const s = derive(content, h);
    expect(action(s, "action.hunter.beastmaster.small-protect-me").limit?.max).toBe(2);
    expect(action(s, "action.hunter.beastmaster.small-keen-eyes").limit?.max).toBe(2);
    expect(action(s, "action.hunter.beastmaster.small-go-for-the-throat").limit?.max).toBe(1);
    // Later Thrill of the Hunt picks stay.
    expect(s.features.some((f) => f.pool === "hunter.thrill-of-the-hunt" && !f.replacedBy)).toBe(true);
  });
});
