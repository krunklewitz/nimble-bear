// Tracker: Legendary HP follows the heroes in the fight (GMG PDF 21, printed 40: HP per hero),
// monsters without HP count damage, and typed hero levels report what was left out.
import { describe, expect, it } from "vitest";
import { readHeroLevels } from "../src/rules/encounter";
import { newCampaign, type Monster } from "../src/rules/persistence/campaign";
import { addCombatant, addHeroes, damageCombatant, damageTakenWithoutHp, healCombatant, heroCombatant, removeCombatant, startEncounter, startLastStand, statusWord } from "../src/rules/tracker";

// Made-up monster (no book data): 20 HP per hero, Last Stand 5 per hero.
const boss: Monster = { id: "m.boss", name: "Test Boss", level: "3", minion: false, armor: "none", abilities: [], legendary: "Legendary", hpPerHero: 20, lastStandHpPerHero: 5 };

function fight(heroes: string[]) {
  const c = newCampaign("camp", "2026-11-29T00:00:00Z");
  c.monsters.push(boss, { id: "m.blob", name: "Blob", level: "1", minion: false, armor: "medium", abilities: [] });
  c.encounters.push({ id: "e1", name: "E", heroLevels: [3, 3, 3, 3], monsters: [{ monsterId: "m.boss", count: 1 }] });
  let n = 0;
  const newId = () => `id${++n}`;
  startEncounter(c, "e1", heroes, newId);
  const bossOf = () => c.tracker.combatants.find((x) => x.monsterId === "m.boss");
  return { c, newId, bossOf };
}

describe("Legendary HP follows the heroes in the fight", () => {
  it("goes up when heroes join, keeping the damage taken", () => {
    const { c, newId, bossOf } = fight(["Ann", "Bo"]);
    expect(bossOf()).toMatchObject({ hp: 40, hpMax: 40, lastStandHp: 10 });
    damageCombatant(c, bossOf()?.id ?? "", 15, false);
    addHeroes(c, [{ name: "Cy" }, { name: "Di", characterId: "char.di" }], newId);
    expect(bossOf()).toMatchObject({ hp: 65, hpMax: 80, lastStandHp: 20 });
    // The new heroes go after the other heroes, before the monsters.
    expect(c.tracker.combatants.map((x) => x.name)).toEqual(["Ann", "Bo", "Cy", "Di", "Test Boss"]);
  });

  it("goes down when a hero is removed, and a hero added by hand counts too", () => {
    const { c, newId, bossOf } = fight(["Ann", "Bo", "Cy"]);
    damageCombatant(c, bossOf()?.id ?? "", 10, false);
    const bo = c.tracker.combatants.find((x) => x.name === "Bo");
    removeCombatant(c, bo?.id ?? "");
    expect(bossOf()).toMatchObject({ hp: 30, hpMax: 40, lastStandHp: 10 });
    addCombatant(c, heroCombatant("Eve", newId()));
    expect(bossOf()).toMatchObject({ hp: 50, hpMax: 60 });
  });

  it("never kills a standing monster by itself, and follows the count during its Last Stand", () => {
    const { c, bossOf } = fight(["Ann", "Bo"]);
    damageCombatant(c, bossOf()?.id ?? "", 35, false); // 5 of 40 left
    removeCombatant(c, c.tracker.combatants[0]?.id ?? "");
    expect(bossOf()).toMatchObject({ hp: 1, hpMax: 20, defeated: false });
    startLastStand(c, bossOf()?.id ?? "");
    expect(bossOf()).toMatchObject({ hp: 5, hpMax: 5, lastStand: true });
    addHeroes(c, ["Bo", "Cy"], () => "x");
    expect(bossOf()).toMatchObject({ hp: 15, hpMax: 15, lastStandHp: 15 });
  });

  it("with no heroes left, falls back to the encounter's hero levels", () => {
    const { c, bossOf } = fight(["Ann"]);
    removeCombatant(c, c.tracker.combatants[0]?.id ?? "");
    expect(bossOf()?.hpMax).toBe(80);
  });
});

describe("a monster with no HP set", () => {
  it("counts the damage it takes (after armor) and can be healed back", () => {
    const { c, newId } = fight(["Ann"]);
    const id = newId();
    addCombatant(c, { id, kind: "monster", name: "Shade", armor: "medium", minion: false, done: false, defeated: false, conditions: [] });
    const shade = () => c.tracker.combatants.find((x) => x.id === id);
    expect(damageTakenWithoutHp(shade() ?? heroCombatant("x", "x"))).toBe(0);
    expect(damageCombatant(c, id, 25, false)).toBe(15);
    expect(damageCombatant(c, id, 4, true)).toBe(4);
    expect(damageTakenWithoutHp(shade() ?? heroCombatant("x", "x"))).toBe(19);
    expect(shade()?.defeated).toBe(false);
    expect(statusWord(shade() ?? heroCombatant("x", "x"))).toBe("Hurt");
    healCombatant(c, id, 100);
    expect(damageTakenWithoutHp(shade() ?? heroCombatant("x", "x"))).toBe(0);
  });
});

describe("typed hero levels", () => {
  it("reports levels left out and more than 12 heroes", () => {
    expect(readHeroLevels("3, 3, 4")).toEqual({ levels: [3, 3, 4], ignored: [], tooMany: false });
    expect(readHeroLevels("3, 25, x, 2.5, 0")).toEqual({ levels: [3], ignored: ["25", "x", "2.5", "0"], tooMany: false });
    const many = readHeroLevels(Array.from({ length: 13 }, () => "2").join(","));
    expect(many.levels).toHaveLength(12);
    expect(many.tooMany).toBe(true);
    expect(readHeroLevels("  ")).toEqual({ levels: [], ignored: [], tooMany: false });
  });
});
