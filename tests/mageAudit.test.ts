// Fixes from the Mage audit (2026-12-11): Surge mana spent first, Safe Rest ends combat-only resources, spells
// picked above your tier can't be cast yet, and cantrip/tiered spell picks work. Made-up heroes only.
import { describe, expect, it } from "vitest";
import { getContent } from "../src/data/content";
import { derive, picksNeeded, spellHasTier } from "../src/rules/derive";
import type { Character } from "../src/rules/persistence/character";
import { endCombat, payUse, safeRest, startCombat } from "../src/rules/play";
import { heroes } from "./helpers/heroes";

const content = getContent();
const mageAt = (level: number, sub?: string, wil?: number): Character => {
  const h = heroes("class.mage", 1, level).find((x) => !sub || derive(content, x).subclass?.id === sub);
  if (!h) throw new Error("no mage");
  // The helper's heroes have WIL -1; Surge needs some WIL to show anything.
  if (wil !== undefined && h.build.stats) h.build.stats.assign.WIL = wil;
  return h;
};
const surge = "resource.mage.elemental-surge";

describe("Elemental Surge mana (GM ruling RQ-049: regained into the pool)", () => {
  const ready = () => {
    const h = mageAt(5, undefined, 2);
    const sheet = derive(content, h);
    const wil = sheet.stats.WIL;
    if (wil < 1) throw new Error("test hero needs WIL 1+");
    const manaId = sheet.mana?.def.id ?? "";
    return { h, sheet, wil, manaId, max: sheet.mana?.max ?? 0 };
  };

  it("goes back into Mana up to its max at Initiative, and the unspent part leaves when combat ends", () => {
    const { h, sheet, wil, manaId, max } = ready();
    h.play.resources[manaId] = { current: 0 };
    startCombat(h, sheet, content.core, 15, 12);
    expect(h.play.resources[manaId]?.current).toBe(wil);
    expect(h.play.resources[surge]?.current).toBe(wil);
    payUse(h, derive(content, h), { id: "test.spell", kind: "spell", actions: 1, manaCost: 1 });
    expect(h.play.resources[surge]?.current).toBe(wil - 1);
    expect(h.play.resources[manaId]?.current).toBe(wil - 1);
    endCombat(h, derive(content, h));
    expect(h.play.resources[manaId]?.current).toBe(0);
    expect(h.play.resources[surge]?.current).toBe(0);
    expect(max).toBeGreaterThan(wil);
  });

  it("can't go above the Mana max", () => {
    const { h, sheet, wil, manaId, max } = ready();
    h.play.resources[manaId] = { current: max - 1 };
    startCombat(h, sheet, content.core, 15, 12);
    expect(h.play.resources[manaId]?.current).toBe(max);
    expect(h.play.resources[surge]?.current).toBe(Math.min(1, wil));
  });

  it("a Safe Rest takes it out first, then refills Mana", () => {
    const { h, sheet, manaId, max } = ready();
    h.play.resources[manaId] = { current: 0 };
    startCombat(h, sheet, content.core, 15, 12);
    safeRest(h, derive(content, h));
    expect(h.play.resources[surge]?.current).toBe(0);
    expect(h.play.resources[manaId]?.current).toBe(max);
  });
});

describe("GM rulings 2026-12-11 on Mage spell picks", () => {
  it("treat-as picks only offer tiers you can cast (RQ-051)", () => {
    const h = mageAt(3, "subclass.mage.surges");
    const s = derive(content, h);
    const pc = s.choices.find((c) => c.choice.id === "choice.mage.surges.electrical-dedication");
    const ids = (pc?.options ?? []).map((o) => o.id);
    expect(ids).toContain("opt.fire.flame-dart");
    expect(ids).not.toContain("opt.fire.dragonform");
  });

  it("an Invoker of Flame has nothing more to learn from Elemental Mastery 2, and isn't asked to (RQ-055)", () => {
    const h = mageAt(6, "subclass.mage.flame");
    const s = derive(content, h);
    const pc = s.choices.find((c) => c.choice.id === "choice.mage.elemental-mastery-2");
    expect(pc).toBeTruthy();
    if (!pc) return;
    expect(pc.options.every((o) => o.id === "feature.mage.elemental-mastery.fire")).toBe(true);
    expect(picksNeeded(pc)).toBeLessThanOrEqual(pc.options.length);
  });

  it("a Control Mage can take the Necrotic Utility Spells once it knows Necrotic (RQ-052)", () => {
    const h = mageAt(14, "subclass.mage.control");
    const s = derive(content, h);
    const pc = s.choices.find((c) => c.choice.id === "choice.mage.elemental-mastery-3");
    const ids = [...(pc?.options ?? []).map((o) => o.id), ...(pc?.selected ?? [])];
    expect(ids).toContain("feature.mage.elemental-mastery.necrotic");
    const level1 = derive(content, mageAt(3, "subclass.mage.control")).choices.find((c) => c.choice.id === "choice.mage.elemental-mastery");
    expect(level1?.options.map((o) => o.id)).not.toContain("feature.mage.elemental-mastery.necrotic");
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
