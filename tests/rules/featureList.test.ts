import { describe, expect, it } from "vitest";
import { getContent } from "../../src/data/content";
import { isBookkeeping } from "../../src/rules/combat";

// The Character tab's feature list is a reference for players: what the leveler already
// handled (stat increases, picks, spell tiers, number-only upgrades) is left out.
const feature = (classId: string, id: string) => {
  const f = getContent().classes.get(classId)?.features.find((x) => x.id === id);
  if (!f) throw new Error(`missing ${id}`);
  return f;
};

describe("isBookkeeping", () => {
  it.each([
    ["class.cheat", "feature.cheat.key-stat-increase-4"],
    ["class.cheat", "feature.cheat.secondary-stat-increase-5"],
    ["class.cheat", "feature.cheat.underhanded-ability-2"],
    ["class.cheat", "feature.cheat.subclass-7"],
    ["class.cheat", "feature.cheat.sneak-attack-2"],
    ["class.hexbinder", "feature.hexbinder.subclass"],
    ["class.shepherd", "feature.shepherd.tier-3-spells"],
  ])("%s %s is left out", (c, id) => {
    expect(isBookkeeping(feature(c, id))).toBe(true);
  });

  it.each([
    ["class.cheat", "feature.cheat.sneak-attack"],
    ["class.cheat", "feature.cheat.twist-the-blade"],
    ["class.hexbinder", "feature.hexbinder.consult-the-bones"],
    ["class.hexbinder", "feature.hexbinder.soothsayer"],
    ["class.hexbinder", "feature.hexbinder.diminution"],
  ])("%s %s is kept", (c, id) => {
    expect(isBookkeeping(feature(c, id))).toBe(false);
  });

  it("keeps anything done by hand", () => {
    for (const cls of getContent().classes.values()) {
      for (const f of cls.features.filter(isBookkeeping)) expect(f.id.match(/\.subclass(-\d+)?$/) || f.automation === "full").toBeTruthy();
    }
  });
});
