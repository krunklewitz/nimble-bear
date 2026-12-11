// Hexbinder Afflictions listed on the Combat tab (user request 2026-12-10; Hexbinder3.0.pdf PDF 4, printed 6).
import { describe, expect, it } from "vitest";
import { getContent } from "../../src/data/content";
import { derive } from "../../src/rules/derive";
import { combatReferences } from "../../src/rules/play";
import { heroes } from "../helpers/heroes";

describe("combatReferences", () => {
  it("a level 1 Hexbinder gets Afflictions with Withered and Frenzied, and the rule with their INT", () => {
    const content = getContent();
    const hero = heroes("class.hexbinder", 1, 1)[0];
    if (!hero) throw new Error("no hero");
    const sheet = derive(content, hero);
    const refs = combatReferences(sheet);
    expect(refs.map((r) => r.title)).toEqual(["Afflictions"]);
    expect(refs[0]?.features.map((f) => f.def.name)).toEqual(["Frenzied", "Withered"]);
    expect(refs[0]?.rule).toContain(`INT (${sheet.stats.INT >= 0 ? "+" : ""}${sheet.stats.INT})`);
  });

  it("chosen Afflictions join the list as the Hexbinder levels up", () => {
    const content = getContent();
    const hero = heroes("class.hexbinder", 1, 7)[0];
    if (!hero) throw new Error("no hero");
    expect(combatReferences(derive(content, hero))[0]?.features).toHaveLength(4);
  });

  it("other classes have none", () => {
    const content = getContent();
    for (const cls of ["class.cheat", "class.shepherd", "class.zephyr"]) {
      const hero = heroes(cls, 1, 20)[0];
      if (!hero) throw new Error("no hero");
      expect(combatReferences(derive(content, hero))).toEqual([]);
    }
  });
});
