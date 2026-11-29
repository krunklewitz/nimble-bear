// Fixes from the full audit (2026-11-29): saving, rests, rules data and the roll engine.
import { describe, expect, it } from "vitest";
import { CharacterLibrary, type LibraryDeps } from "../src/app/library";
import { rollWithThrownDice } from "../src/app/physicalDice";
import { optionsFor, performRoll, type OptionView, type RollRequest } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { STAT_IDS } from "../src/data/schema";
import { applyLevelUp, createCharacter, levelUpPlan } from "../src/rules/build";
import { spellDamageBonus } from "../src/rules/combat";
import { derive } from "../src/rules/derive";
import { resolveAttack, rollAttackDice, rollPlain, scriptedRng } from "../src/rules/dice";
import { toDice } from "../src/rules/formula";
import type { Character } from "../src/rules/persistence/character";
import { applyDamage, payUse, safeRest } from "../src/rules/play";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { CharacterStore } from "../src/platform/storage/types";
import { nodeHash, sampleCharacter } from "./helpers/sample";

const content = getContent();

function hero(classId: string, assign: Record<string, number>, ancestryId = "ancestry.human"): Character {
  return createCharacter(
    content,
    { name: "Audit", classId, ancestryId, ancestryChoices: {}, backgroundId: "background.acrobat", backgroundChoices: {}, statArrayId: "standard", assign, skillPoints: { perception: 4 }, languages: [], kit: "class" },
    "hero",
    "2026-11-29T00:00:00Z",
  );
}
/** Adds plain level records (no choices) up to `level`: enough for class features and scaling. */
function toLevel(c: Character, level: number): Character {
  const classId = c.build.levels[0]?.classId ?? "";
  for (let l = c.build.levels.length + 1; l <= level; l++) c.build.levels.push({ level: l, classId, hp: { method: "average", value: 5 }, skillPoints: {}, choices: {} });
  return c;
}
const stats = (k: [string, string], v: [number, number, number, number]) => {
  const a = Object.fromEntries(STAT_IDS.map((s) => [s, 0])) as Record<string, number>;
  const others = STAT_IDS.filter((s) => !k.includes(s));
  [a[k[0]], a[k[1]], a[others[0] as string], a[others[1] as string]] = v;
  return a;
};

let n = 0;
function deps(store: CharacterStore): LibraryDeps {
  let t = Date.parse("2026-11-29T12:00:00Z");
  return { store, hash: nodeHash, now: () => new Date((t += 1000)), newId: () => `a-${++n}`, appVersion: "test", dateStamp: () => "2026-11-29" };
}

describe("saving (audit)", () => {
  it("never overwrites a newer copy written by another window; keeps this window's as a snapshot", async () => {
    const store = createMemoryStore();
    const a = await CharacterLibrary.open(deps(store));
    const id = await a.add(sampleCharacter());
    await a.flush();
    const b = await CharacterLibrary.open(deps(store));
    a.update(id, (d) => void (d.play.notes = "from A"));
    await a.flush();
    b.update(id, (d) => void (d.play.notes = "from B (stale)"));
    await b.flush();
    const stored = await store.getCharacter(id);
    expect((stored?.character as Character).play.notes).toBe("from A");
    expect(b.notice).toMatch(/another window/);
    const e = b.get(id);
    expect(e?.status === "ok" && e.character.play.notes).toBe("from A");
    expect((await store.listSnapshots()).some((s) => s.reason === "before-other-window" && (s.character as Character).play.notes === "from B (stale)")).toBe(true);
  });

  it("retries a failed save instead of dropping the change", async () => {
    const store = createMemoryStore();
    let failNext = false;
    const flaky: CharacterStore = { ...store, putCharacter: async (r) => (failNext ? ((failNext = false), Promise.reject(new Error("quota"))) : store.putCharacter(r)) };
    const lib = await CharacterLibrary.open(deps(flaky));
    const id = await lib.add(sampleCharacter());
    await lib.flush();
    failNext = true;
    lib.update(id, (d) => void (d.play.notes = "kept"));
    await lib.flush();
    expect(lib.storageError).toBe("quota");
    await new Promise((r) => setTimeout(r, 2100));
    await lib.flush();
    expect(((await store.getCharacter(id))?.character as Character).play.notes).toBe("kept");
    expect(lib.storageError).toBeNull();
  }, 10_000);

  it("a restored snapshot gets a newer revision than anything before, and an invalid change adds no Undo step", async () => {
    const store = createMemoryStore();
    const lib = await CharacterLibrary.open(deps(store));
    const id = await lib.add(sampleCharacter());
    await lib.snapshotBeforeUndoLevel(id);
    lib.update(id, (d) => void (d.play.notes = "1"));
    lib.update(id, (d) => void (d.play.notes = "2"));
    const before = lib.get(id);
    const rev = before?.status === "ok" ? before.character.revision : 0;
    const snap = (await lib.listSnapshots(id)).find((s) => s.reason === "before-undo-level");
    expect(snap).toBeDefined();
    await lib.restoreSnapshot(snap?.id as number);
    const after = lib.get(id);
    expect(after?.status === "ok" && after.character.revision).toBeGreaterThan(rev);
    expect(lib.undoLabel(id)).toBeNull();
    expect(() => lib.update(id, (d) => void (d.name = ""), "Bad")).toThrow();
    expect(lib.undoLabel(id)).toBeNull();
  });
});

