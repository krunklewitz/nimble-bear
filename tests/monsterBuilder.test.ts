// GMG monster builders (Lab, user request 2026-12-11). Numbers checked against NimbleGMG3.0.pdf page images: Monster
// Builder PDF 14 (printed 26), Legendary Monster Builder PDF 21 (printed 40, worked examples printed 41).
import { describe, expect, it } from "vitest";
import { MonsterSchema, type Monster } from "../src/rules/persistence/campaign";
import { findDice } from "../src/rules/monsterRolls";
import { BUILDER_TABLE, FLAVOR_ABILITIES, LEGENDARY_TABLE, buildMonster, builderRow, diceAverage, diceFor, keptAbilities, legendaryRow, rediceAttack, startFrom, type BuildInput } from "../src/rules/monsterBuilder";

const input = (patch: Partial<BuildInput>): BuildInput => ({
  kind: "monster", name: "Test Brute", size: "medium", type: "", level: "5", armor: "none", attacks: 1, attackName: "Slam", reach: "", die: "book",
  noAbilityBoost: "hp", smallName: "", bigName: "", bloodied: "", lastStand: "", speed: "6", ...patch,
});

describe("Monster Builder table (GMG printed 26)", () => {
  it("has every level from 1/3 to 20, with HP and damage rising", () => {
    expect(BUILDER_TABLE.map((r) => r.level)).toEqual(["1/3", "1/2", ...Array.from({ length: 20 }, (_, i) => String(i + 1))]);
    for (let i = 1; i < BUILDER_TABLE.length; i++) {
      const [a, b] = [BUILDER_TABLE[i - 1], BUILDER_TABLE[i]];
      expect(b?.hp.none).toBeGreaterThan(a?.hp.none ?? 0);
      expect(b?.damage[0]).toBeGreaterThan(a?.damage[0] ?? 0);
    }
  });

  it("matches the printed rows (spot checks)", () => {
    expect(builderRow("1/3")).toMatchObject({ hp: { none: 10 }, damage: [2.5], saveDc: 10, cr: "1/8", canCrit: false });
    expect(builderRow("5")).toMatchObject({ hp: { none: 64, medium: 49, heavy: 30 }, damage: [20, 9, 5], dice: ["1d10+15", "1d6+6", "1d8"], saveDc: 13, cr: "2" });
    expect(builderRow("10")).toMatchObject({ hp: { none: 126, medium: 107, heavy: 88 }, damage: [37, 16, 9], saveDc: 14, cr: "5" });
    expect(builderRow("20")).toMatchObject({ hp: { none: 292, medium: 266, heavy: 199 }, damage: [68, 30, 18], dice: ["2d10+60", "1d20+20", "1d12+12"], saveDc: 18, cr: "14" });
  });

  it("the sample dice average close to each attack's damage", () => {
    for (const r of BUILDER_TABLE) {
      r.dice.forEach((d, i) => {
        if (!d) return;
        const perAttack = r.damage[i] ?? 0;
        const avg = diceAverage(d.split(" or ")[0] ?? "");
        expect(Math.abs(avg - perAttack), `level ${r.level}, ${i + 1} attacks: ${d}`).toBeLessThanOrEqual(Math.max(2, perAttack * 0.2));
      });
    }
  });
});

