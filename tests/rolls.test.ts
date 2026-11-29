import { describe, expect, it } from "vitest";
import { describe as describeRoll, optionsFor, performRoll, RollLog, toMessage, type RollRequest } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { createCharacter } from "../src/rules/build";
import { scriptedRng } from "../src/rules/dice";
import { derive } from "../src/rules/derive";

const content = getContent();
const stabs = createCharacter(
  content,
  {
    name: "Stabs!",
    classId: "class.cheat",
    ancestryId: "ancestry.kobold",
    ancestryChoices: {},
    backgroundId: "background.acrobat",
    backgroundChoices: {},
    statArrayId: "standard",
    assign: { STR: -1, DEX: 2, INT: 2, WIL: 0 },
    skillPoints: { finesse: 1, influence: 1, stealth: 2 },
    languages: [],
    kit: "class",
  },
  "id",
  "2026-11-27T00:00:00Z",
);
const sheet = derive(content, stabs);
const dagger = sheet.actions.find((a) => a.id === "attack.weapon.dagger");
if (!dagger) throw new Error("no dagger");

const attackReq = (over: Partial<RollRequest> = {}): RollRequest => {
  const options = optionsFor(sheet, "attack", { group: "melee" }, {});
  return { kind: "attack", label: "Dagger", action: dagger, advantage: 0, rushed: 0, toggles: [], options, ...over };
};

describe("roll service", () => {
  it("classifies options: Sneak Attack is automatic on crit, Vicious Opportunist is a toggle", () => {
    const opts = optionsFor(sheet, "attack", { group: "melee" }, {});
    const sneak = opts.find((o) => o.option.id === "roll.cheat.sneak-attack");
    expect(sneak).toMatchObject({ how: "auto", onCrit: true });
    expect(opts.find((o) => o.option.change === "setPrimary")?.how).toBe("toggle");
  });

  it("adds Sneak Attack dice only on a crit", () => {
    const hit = performRoll(sheet, attackReq(), scriptedRng([3]));
    expect(hit.kind === "attack" && hit.result.total).toBe(5);
    const crit = performRoll(sheet, attackReq(), scriptedRng([4, 2, 5]));
    expect(crit.kind === "attack" && crit.result.total).toBe(4 + 2 + 5 + 2);
  });

  it("applies Rushed Attacks as disadvantage", () => {
    const r = performRoll(sheet, attackReq({ rushed: 1 }), scriptedRng([4, 2]));
    expect(r.kind === "attack" && r.result.primary).toBe(2);
  });

  const vicious = "roll.cheat.vicious-opportunist";
  it("Vicious Opportunist is chosen before rolling: on a hit the Primary Die is set (max by default, a crit)", () => {
    const r = performRoll(sheet, attackReq({ toggles: [vicious] }), scriptedRng([2, 3, 5]));
    if (r.kind !== "attack") throw new Error("not an attack");
    // Dagger 1d4+2: Primary 2 → 4 (crit), crit die 3, Sneak Attack 5.
    expect(r.result).toMatchObject({ crit: true, primary: 4, primaryRolled: 2, total: 4 + 3 + 5 + 2 });
    expect(r.result.primarySetBy?.id).toBe(vicious);
    expect(r.appliedOptions).toContain("Vicious Opportunist");
    expect(describeRoll(r, attackReq({ toggles: [vicious] })).detail).toContain("Primary Die: rolled 2, changed to 4 (Vicious Opportunist set it to 4)");
  });

  it("Vicious Opportunist does nothing on a miss, and a chosen value is used", () => {
    const miss = performRoll(sheet, attackReq({ toggles: [vicious] }), scriptedRng([1]));
    expect(miss.kind === "attack" && miss.result).toMatchObject({ miss: true, primarySetBy: undefined });
    expect(miss.appliedOptions).not.toContain("Vicious Opportunist");
    const three = performRoll(sheet, attackReq({ toggles: [vicious], primaryValue: 3 }), scriptedRng([2]));
    expect(three.kind === "attack" && three.result).toMatchObject({ crit: false, primary: 3, total: 5 });
  });

  it("a used-up bonus is never blocked: a ticked Vicious Opportunist still applies", () => {
    const options = optionsFor(sheet, "attack", { group: "melee" }, { [vicious]: 1 });
    const v = options.find((o) => o.option.id === vicious);
    expect(v).toMatchObject({ how: "toggle", used: 1, max: 1 });
    const r = performRoll(sheet, attackReq({ options, toggles: [vicious] }), scriptedRng([2, 3, 5]));
    expect(r.kind === "attack" && r.result).toMatchObject({ crit: true, primary: 4 });
    expect(r.appliedIds).toContain(vicious);
  });

  it("a used-up automatic bonus becomes a tick box: off by default, applies when ticked", () => {
    const sneakId = "roll.cheat.sneak-attack";
    const options = optionsFor(sheet, "attack", { group: "melee" }, { [sneakId]: 1 });
    expect(options.find((o) => o.option.id === sneakId)).toMatchObject({ how: "toggle", onCrit: true });
    const off = performRoll(sheet, attackReq({ options }), scriptedRng([4, 2]));
    expect(off.kind === "attack" && off.result.total).toBe(4 + 2 + 2);
    const on = performRoll(sheet, attackReq({ options, toggles: [sneakId] }), scriptedRng([4, 2, 5]));
    expect(on.kind === "attack" && on.result.total).toBe(4 + 2 + 5 + 2);
    expect(on.appliedIds).toContain(sneakId);
  });

  it("changes the Primary Die by a number: a 1 raised by 2 hits, raised to max crits", () => {
    const hit = performRoll(sheet, attackReq({ primaryAdjust: 2 }), scriptedRng([1]));
    expect(hit.kind === "attack" && hit.result).toMatchObject({ miss: false, primary: 3, total: 5 });
    const crit = performRoll(sheet, attackReq({ primaryAdjust: 2 }), scriptedRng([3, 1, 2]));
    expect(crit.kind === "attack" && crit.result).toMatchObject({ crit: true, primary: 4, total: 4 + 1 + 2 + 2 });
    const low = performRoll(sheet, attackReq({ primaryAdjust: -3 }), scriptedRng([3]));
    expect(low.kind === "attack" && low.result).toMatchObject({ miss: true, primary: 1 });
  });

  it("Feinting Attack applies only on a miss", () => {
    const feint = "roll.cheat.underhanded.feinting-attack";
    const r = performRoll(sheet, attackReq({ toggles: [feint], primaryValue: 3, options: [...attackReq().options, { option: { id: feint, label: "Feinting Attack", on: "attack", change: "setPrimary", primaryOn: "miss", mode: "toggle", sourceId: "x" }, how: "toggle", onCrit: false, critAuto: false, used: 0, max: null }] }), scriptedRng([1]));
    expect(r.kind === "attack" && r.result).toMatchObject({ miss: false, primary: 3, total: 5 });
  });

  it("raises an Initiative total below 10 to 10 at level 2 (Cheat)", () => {
    const l2 = structuredClone(stabs);
    l2.build.levels.push({ level: 2, classId: "class.cheat", hp: { method: "average", value: 4 }, skillPoints: { stealth: 1 }, choices: {} });
    const s2 = derive(content, l2);
    const options = optionsFor(s2, "initiative", {}, {});
    const r = performRoll(s2, { kind: "initiative", label: "Initiative", modifier: 2, advantage: 0, rushed: 0, toggles: [], options }, scriptedRng([3]));
    expect(r.kind === "d20" && r.floorTo).toBe(10);
    expect(describeRoll(r, { kind: "initiative", label: "Initiative", modifier: 2, advantage: 0, rushed: 0, toggles: [], options }).total).toBe(10);
  });

  it("builds a message with a readable breakdown and keeps a log", () => {
    const req = attackReq();
    const r = performRoll(sheet, req, scriptedRng([1]));
    const m = toMessage("m1", "Stabs!", "Player", req, r, "public", "2026-11-27T00:00:00Z");
    expect(m).toMatchObject({ label: "Dagger", miss: true, total: 0 });
    expect(m.summary).toContain("miss");
    expect(JSON.stringify(m).length).toBeLessThan(16000);
    const log = new RollLog(2);
    log.add(m);
    log.add(m);
    log.add({ ...m, id: "m2" });
    log.add({ ...m, id: "m3" });
    expect(log.list().map((x) => x.id)).toEqual(["m3", "m2"]);
  });
});

