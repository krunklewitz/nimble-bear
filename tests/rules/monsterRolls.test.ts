// Dice in monster ability text become roll buttons. Made-up text only (no book data in tests).
import { describe, expect, it } from "vitest";
import { scriptedRng } from "../../src/rules/dice";
import { describeMonsterRoll, findDice, ownRollRules, rollMonster, splitDice } from "../../src/rules/monsterRolls";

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
    // A minion's die size isn't a roll at all.
    expect(findDice("Summon 2 minions (size:d6).")).toEqual([]);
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
    expect(findDice("Summon 10 tiny d4 minions.")).toEqual([]);
    expect(findDice("2d20+10 damage, half on STR save.")[0]?.attack).toBe(false);
    expect(findDice("2d6. On damage, DC 12 STR save or Prone.")[0]?.attack).toBe(true);
  });
});

describe("found while testing goblins, bandits and orcs", () => {
  it("a Bloodied damage boost is still an attack roll", () => {
    expect(findDice("At 45 HP, the boss's damage increases to 2d8+2.")[0]?.attack).toBe(true);
  });
});

describe("found by the audit", () => {
  it("cones and lines are areas (Core p.10, p.55): no miss or crit, unless the text says it can crit", () => {
    expect(findDice("(Cone 3) 2d8+4, Slowed.")[0]?.attack).toBe(false);
    expect(findDice("(1 use, Line 8) 3d6.")[0]?.attack).toBe(false);
    expect(findDice("(Line6) 3d6.")[0]?.attack).toBe(false);
    expect(findDice("4d10.", "Frost Spit (1 use, Cone 4)")[0]?.attack).toBe(false);
    expect(findDice("(Cone 2) 2d6+1, this attack can crit.")[0]).toMatchObject({ attack: true, canMiss: false, canCrit: true });
    // Still attacks: a reach and a line of text about something else.
    expect(findDice("(Reach 2) 1d8+2. Moves in a line afterwards.")[0]?.attack).toBe(true);
  });

  it("a save to Interpose or escape doesn't make an attack plain; a save against the damage does", () => {
    expect(findDice("1d8+4 (Req: DC 11 WIL save to Interpose). On damage, Dazed.")[0]?.attack).toBe(true);
    expect(findDice("(Reach 6) 1d6 cold damage, marked: DC 12 WIL save required to Help you.")[0]?.attack).toBe(true);
    expect(findDice("(Reach 4) 2d6 damage, DEX save for half.")[0]?.attack).toBe(false);
    expect(findDice("1d12, DC 13 STR save or Prone.")[0]?.attack).toBe(false);
  });

  it("reads repeats in a list with other notes, in the name and in the text", () => {
    expect(findDice("1d8+3.", "Punch (2x, Reach 2)")[0]?.repeat).toBe(2);
    expect(findDice("(Reach 2, 3×) 2d6.")[0]?.repeat).toBe(3);
    expect(findDice("Move 3, attack (2x) for 1d12.")[0]).toMatchObject({ repeat: 2, attack: true });
    // An area's size isn't a repeat; a repeat doesn't carry to the next dice in the sentence.
    expect(findDice("(Line 2×5, AoE) 2d6.")[0]?.repeat).toBe(1);
    expect(findDice("(2×) 1d6, then 1d4.").map((d) => d.repeat)).toEqual([2, 1]);
  });

  it("on-death bursts and damage to everyone around are areas", () => {
    expect(findDice("On death, (Reach 2) 3d6 acid.")[0]?.attack).toBe(false);
    expect(findDice("(Reach 1) 2d6 poison.", "On Death")[0]?.attack).toBe(false);
    expect(findDice("Sweep 2d8 to all enemies within Reach 2.")[0]?.attack).toBe(false);
    expect(findDice("1d6 damage to ALL in Reach 1.")[0]?.attack).toBe(false);
    expect(findDice("Roll forward 6, 1d10 to each creature you move through.")[0]?.attack).toBe(false);
  });

  it("dice that aren't damage, and bonus dice, are plain", () => {
    expect(findDice("(Reach 6) Push a target 1d6 spaces.")[0]?.attack).toBe(false);
    expect(findDice("Gain 1d4 rat minions.")[0]?.attack).toBe(false);
    expect(findDice("Gain +2 to its save DC and +1d8 damage.")[0]?.attack).toBe(false);
    expect(findDice("(Reach 4) 1d12+5 damage. +1d12 if the target is Prone.").map((d) => d.attack)).toEqual([true, false]);
  });

  it("minion die sizes in summon text get no button", () => {
    expect(findDice("Summon 3 bug minions (d6) next to you.")).toEqual([]);
    expect(findDice("Call 1 hound minion (d8, speed 8).")).toEqual([]);
    expect(findDice("Summon 2 pests/hero (size: d4; they act last).")).toEqual([]);
    expect(findDice("Summon 2 pests (minion size:d6).")).toEqual([]);
  });

  it("finds the monster's own miss and crit rules, not rules for attacks against it", () => {
    const rules = ownRollRules([
      { name: "Clumsy", text: "Your attacks miss on 4." },
      { name: "Twins", text: "Gremlins miss on 3 or less, then gain advantage." },
      { name: "Bully", text: "Crits on 6+ vs Prone creatures." },
      { name: "Dodgy", text: "Attackers have disadvantage and miss on 2 or less." },
      { name: "Bite", text: "1d6. Can't crit." },
    ]);
    expect(rules).toEqual(["Clumsy: Your attacks miss on 4.", "Twins: Gremlins miss on 3 or less, then gain advantage.", "Bully: Crits on 6+ vs Prone creatures."]);
  });
});

