import { describe, expect, it } from "vitest";
import { difficultyOf, encounterCost, encounterWarnings, legendaryCheck, monsterBudget, parseLevel, suggestedMinionDice } from "../../src/rules/encounter";

describe("encounter budget (GMG p.22–23)", () => {
  it("the budget is the heroes' total level (3 level 2 heroes → 6)", () => {
    expect(monsterBudget([2, 2, 2])).toBe(6);
  });

  it("the book's example: 6 level-4 griffons are Hard for 6 level 4, 4 level 6 or 3 level 8 heroes", () => {
    const flock = [{ level: "4", minion: false, count: 6 }];
    for (const party of [[4, 4, 4, 4, 4, 4], [6, 6, 6, 6], [8, 8, 8]]) {
      const r = difficultyOf(encounterCost(flock, party), monsterBudget(party));
      expect(r.difficulty.label).toBe("Hard");
      expect(r.percent).toBe(100);
    }
  });

  it("bands: 50% Easy, 75% Medium, 125% Deadly, 150% Very Deadly; under 50% still Easy", () => {
    expect(difficultyOf(4, 8).difficulty.label).toBe("Easy");
    expect(difficultyOf(6, 8).difficulty.label).toBe("Medium");
    expect(difficultyOf(10, 8).difficulty.label).toBe("Deadly");
    expect(difficultyOf(12, 8).difficulty.label).toBe("Very Deadly");
    expect(difficultyOf(1, 8).difficulty.label).toBe("Easy");
  });

  it("fractional levels: two level-1/2 goblins cost 1", () => {
    expect(parseLevel("1/2")).toBe(0.5);
    expect(parseLevel("1/3")).toBeCloseTo(1 / 3);
    expect(Number.isNaN(parseLevel("x"))).toBe(true);
    expect(encounterCost([{ level: "1/2", minion: false, count: 2 }], [1])).toBe(1);
  });

  it("minions: 2 per hero count as 1 monster of the heroes' level, 4 per hero as 2 (GMG p.23, RQ-030)", () => {
    const party = [3, 3, 3, 3];
    expect(encounterCost([{ level: "", minion: true, count: 8 }], party)).toBe(3);
    expect(encounterCost([{ level: "", minion: true, count: 16 }], party)).toBe(6);
    // The user's example: 4 level-4 heroes, 8 minions = one level-4 monster, ½ level each.
    expect(encounterCost([{ level: "", minion: true, count: 1 }], [4, 4, 4, 4])).toBe(0.5);
  });

  it("a minion costs less than the monster it's a weaker version of (user report)", () => {
    const party = [3, 3, 3, 3];
    expect(encounterCost([{ level: "", minion: true, count: 5 }], party)).toBeLessThan(encounterCost([{ level: "1/2", minion: false, count: 5 }], party));
  });

  it("warns outside 1–3 monsters per hero and about minion swarms", () => {
    expect(encounterWarnings([{ level: "1", minion: false, count: 13 }], 4)[0]).toMatch(/more than 3 per hero/);
    expect(encounterWarnings([{ level: "1", minion: false, count: 2 }], 4)[0]).toMatch(/outnumber/);
    // Armor Variety (GMG p.22): Medium Armor from level 3, Heavy from level 8.
    expect(encounterWarnings([{ level: "2", minion: false, count: 4, armor: "medium" }], 2, [2, 2]).join(" ")).toMatch(/Medium Armor/);
    expect(encounterWarnings([{ level: "3", minion: false, count: 4, armor: "medium" }], 2, [3, 3]).join(" ")).not.toMatch(/Armor/);
    expect(encounterWarnings([{ level: "6", minion: false, count: 4, armor: "heavy" }], 2, [7, 7]).join(" ")).toMatch(/Heavy Armor/);
    expect(encounterWarnings([{ level: "1", minion: false, count: 6 }], 4)).toEqual([]);
    expect(encounterWarnings([{ level: "", minion: true, count: 20 }], 4)[0]).toMatch(/MUCH more challenging/);
  });

  it("suggests minion dice by party level, including overlaps", () => {
    expect(suggestedMinionDice(1)).toEqual(["d4"]);
    expect(suggestedMinionDice(2)).toEqual(["d4", "d6"]);
    expect(suggestedMinionDice(10)).toEqual(["d8", "d10"]);
    expect(suggestedMinionDice(20)).toEqual(["d20"]);
  });
});

describe("legendary encounters (GMG p.40)", () => {
  it("a legendary monster is judged by level against the party, not counted in the budget", () => {
    const entries = [
      { level: "5", minion: false, count: 1, legendary: true },
      { level: "1", minion: false, count: 2 },
    ];
    expect(encounterCost(entries, [5, 5, 5, 5])).toBe(2);
    expect(legendaryCheck("5", [5, 5, 5, 5])?.verdict).toBe("a standard legendary fight");
    expect(legendaryCheck("4", [5, 5, 5])?.verdict).toBe("easier");
    expect(legendaryCheck("7", [5, 5])?.verdict).toBe("more challenging");
    expect(legendaryCheck("9", [5, 5])?.difference).toBe(4);
    expect(legendaryCheck("5", [])).toBeNull();
  });
});