describe("Initiative advantage (audit)", () => {
  it("applies an Elf's Lithe advantage once", () => {
    const elf = createCharacter(content, { name: "E", classId: "class.cheat", ancestryId: "ancestry.elf", ancestryChoices: {}, backgroundId: "background.acrobat", backgroundChoices: {}, statArrayId: "standard", assign: { STR: -1, DEX: 2, INT: 2, WIL: 0 }, skillPoints: { stealth: 4 }, languages: [], kit: "class" }, "e", "2026-11-27T00:00:00Z");
    const s = derive(content, elf);
    const options = optionsFor(s, "initiative", {}, {});
    const r = performRoll(s, { kind: "initiative", label: "Initiative", modifier: s.initiative.mod, advantage: 0, rushed: 0, toggles: [], options }, scriptedRng([5, 14]));
    expect(r.kind === "d20" && r.result.dice.length).toBe(2);
  });
});

describe("spell groups", () => {
  it("orders Cantrips, then each Tier, then Utility, skipping empty groups", async () => {
    const { spellGroups } = await import("../src/ui/sheet/CombatTab");
    const s = (tier: number | "utility") => ({ def: { tier } });
    const groups = spellGroups([s(2), s(0), s("utility"), s(1), s(0)]);
    expect(groups.map((g) => [g.label, g.spells.length])).toEqual([
      ["Cantrips", 2],
      ["Tier 1", 1],
      ["Tier 2", 1],
      ["Utility spells", 1],
    ]);
    expect(spellGroups([s(0)]).map((g) => g.label)).toEqual(["Cantrips"]);
  });
});