describe("Legendary Monster Builder (GMG printed 40)", () => {
  it("matches the book's worked examples", () => {
    // Pudge, level 2: 28/hero, 7/hero Last Stand.
    expect(legendaryRow(2).hp.none).toEqual([28, 7]);
    // Level 10, 4 heroes: 344 HP, 132 Last Stand; heavily armored 256 and 80.
    const r = legendaryRow(10);
    expect(r.hp.none[0] * 4).toBe(344);
    expect(r.hp.none[1] * 4).toBe(132);
    expect((r.hp.heavy?.[0] ?? 0) * 4).toBe(256);
    expect((r.hp.heavy?.[1] ?? 0) * 4).toBe(80);
    expect(LEGENDARY_TABLE).toHaveLength(20);
  });

  it("builds a legendary monster with HP per hero and two actions the roller can roll", () => {
    const { monster, warnings } = buildMonster(input({ kind: "legendary", level: "10", armor: "heavy", smallName: "Tail Swipe", bigName: "Crushing Bite", bloodied: "Its attacks roll d12s.", lastStand: "It moves and bites every turn." }));
    expect(warnings).toEqual([]);
    expect(monster).toMatchObject({ legendary: "Legendary", hpPerHero: 64, lastStandHpPerHero: 20, armor: "heavy", level: "10" });
    expect(MonsterSchema.safeParse({ ...monster, id: "m1" }).success).toBe(true);
    const [small, big] = monster.abilities;
    expect(findDice(small?.text ?? "", small?.name)[0]?.attack).toBe(true);
    expect(findDice(big?.text ?? "", big?.name)[0]?.attack).toBe(true);
    expect(monster.abilities.map((a) => a.name)).toEqual(["Tail Swipe", "Crushing Bite", "Bloodied", "Last Stand"]);
  });

  it("warns about armor the book marks as harder", () => {
    expect(buildMonster(input({ kind: "legendary", level: "7", armor: "heavy" })).warnings.join()).toMatch(/more challenging/);
  });
});

describe("building a monster", () => {
  it("a level 5 monster with the book's dice: 64 HP, 1d10+15, and it saves", () => {
    const { monster } = buildMonster(input({ ability: FLAVOR_ABILITIES[2]?.[0] }));
    expect(monster.hp).toBe(64);
    expect(monster.abilities[0]).toEqual({ name: "Slam", text: "1d10+15." });
    expect(monster.abilities[1]?.name).toBe("Brawler");
    expect(MonsterSchema.safeParse({ ...monster, id: "m1" }).success).toBe(true);
    const d = findDice(monster.abilities[0]?.text ?? "", monster.abilities[0]?.name)[0];
    expect(d).toMatchObject({ attack: true, canCrit: true, canMiss: true, repeat: 1 });
  });

  it("with no ability, HP or damage goes up one step", () => {
    expect(buildMonster(input({ noAbilityBoost: "hp" })).monster.hp).toBe(75);
    const dmg = buildMonster(input({ noAbilityBoost: "damage" })).monster;
    expect(dmg.hp).toBe(64);
    expect(dmg.abilities[0]?.text).toBe("1d8+20.");
  });

  it("mix and match: a level 5 glass cannon with level 3 HP and level 7 damage (the GMG's example)", () => {
    const { monster } = buildMonster(input({ hpLevel: "3", damageLevel: "7", ability: FLAVOR_ABILITIES[0]?.[0] }));
    expect(monster.hp).toBe(41);
    expect(monster.abilities[0]?.text).toBe("1d12+20.");
    expect(monster.level).toBe("5");
  });

  it("several attacks repeat, and the roller sees the repeat", () => {
    const { monster } = buildMonster(input({ attacks: 3, reach: "Reach 2", ability: FLAVOR_ABILITIES[0]?.[0] }));
    // Level 5 with 3 attacks: 5 damage each, sample 1d8.
    expect(monster.abilities[0]).toEqual({ name: "Slam (3×)", text: "(Reach 2) 1d8." });
    expect(findDice(monster.abilities[0]?.text ?? "", monster.abilities[0]?.name)[0]?.repeat).toBe(3);
  });

  it("asking for more attacks than the table has falls back, with a warning", () => {
    const r = buildMonster(input({ level: "2", attacks: 3, ability: FLAVOR_ABILITIES[0]?.[0] }));
    expect(r.monster.abilities[0]?.name).toBe("Slam (2×)");
    expect(r.warnings.join()).toMatch(/2 used/);
  });

  it("a chosen die size keeps each attack's damage", () => {
    for (const sides of [4, 6, 8, 10, 12, 20]) {
      for (const r of BUILDER_TABLE) {
        const d = diceFor(r.damage[0], sides);
        expect(Math.abs(d.average - r.damage[0]), `d${sides} at ${r.level}: ${d.text}`).toBeLessThanOrEqual(Math.max(1.5, r.damage[0] * 0.1));
      }
    }
  });

  it("levels 1/3 and 1/2 can't crit", () => {
    const { monster } = buildMonster(input({ level: "1/2", ability: FLAVOR_ABILITIES[0]?.[0] }));
    expect(monster.abilities[0]?.text).toBe("1d6+1. Can't crit.");
    expect(findDice(monster.abilities[0]?.text ?? "")[0]?.canCrit).toBe(false);
  });

  it("warns about armor too early", () => {
    expect(buildMonster(input({ level: "2", armor: "medium" })).warnings.join()).toMatch(/Not recommended/);
    expect(buildMonster(input({ level: "5", armor: "heavy" })).warnings.join()).toMatch(/Not recommended/);
    expect(buildMonster(input({ level: "9", armor: "heavy" })).warnings).toEqual([]);
  });

  it("a minion: no HP, one die, can't crit", () => {
    const { monster } = buildMonster(input({ kind: "minion", level: "1", die: 6, ability: FLAVOR_ABILITIES[14]?.[1] }));
    expect(monster.minion).toBe(true);
    expect(monster.hp).toBeUndefined();
    expect(monster.abilities[0]?.text).toBe("1d6. Can't crit.");
    expect(MonsterSchema.safeParse({ ...monster, id: "m1" }).success).toBe(true);
  });

  it("the flavor table has 20 rows of two abilities", () => {
    expect(FLAVOR_ABILITIES).toHaveLength(20);
    for (const [a, b] of FLAVOR_ABILITIES) expect(a.name && a.text && b.name && b.text).toBeTruthy();
  });
});