describe("d44 / d66 / d88 with advantage (GMG p.26)", () => {
  const spec = { groups: [{ count: 1, sides: 4, tens: true }], flat: 0 };
  it("rolls 1 extra die and drops the lowest; the leftmost kept die is the tens", () => {
    // GMG's example: 2, 3 and 4 deal 34.
    const [r] = rollMonster({ spec, times: 1, attack: false, canMiss: true, canCrit: true, vicious: false, advantage: 1 }, scriptedRng([2, 3, 4]));
    expect(r).toMatchObject({ total: 34, miss: false, crit: false });
    expect(r?.dice.map((d) => d.kept)).toEqual([false, true, true]);
  });
  it("disadvantage drops the highest; a 1 doesn't miss and a max doesn't crit", () => {
    expect(rollMonster({ spec, times: 1, attack: false, canMiss: true, canCrit: true, vicious: false, advantage: -1 }, scriptedRng([4, 1, 3]))[0]).toMatchObject({ total: 13, miss: false });
    expect(rollMonster({ spec, times: 1, attack: false, canMiss: true, canCrit: true, vicious: false, advantage: 0 }, scriptedRng([4, 4]))[0]).toMatchObject({ total: 44, crit: false });
  });
});

describe("found by checking every monster button (v0.7.8)", () => {
  const one = (text: string, name = "") => findDice(text, name)[0];
  it("'your attacks can't miss' after a hit is a later state, not this roll", () => {
    expect(one("1d4+2. Can't crit. On hit, Latched: Riding; your attacks can't miss.")).toMatchObject({ attack: true, canMiss: true, canCrit: false });
    expect(one("1d12+10. On hit: Latched. You follow it. Your attacks can't miss.")).toMatchObject({ attack: true, canMiss: true, canCrit: true });
    // A rule after an "On damage" sentence still counts.
    expect(one("1d4+2. On damage, Grapple (escape DC 10). Can't crit.")).toMatchObject({ canMiss: true, canCrit: false });
  });
  it("a conditional 'can't miss if…' is left to the GM", () => {
    expect(one("(Range 8) 1d4+5. Can't miss if an ally is next to your target.")).toMatchObject({ attack: true, canMiss: true });
  });
  it("'deal … damage. On hit, …' is rolled to hit", () => {
    expect(one("Move 10. Deal 1d4+20 damage to up to 2 targets along the path. On hit, Prone.")).toMatchObject({ attack: true, canMiss: true });
  });
  it("damage to any enemies, to allies around, or to whatever it walks over is plain", () => {
    expect(one("2d20 damage to any enemies within Reach 2 of your move.")?.attack).toBe(false);
    expect(one("Teleport up to 6 away, then (Reach 2) 3d6 damage to allies.")?.attack).toBe(false);
    expect(one("It drips acid, dealing 1d6 damage to any creature it walks over.")?.attack).toBe(false);
  });
});