describe("sheet rules (audit)", () => {
  it("Safe Rest doesn't revive the dead, and Wounds stop at the max", () => {
    const c = hero("class.cheat", stats(["DEX", "INT"], [2, 2, 0, -1]));
    const s = derive(content, c);
    c.play.wounds = s.wounds.max - 1;
    c.play.hp = 0;
    applyDamage(c, s, 5, { crit: true });
    expect(c.play.wounds).toBe(s.wounds.max);
    expect(safeRest(c, derive(content, c))).toMatchObject({ dead: true, woundHealed: false });
    expect(c.play.wounds).toBe(s.wounds.max);
  });

  it("ancestry languages need INT that isn't negative (Core p.22)", () => {
    const low = derive(content, hero("class.cheat", stats(["DEX", "WIL"], [2, 2, 0, -1]), "ancestry.dwarf"));
    expect(low.stats.INT).toBe(-1);
    expect(low.languages).not.toContain("dwarvish");
    const ok = derive(content, hero("class.cheat", stats(["DEX", "INT"], [2, 2, 0, -1]), "ancestry.dwarf"));
    expect(ok.languages).toContain("dwarvish");
  });

  it("levelling up refills mana (a Safe Rest); blades are daggers and swords; Load costs actions", () => {
    const c = hero("class.shepherd", stats(["WIL", "STR"], [2, 2, 0, -1]));
    toLevel(c, 2);
    const s2 = derive(content, c);
    const mana = s2.mana;
    expect(mana).toBeDefined();
    c.play.resources["resource.mana"] = { current: 1 };
    const plan = levelUpPlan(content, c, derive(content, c));
    if (!plan) throw new Error("no plan");
    applyLevelUp(content, c, plan, { hp: { method: "average", value: plan.average ?? 4 }, addSkill: "perception", choices: {} });
    expect(c.play.resources["resource.mana"]?.current).toBe(derive(content, c).mana?.max);

    const hex = derive(content, hero("class.hexbinder", stats(["INT", "WIL"], [2, 2, 0, -1])));
    expect(hex.actions.find((a) => a.id === "attack.weapon.dagger")?.roll?.canCrit).toBe(true);

    const z = hero("class.zephyr", stats(["DEX", "STR"], [2, 2, 0, -1]));
    z.play.inventory.push({ itemId: "weapon.crossbow", name: "Crossbow", qty: 1, equipped: true, notes: "" });
    expect(derive(content, z).actions.find((a) => a.id === "attack.weapon.crossbow")?.actions).toBe(2);
  });

  it("Spirit Harm and Mend grow with level (High Levels, Twilight Sage)", () => {
    const c = toLevel(hero("class.shepherd", stats(["WIL", "STR"], [2, 2, 0, -1])), 20);
    const s = derive(content, c);
    const harm = s.actions.find((a) => a.id === "action.shepherd.spirit-harm");
    const mend = s.actions.find((a) => a.id === "action.shepherd.spirit-mend");
    expect(harm?.roll?.dice.groups).toEqual([{ count: 2, sides: 8, tens: false }]);
    expect(harm?.roll?.dice.flat).toBe(s.stats.STR * 5);
    expect(mend?.roll?.dice.groups[0]?.count).toBe(2 * s.stats.WIL);
  });

  it("Windborne gives a permanent extra action; Reactive Force and Blur refill on their own", () => {
    const s = derive(content, toLevel(hero("class.zephyr", stats(["DEX", "STR"], [2, 2, 0, -1])), 20));
    expect(s.actionsPerTurn).toBe(4);
    expect(s.actionsWhileDying).toBe(2);
    expect(s.resources.find((r) => r.def.id === "resource.zephyr.burst-of-speed")?.def.recover.some((x) => x.on === "woundGained")).toBe(true);
    expect(s.resources.find((r) => r.def.id === "resource.zephyr.momentum")?.def.recover.some((x) => x.on === "initiative" && x.amount === "10")).toBe(true);
  });

  it("potions can be drunk and are used up; Life Bloom spends a Hit Die", () => {
    const c = hero("class.cheat", stats(["DEX", "INT"], [2, 2, 0, -1]));
    c.play.inventory.push({ itemId: "gear.healing-potion", name: "Healing Potion", qty: 1, equipped: false, notes: "" });
    const s = derive(content, c);
    const drink = s.actions.find((a) => a.id === "use.gear.healing-potion");
    expect(drink?.roll?.formula).toBe("2d4+4");
    payUse(c, s, drink as NonNullable<typeof drink>);
    expect(c.play.inventory.some((i) => i.itemId === "gear.healing-potion")).toBe(false);
    payUse(c, s, { id: "spell.hexbinder.life-bloom", actions: 1, kind: "spell", hitDiceCost: 1 });
    expect(c.play.hitDiceSpent).toBe(1);
  });
});