describe("building from an existing monster (user request 2026-12-11)", () => {
  // Made up, shaped like a book monster: a "Choose 1" list of attacks and a Bloodied line.
  const beast: Monster = {
    id: "monster.t1",
    name: "Test Snow Beast",
    level: "6",
    minion: false,
    armor: "none",
    size: "large",
    speed: "8",
    hp: 99,
    notes: "Test lore.",
    group: "Test Peaks",
    abilities: [
      { name: "Choose 1", text: "" },
      { name: "• Cold Breath", text: "(1 use, Cone 4) 3d10, Slowed." },
      { name: "• Claws (2x)", text: "(Reach 2) 1d10+5." },
      { name: "Thick Fur", text: "Resists cold." },
      { name: "BLOODIED", text: "It roars." },
    ],
  };

  it("fills the answers from the monster and offers its dice abilities for replacement", () => {
    const sp = startFrom(beast);
    expect(sp.input).toMatchObject({ kind: "monster", name: "Test Snow Beast", size: "large", speed: "8", level: "6", attackName: "Claws", attacks: 2, reach: "Reach 2", bloodied: "It roars.", basedOn: "Test Snow Beast" });
    expect(sp.abilities.map((a) => [a.name, a.keep])).toEqual([
      ["Choose 1", true],
      ["• Cold Breath", false],
      ["• Claws (2x)", false],
      ["Thick Fur", true],
    ]);
    // A heading with nothing kept under it goes.
    expect(keptAbilities(sp.abilities)).toEqual([{ name: "Thick Fur", text: "Resists cold." }]);
    expect(keptAbilities(sp.abilities.map((a) => (a.name.includes("Claws") ? { ...a, keep: true } : a))).map((a) => a.name)).toEqual(["Choose 1", "• Claws (2x)", "Thick Fur"]);
  });

  it("makes it legendary: per-hero HP, its own Bloodied, kept abilities, and no +1 step for having none", () => {
    const sp = startFrom(beast);
    const out = buildMonster({ ...(sp.input as BuildInput), kind: "legendary", level: "6", die: "book", noAbilityBoost: "hp", attacks: 1, smallName: "Pounce", bigName: "Claws", lastStand: "", keep: keptAbilities(sp.abilities) });
    expect(out.monster).toMatchObject({ legendary: "Legendary", level: "6", hpPerHero: legendaryRow(6).hp.none?.[0], size: "large", source: "Monster Builder (GMG p.26), from Test Snow Beast", group: "Test Peaks" });
    expect(out.monster.notes).toMatch(/^Test lore\.\n\nKept as written from Test Snow Beast/);
    expect(out.monster.abilities.map((a) => a.name)).toEqual(["Pounce", "Claws", "Thick Fur", "Bloodied"]);
    expect(() => MonsterSchema.parse({ ...out.monster, id: "x" })).not.toThrow();
    const normal = buildMonster({ ...(sp.input as BuildInput), die: "book", noAbilityBoost: "hp", smallName: "", bigName: "", lastStand: "", keep: keptAbilities(sp.abilities) });
    expect(normal.monster.hp).toBe(builderRow("6").hp.none);
  });

  it("legendary: kept attacks become its small and big actions, re-diced to the table, effects kept (GMG p.40-41)", () => {
    const sp = startFrom(beast);
    const roles = sp.abilities.map((a) => (a.name.includes("Claws") ? { ...a, keep: true, role: "small" as const } : a.name.includes("Breath") ? { ...a, keep: true, role: "big" as const } : a));
    const keep = keptAbilities(roles, true);
    // The "Choose 1" heading goes: nothing stays listed under it.
    expect(keep.map((k) => [k.name, k.role])).toEqual([
      ["• Cold Breath", "big"],
      ["• Claws (2x)", "small"],
      ["Thick Fur", undefined],
    ]);
    const out = buildMonster({ ...(sp.input as BuildInput), kind: "legendary", level: "6", die: "book", noAbilityBoost: "hp", smallName: "", bigName: "", lastStand: "", keep, breatheIn: true });
    const row = legendaryRow(6);
    const [small, big, ...rest] = out.monster.abilities;
    // Claws (2x): two hits sharing the small damage, d10s kept; it moves first.
    expect(small?.name).toBe("Claws (2x)");
    expect(small?.text).toMatch(/^Move 8, then \(Reach 2\) 1d10\+\d+\.$/);
    expect(Math.abs(2 * diceAverage(/1d10\+\d+/.exec(small?.text ?? "")?.[0] ?? "") - row.small)).toBeLessThanOrEqual(2);
    // Cold Breath: the big damage on d10s, still 1 use, still a cone, still Slowed.
    expect(big?.name).toBe("Cold Breath");
    expect(big?.text).toMatch(/^\(1 use, Cone 4\) \d*d10(\+\d+)?, Slowed\.$/);
    expect(Math.abs(diceAverage(/\d*d10(\+\d+)?/.exec(big?.text ?? "")?.[0] ?? "") - row.big)).toBeLessThanOrEqual(3);
    expect(rest.map((a) => a.name)).toEqual(["Thick Fur", "Wind Up / Breathe In", "Bloodied"]);
    expect(() => MonsterSchema.parse({ ...out.monster, id: "x" })).not.toThrow();
    for (const a of out.monster.abilities) expect(findDice(a.text, a.name).length).toBeLessThanOrEqual(1);
  });

  it("re-dicing keeps the die size and leaves text without dice alone", () => {
    expect(rediceAttack({ name: "Bite", text: "(Reach 2) 1d6+1, Grappled." }, 21)?.text).toBe("(Reach 2) 1d6+18, Grappled.");
    // Its number of dice stays: 2d10 for 21 is 2d10+10; 3d10 for 13 drops to 2d10+2.
    expect(rediceAttack({ name: "Skewer", text: "(Range 8) 2d10, Prone." }, 21)?.dice).toBe("2d10+10");
    expect(rediceAttack({ name: "Breath", text: "3d10." }, 13)?.dice).toBe("2d10+2");
    expect(rediceAttack({ name: "Claws (2x)", text: "1d10+5." }, 13)?.dice).toBe("1d10+2");
    expect(rediceAttack({ name: "Gaze", text: "30 damage – WIL save." }, 21)).toBeUndefined();
  });
});
