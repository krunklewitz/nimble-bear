// Rolls worked out from dice thrown in a 3D tray (made-up rolls, no book data).
import { describe, expect, it } from "vitest";
import { groupDice, rollWithThrownDice, type DiceGroup } from "../src/app/physicalDice";
import { rollMonster } from "../src/rules/monsterRolls";
import { resolveAttack, rollAttackDice, rollD20, scriptedRng } from "../src/rules/dice";
import { valuesFrom, notationFor } from "../src/platform/dicePlus";

/** A pretend tray that throws the given values, one list per throw (by size, in order). */
function tray(throws: number[][]) {
  const asked: DiceGroup[][] = [];
  const fn = async (groups: DiceGroup[]) => {
    asked.push(groups);
    const vals = [...(throws.shift() ?? [])];
    return groups.map((g) => vals.splice(0, g.count));
  };
  return { fn, asked };
}
const noFallback = () => {
  throw new Error("should not fall back");
};

describe("rolling with dice from a 3D tray", () => {
  const spec = { groups: [{ count: 2, sides: 6, tens: false }], flat: 2 };
  const attack = { spec, times: 1, attack: true, canMiss: true, canCrit: true, vicious: false, advantage: 0 };

  it("throws all the dice a roll needs at once and uses their values", async () => {
    const t = tray([[3, 5]]);
    const { result, throws } = await rollWithThrownDice((rng) => rollMonster(attack, rng), t.fn, noFallback);
    expect(t.asked).toEqual([[{ sides: 6, count: 2 }]]);
    expect(throws).toBe(1);
    expect(result[0]).toMatchObject({ total: 10, miss: false, crit: false });
  });

  it("advantage throws the extra die too, and drops the lowest", async () => {
    const t = tray([[2, 5, 4]]);
    const { result } = await rollWithThrownDice((rng) => rollMonster({ ...attack, advantage: 1 }, rng), t.fn, noFallback);
    expect(t.asked[0]).toEqual([{ sides: 6, count: 3 }]);
    expect(result[0]?.total).toBe(11);
  });

  it("a crit throws its exploding dice afterwards, one throw each", async () => {
    const t = tray([[6, 3], [6], [2]]);
    const { result, throws } = await rollWithThrownDice((rng) => rollMonster(attack, rng), t.fn, noFallback);
    expect(throws).toBe(3);
    expect(t.asked.slice(1)).toEqual([[{ sides: 6, count: 1 }], [{ sides: 6, count: 1 }]]);
    expect(result[0]).toMatchObject({ crit: true, explosions: 2, total: 6 + 3 + 6 + 2 + 2 });
  });

  it("a crit's extra dice (crit die, Vicious, bonus dice) go in one throw", async () => {
    const input = { dice: { groups: [{ count: 1, sides: 6, tens: false }], flat: 0 }, advantage: 0, canMiss: true, canCrit: true, vicious: true, bonus: [{ label: "Sneak Attack", spec: { groups: [{ count: 2, sides: 8, tens: false }], flat: 0 }, onCrit: true }] };
    const t = tray([[6], [3, 4, 7, 5]]);
    const { result, throws } = await rollWithThrownDice((rng) => resolveAttack(rollAttackDice(input, rng), input, rng), t.fn, noFallback);
    expect(throws).toBe(2);
    expect(t.asked[1]).toEqual([{ sides: 6, count: 2 }, { sides: 8, count: 2 }]);
    expect(result).toMatchObject({ crit: true, total: 6 + 3 + 4 + 7 + 5 });
  });

  it("with no follow-up throws allowed, a crit's extra dice are rolled in the app", async () => {
    const t = tray([[6, 3]]);
    const { result, throws } = await rollWithThrownDice((rng) => rollMonster(attack, rng), t.fn, scriptedRng([2]), 0);
    expect(throws).toBe(1);
    expect(result[0]).toMatchObject({ crit: true, total: 6 + 3 + 2 + 2 });
  });

  it("a 1 on the Primary Die is a miss", async () => {
    const { result } = await rollWithThrownDice((rng) => rollMonster(attack, rng), tray([[1, 6]]).fn, noFallback);
    expect(result[0]).toMatchObject({ miss: true, total: 0 });
  });

  it("d20 rolls and mixed dice sizes", async () => {
    const { result } = await rollWithThrownDice((rng) => rollD20({ modifier: 3, advantage: 1, parts: [] }, rng), tray([[7, 15]]).fn, noFallback);
    expect(result.total).toBe(18);
    expect(groupDice([8, 6, 8, 20])).toEqual([{ sides: 8, count: 2 }, { sides: 6, count: 1 }, { sides: 20, count: 1 }]);
  });

  it("gives up on throwing after too many explosions and rolls the rest in the app", async () => {
    const t = tray([[6, 1], [6], [6]]);
    const { result } = await rollWithThrownDice((rng) => rollMonster(attack, rng), t.fn, scriptedRng([6, 3]), 2);
    expect(result[0]?.explosions).toBe(4);
  });

  it("refuses dice that don't fit what was asked", async () => {
    await expect(rollWithThrownDice((rng) => rollMonster(attack, rng), tray([[9, 2]]).fn, noFallback)).rejects.toThrow();
  });
});

describe("Dice+ messages", () => {
  it("writes notation and reads values back by group", () => {
    const groups = [{ sides: 6, count: 2 }, { sides: 8, count: 1 }];
    expect(notationFor(groups)).toBe("2d6+1d8");
    // A label names the roll in Dice+'s results; characters that would end it early become spaces.
    expect(notationFor(groups, "Vex: Dagger")).toBe("2d6+1d8 #Vex: Dagger");
    expect(notationFor(groups, "Ogre (Bash) 1d8+2, #2")).toBe("2d6+1d8 #Ogre Bash 1d8 2 2");
    expect(notationFor(groups, "  ")).toBe("2d6+1d8");
    expect(valuesFrom(groups, [{ diceType: "d6", dice: [{ value: 4 }, { value: 1 }] }, { diceType: "d8", dice: [{ value: 8 }] }])).toEqual([[4, 1], [8]]);
    expect(() => valuesFrom(groups, [{ diceType: "d6", dice: [{ value: 4 }] }])).toThrow();
    expect(() => valuesFrom(groups, [{ diceType: "d6", dice: [{ value: 4 }, { value: 7 }] }, { diceType: "d8", dice: [{ value: 8 }] }])).toThrow();
  });
});