describe("roll engine (audit)", () => {
  const view = (o: Partial<OptionView["option"]> & { id: string }, extra: Partial<OptionView> = {}): OptionView => ({
    option: { label: o.id, on: "attack", change: "add", mode: "toggle", sourceId: "x", ...o } as OptionView["option"],
    how: "toggle",
    onCrit: false,
    critAuto: false,
    used: 0,
    max: null,
    ...extra,
  });
  const c = hero("class.cheat", stats(["DEX", "INT"], [2, 2, 0, -1]));
  const sheet = derive(content, c);
  const dagger = sheet.actions.find((a) => a.id === "attack.weapon.dagger");
  const req = (options: OptionView[], toggles: string[] = []): RollRequest => ({ kind: "attack", label: "Dagger", action: dagger, advantage: 0, rushed: 0, toggles, options });

  it("a crit-only flat bonus like Cunning Strike (2×INT) adds only on a crit, and counts only then", () => {
    const cs = view({ id: "cs", value: "2*INT", mode: "auto", when: { situation: "This attack crit" } }, { how: "auto", onCrit: true });
    const hit = performRoll(sheet, req([cs]), scriptedRng([3]));
    expect(hit.kind === "attack" && hit.result.total).toBe(3 + 2);
    expect(hit.appliedIds).not.toContain("cs");
    const crit = performRoll(sheet, req([cs]), scriptedRng([4, 1]));
    expect(crit.kind === "attack" && crit.result.total).toBe(4 + 1 + 2 + 2 * sheet.stats.INT);
    expect(crit.appliedIds).toContain("cs");
  });

  it("Hex's +LVL: a toggle on a hit, automatic on a crit", () => {
    const hex = view({ id: "hex", value: "LVL", autoOnCrit: true }, { critAuto: true });
    const off = performRoll(sheet, req([hex]), scriptedRng([3]));
    expect(off.kind === "attack" && off.result.total).toBe(5);
    const on = performRoll(sheet, req([hex], ["hex"]), scriptedRng([3]));
    expect(on.kind === "attack" && on.result.total).toBe(5 + sheet.level);
    const crit = performRoll(sheet, req([hex]), scriptedRng([4, 2]));
    expect(crit.kind === "attack" && crit.result.total).toBe(4 + 2 + 2 + sheet.level);
  });

  it("an option tied to a set-the-Primary-Die ability applies only with it (Tenacious Fighter)", () => {
    const tf = view({ id: "tf", change: "setPrimary" });
    const dmg = view({ id: "tfd", change: "addDice", value: "1d6", onlyWith: "tf" });
    const without = performRoll(sheet, req([tf, dmg], ["tfd"]), scriptedRng([3]));
    expect(without.kind === "attack" && without.result.total).toBe(5);
    expect(without.appliedIds).not.toContain("tfd");
    const withIt = performRoll(sheet, req([tf, dmg], ["tf", "tfd"]), scriptedRng([3, 1, 6]));
    expect(withIt.appliedIds).toEqual(expect.arrayContaining(["tf", "tfd"]));
  });

  it("crit on 1 (Deathbringer's Touch) turns a 1 into a crit", () => {
    const input = { dice: toDice("1d8", {}), advantage: 0, canMiss: true, canCrit: true, vicious: false, critOnOne: true };
    const rng = scriptedRng([1, 5]);
    expect(resolveAttack(rollAttackDice(input, rng), input, rng)).toMatchObject({ crit: true, miss: false, total: 6 });
  });

  it("advantage on mixed dice compares only dice of the Primary Die's type and keeps it leftmost", () => {
    const input = { dice: toDice("1d8+1d6", {}), advantage: 1, canMiss: true, canCrit: true, vicious: false };
    const rng = scriptedRng([2, 6, 7]);
    const r = resolveAttack(rollAttackDice(input, rng), input, rng);
    expect(r.primary).toBe(7);
    expect(r.total).toBe(7 + 6);
  });

  it("d66 plain rolls read tens and ones", () => {
    expect(rollPlain(toDice("d66", {}), scriptedRng([3, 5])).total).toBe(35);
  });

  it("a tray failure after the first throw keeps the thrown dice and rolls the rest in the app", async () => {
    const input = { dice: toDice("1d6", {}), advantage: 0, canMiss: true, canCrit: true, vicious: false };
    let calls = 0;
    const r = await rollWithThrownDice(
      (rng) => resolveAttack(rollAttackDice(input, rng), input, rng),
      async (groups) => {
        calls++;
        if (calls > 1) throw new Error("timeout");
        return groups.map((g) => Array.from({ length: g.count }, () => 6));
      },
      scriptedRng([2]),
    );
    expect(r.error).toBe("timeout");
    expect(r.result).toMatchObject({ crit: true, total: 8 });
  });

  it("cantrip High Levels and plain +damage upcasts add flat damage", () => {
    expect(spellDamageBonus({ highLevels: "+6 damage every 5th level." }, 12, 0, {})).toBe(12);
    expect(spellDamageBonus({ highLevels: "+STR damage every 5 levels." }, 20, 0, { STR: 3 })).toBe(12);
    expect(spellDamageBonus({ upcast: "+10 damage." }, 1, 2, {})).toBe(20);
    expect(spellDamageBonus({ upcast: "+1 Reach OR +10 damage." }, 1, 2, {})).toBe(0);
  });

  it("only attack-relevant options are offered to Hex (scoped by action)", () => {
    const hexer = derive(content, hero("class.hexbinder", stats(["INT", "WIL"], [2, 2, 0, -1])));
    const onHex = optionsFor(hexer, "attack", { action: "action.hexbinder.hex" }, {});
    const onDagger = optionsFor(hexer, "attack", { group: "melee", action: "attack.weapon.dagger" }, {});
    expect(onHex.some((o) => o.option.id === "roll.hexbinder.hex-damage")).toBe(true);
    expect(onDagger.some((o) => o.option.id === "roll.hexbinder.hex-damage")).toBe(false);
  });
});
