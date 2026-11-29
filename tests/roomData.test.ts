// Data from other clients in the Owlbear room (any player can write it) is checked before use,
// and the reveal board always fits its room-storage budget.
import { describe, expect, it } from "vitest";
import { heroStatus, playerHeroes } from "../src/app/party";
import { fitReveals, REVEAL_BUDGET_BYTES } from "../src/app/reveals";
import type { HeroSummary, PartyMember, RevealBoard } from "../src/platform/types";
import { parseHeroSummary, parseRevealBoard, parseRollMessage } from "../src/platform/validate";

const hero: HeroSummary = { v: 1, characterId: "c1", name: "Pip", level: 3, className: "Zephyr", ancestry: "Human", hp: 12, hpMax: 20, tempHp: 0, wounds: 1, woundsMax: 6, dying: false, dead: false, conditions: ["Prone"], updatedAt: "2026-11-29T00:00:00Z" };
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

describe("shared hero summaries", () => {
  it("keeps a good summary as it is", () => {
    expect(parseHeroSummary(structuredClone(hero))).toEqual(hero);
  });

  it("rejects things that aren't summaries", () => {
    for (const bad of [null, 5, "x", [], { v: 2, characterId: "c", name: "n", level: 1, hp: 1, hpMax: 1 }, { v: 1, name: "n" }, { ...hero, hp: "lots" }, { ...hero, hpMax: Number.NaN }]) {
      expect(parseHeroSummary(bad)).toBeUndefined();
    }
  });

  it("drops bad optional fields instead of crashing the GM's tracker", () => {
    const h = parseHeroSummary({ ...hero, conditions: "Prone", className: 7, dying: "yes", wounds: undefined });
    expect(h).toBeDefined();
    if (!h) return;
    expect(h.conditions).toEqual([]);
    expect(h.className).toBe("");
    expect(h.dying).toBe(false);
    expect(h.wounds).toBe(0);
    expect(() => heroStatus(h)).not.toThrow();
    expect(parseHeroSummary({ ...hero, conditions: ["Prone", 3, { x: 1 }] })?.conditions).toEqual(["Prone"]);
  });

  it("caps long strings and lists", () => {
    const h = parseHeroSummary({ ...hero, name: "x".repeat(5000), conditions: Array.from({ length: 100 }, () => "y".repeat(500)) });
    expect(h?.name.length).toBe(80);
    expect(h?.conditions.length).toBe(30);
    expect(h?.conditions[0]?.length).toBe(60);
  });

  it("party suggestions leave out the GM's own shared hero", () => {
    const members: PartyMember[] = [
      { playerId: "gm", playerName: "GM", role: "GM", self: true, hero: { ...hero, characterId: "gm-test", name: "Test Hero" } },
      { playerId: "p1", playerName: "Ann", role: "PLAYER", self: false, hero },
    ];
    expect(playerHeroes(members).map((h) => h.name)).toEqual(["Pip"]);
  });
});

describe("reveal boards", () => {
  it("rejects things that aren't boards", () => {
    for (const bad of [null, {}, { v: 1 }, { v: 1, creatures: "x" }, { v: 2, creatures: [] }]) expect(parseRevealBoard(bad)).toBeNull();
  });

  it("drops bad creatures and fields", () => {
    const board = parseRevealBoard({
      v: 1,
      round: "two",
      creatures: [
        { id: "a", name: "Goblin", status: "Hurt", conditions: "Prone", abilities: [{ name: "Stab", text: 5 }, "junk", { text: "no name" }] },
        { id: 5, name: "Bad id" },
        "junk",
        { id: "b", name: "Wolf", conditions: ["Prone", 7] },
      ],
      trimmed: "yes",
      updatedAt: 9,
    });
    expect(board).toEqual({
      v: 1,
      round: 0,
      creatures: [
        { id: "a", name: "Goblin", status: "Hurt", abilities: [{ name: "Stab", text: "" }] },
        { id: "b", name: "Wolf", conditions: ["Prone"] },
      ],
      updatedAt: "",
    });
  });
});

describe("roll messages", () => {
  const roll = { v: 1, id: "r1", character: "Pip", player: "Ann", label: "Attack", summary: "1d8 → 5", total: 5, detail: ["1d8: 5"], crit: false, miss: false, privacy: "public", at: "now" };
  it("keeps good rolls, drops bad ones and bad fields", () => {
    expect(parseRollMessage(roll)).toEqual(roll);
    expect(parseRollMessage({ ...roll, privacy: "everyone" })).toBeUndefined();
    expect(parseRollMessage({ ...roll, total: "5" })).toBeUndefined();
    expect(parseRollMessage({ ...roll, detail: ["ok", 5], crit: "yes" })).toMatchObject({ detail: ["ok"], crit: false });
  });
});

describe("reveal board budget", () => {
  const big = (count: number): RevealBoard => ({
    v: 1,
    round: 3,
    updatedAt: "2026-11-29T00:00:00Z",
    creatures: Array.from({ length: count }, (_, i) => ({
      id: `combatant-${i}-${"x".repeat(30)}`,
      name: `A Very Long Monster Name Number ${i} ${"y".repeat(40)}`,
      status: "Bloodied",
      conditions: ["Prone", "Grappled", "Frightened", "Poisoned", "Restrained", "Blinded"],
      abilities: [{ name: "Big Attack", text: "z".repeat(800) }],
    })),
  });

  it("always fits, even with 100 creatures: trims, then leaves creatures off the end", () => {
    const fitted = fitReveals(big(100));
    expect(bytes(fitted)).toBeLessThanOrEqual(REVEAL_BUDGET_BYTES);
    expect(fitted.trimmed).toBe(true);
    expect(fitted.hidden).toBeGreaterThan(0);
    expect(fitted.creatures.length + (fitted.hidden ?? 0)).toBe(100);
    // The first creatures are the ones kept.
    expect(fitted.creatures[0]?.id).toBe(`combatant-0-${"x".repeat(30)}`);
    // And it reads back through the room check unchanged.
    expect(parseRevealBoard(JSON.parse(JSON.stringify(fitted)))).toEqual(fitted);
  });

  it("keeps everything when it fits, and trims conditions before dropping creatures", () => {
    const small = big(2);
    expect(fitReveals(small)).toBe(small);
    const fitted = fitReveals(big(100));
    // Creatures are only left out once abilities and conditions are gone and names shortened.
    for (const c of fitted.creatures) {
      expect(c.abilities).toBeUndefined();
      expect(c.conditions).toEqual([]);
      expect(c.name.length).toBeLessThanOrEqual(30);
    }
    // A smaller fight keeps every creature, with fewer details.
    const mid = fitReveals(big(15));
    expect(bytes(mid)).toBeLessThanOrEqual(REVEAL_BUDGET_BYTES);
    expect(mid.hidden).toBeUndefined();
    expect(mid.creatures).toHaveLength(15);
  });

  it("fits a tiny budget too", () => {
    const fitted = fitReveals(big(5), 200);
    expect(bytes(fitted)).toBeLessThanOrEqual(200);
  });
});
