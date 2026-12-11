// Fixes from the Mage audit (2026-12-11): Surge mana spent first, Safe Rest ends combat-only resources, spells
// picked above your tier can't be cast yet, and cantrip/tiered spell picks work. Made-up heroes only.
import { describe, expect, it } from "vitest";
import { getContent } from "../src/data/content";
import { derive, spellHasTier } from "../src/rules/derive";
import type { Character } from "../src/rules/persistence/character";
import { checkUse, endCombat, payUse, safeRest, startCombat } from "../src/rules/play";
import { heroes } from "./helpers/heroes";

const content = getContent();
const mageAt = (level: number, sub?: string): Character => {
  const h = heroes("class.mage", 1, level).find((x) => !sub || derive(content, x).subclass?.id === sub);
  if (!h) throw new Error("no mage");
  return h;
};
const surge = "resource.mage.elemental-surge";

describe("Elemental Surge mana", () => {
  it("is spent before the Mana pool, and counts towards what you can afford", () => {
    const h = mageAt(5);
    let sheet = derive(content, h);
    startCombat(h, sheet, content.core, 15, 12);
    sheet = derive(content, h);
    const surgeMax = sheet.resources.find((r) => r.def.id === surge)?.max ?? 0;
    expect(h.play.resources[surge]?.current).toBe(surgeMax);
    const manaId = sheet.mana?.def.id ?? "";
    h.play.resources[manaId] = { current: 1 };
    const spell = { id: "test.spell", kind: "spell" as const, actions: 1, manaCost: surgeMax + 1 };
    expect(checkUse(h, sheet, spell).ok).toBe(true);
    payUse(h, sheet, spell);
    expect(h.play.resources[surge]?.current).toBe(0);
    expect(h.play.resources[manaId]?.current).toBe(0);
  });

  it("is gone after a Safe Rest that ends a fight, and after End combat", () => {
    const h = mageAt(5);
    const sheet = derive(content, h);
    startCombat(h, sheet, content.core, 15, 12);
    safeRest(h, derive(content, h));
    expect(h.play.resources[surge]?.current).toBe(0);
    startCombat(h, sheet, content.core, 15, 12);
    endCombat(h, derive(content, h));
    expect(h.play.resources[surge]?.current).toBe(0);
  });
});

describe("spells picked above your tier", () => {
  it("a level 3 Surges mage who picks a tier 9 spell knows it but can't cast it yet", () => {
    const h = mageAt(3, "subclass.mage.surges");
    const rec = h.build.levels.find((l) => l.level === 3);
    if (!rec) throw new Error("no level 3");
    rec.choices["choice.mage.surges.electrical-dedication"] = ["opt.fire.dragonform"];
    const s = derive(content, h);
    const dragon = s.spells.known.find((k) => k.def.id === "spell.fire.dragonform");
    expect(dragon?.aboveTier).toBe(true);
    expect(dragon?.castable).toBe(false);
  });
});

describe("spell choices", () => {
  it("a cantrip choice offers cantrips, and a picked tiered spell is known", () => {
    const h = heroes("class.commander", 1, 3).find((x) => derive(content, x).subclass?.id === "subclass.commander.spellblade");
    if (!h) throw new Error("no spellblade");
    const s = derive(content, h);
    const pick = s.choices.find((c) => c.choice.id === "choice.commander.spellblade.deep-knowledge-1.spell");
    const chosen = pick?.selected[0];
    expect(chosen).toBeTruthy();
    expect(s.spells.known.some((k) => k.def.id === chosen)).toBe(true);
    // A "cantrip" choice (Natural Talent) matches the spell data's tier 0.
    const cantrips = [...content.spells.values()].filter((x) => spellHasTier(x, "cantrip"));
    expect(cantrips.length).toBeGreaterThan(0);
    expect(cantrips.every((x) => x.tier === 0)).toBe(true);
  });
});
