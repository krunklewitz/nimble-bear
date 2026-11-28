// Dice in monster ability text become roll buttons. Made-up text only (no book data in tests).
import { describe, expect, it } from "vitest";
import { scriptedRng } from "../../src/rules/dice";
import { describeMonsterRoll, findDice, rollMonster, splitDice } from "../../src/rules/monsterRolls";

describe("finding dice in ability text", () => {
  it("finds an attack's damage with its modifier, and keeps the text around it", () => {
    const parts = splitDice("(Reach 2) 2d6+3, Prone.");
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe("(Reach 2) ");
    expect(parts[1]).toMatchObject({ text: "2d6+3", spec: { groups: [{ count: 2, sides: 6, tens: false }], flat: 3 }, attack: true, canMiss: true, canCrit: true, repeat: 1 });
    expect(parts[2]).toBe(", Prone.");
  });

  it("reads repeats, can't crit and vicious", () => {
    expect(findDice("(3×) 1d4+1. Can't crit.")[0]).toMatchObject({ repeat: 3, canCrit: false, canMiss: true });
    expect(findDice("(2x) 1d8, Vicious.")[0]).toMatchObject({ repeat: 2, vicious: true });
  });

  it("treats saves, areas and other effects as plain dice", () => {
    expect(findDice("DC 12 DEX save or 2d8 damage.")[0]?.attack).toBe(false);
    expect(findDice("(Reach 3, AoE) 1d10+2.")[0]?.attack).toBe(false);
    expect(findDice("Creatures who touch it suffer 1d6 damage.")[0]?.attack).toBe(false);
    expect(findDice("Summon 2 minions (size:d6).")[0]?.attack).toBe(false);
    expect(findDice("Move 4, then attacks for 1d6+2.")[0]?.attack).toBe(true);
  });

  it("reads d66 as tens and ones, and ignores words like d8s", () => {
    expect(findDice("d66 damage.")[0]).toMatchObject({ spec: { groups: [{ count: 1, sides: 6, tens: true }] }, attack: false });
    expect(findDice("Roll d8s instead of d6s.")).toEqual([]);
    expect(findDice("Stab 1d6 (or 2d4).").map((d) => d.text)).toEqual(["1d6", "2d4"]);
  });
});

describe("rolling monster dice", () => {
  const spec = { groups: [{ count: 2, sides: 6, tens: false }], flat: 2 };
  it("an attack misses on a 1 and crits on max", () => {
    expect(rollMonster({ spec, times: 1, attack: true, canMiss: true, canCrit: true, vicious: false, advantage: 0 }, scriptedRng([1, 5]))[0]).toMatchObject({ miss: true, total: 0 });
    expect(rollMonster({ spec, times: 1, attack: true, canMiss: true, canCrit: true, vicious: false, advantage: 0 }, scriptedRng([6, 3, 2]))[0]).toMatchObject({ crit: true, total: 13 });
  });

  it("plain dice never miss or crit; repeats roll separately", () => {
    const rolls = rollMonster({ spec, times: 2, attack: false, canMiss: true, canCrit: true, vicious: false, advantage: 0 }, scriptedRng([1, 1, 6, 6]));
    expect(rolls.map((r) => r.total)).toEqual([4, 14]);
    const d = describeMonsterRoll({ spec, times: 2, attack: false, canMiss: true, canCrit: true, vicious: false, advantage: 0 }, rolls);
    expect(d.total).toBe(18);
    expect(d.summary).toBe("2× 2d6+2 → 4, 14 (total 18)");
  });
});

describe("minion attacks (GMG p.6)", () => {
  it("roll one die each, add them up, ignoring 1s", async () => {
    const { rollMinions, describeMinionRoll } = await import("../../src/rules/monsterRolls");
    const spec = { groups: [{ count: 1, sides: 6, tens: false }], flat: 0 };
    const r = rollMinions(spec, 5, scriptedRng([1, 6, 3, 1, 4]));
    expect(r).toMatchObject({ hits: 3, total: 13 });
    expect(describeMinionRoll(spec, r).summary).toBe("5×d6 minions → 13");
    expect(rollMinions(spec, 2, scriptedRng([1, 1])).total).toBe(0);
  });
});

describe("found while testing 25 monsters", () => {
  it("reads a repeat from the ability name", () => {
    expect(findDice("1d6+2. OR:", "Claws (2×)")[0]?.repeat).toBe(2);
    expect(findDice("1d6+2, then 1d4.", "Claws (2x)").map((d) => d.repeat)).toEqual([2, 1]);
  });
  it("a minion's die size isn't a roll to hit; a save in the same sentence makes it plain", () => {
    expect(findDice("Summon 10 tiny d4 minions.")[0]?.attack).toBe(false);
    expect(findDice("2d20+10 damage, half on STR save.")[0]?.attack).toBe(false);
    expect(findDice("2d6. On damage, DC 12 STR save or Prone.")[0]?.attack).toBe(true);
  });
});

describe("found while testing goblins, bandits and orcs", () => {
  it("a Bloodied damage boost is still an attack roll", () => {
    expect(findDice("At 45 HP, the boss's damage increases to 2d8+2.")[0]?.attack).toBe(true);
  });
});
