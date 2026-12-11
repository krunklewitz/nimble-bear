// Fixes from the v1.1.1 audit (2026-12-11). Made-up monsters and heroes only.
import { afterEach, describe, expect, it } from "vitest";
import { getContent } from "../src/data/content";
import { derive } from "../src/rules/derive";
import { newCampaign, type Campaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { spendReaction, startCombat, unspendReaction } from "../src/rules/play";
import { bringBack, endLastStand, legendaryTurn, moveCombatant, rescaleLegendary, showsTokenName, startLastStand } from "../src/rules/tracker";
import { monsterPrivacy } from "../src/ui/prefs";
import { heroes } from "./helpers/heroes";

const big: Monster = { id: "m-big", name: "Test Titan", level: "5", minion: false, hp: 0, armor: "none", legendary: "Legendary", hpPerHero: 20, lastStandHpPerHero: 10, abilities: [] };
const mon = (id: string, extra: Partial<Combatant> = {}): Combatant => ({ id, kind: "monster", name: id, armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 10, hpMax: 10, ...extra });
const hero = (id: string): Combatant => ({ id, kind: "hero", name: id, armor: "none", minion: false, done: false, defeated: false, conditions: [] });
const camp = (list: Combatant[]): Campaign => {
  const c = newCampaign("camp", "2026-12-11T00:00:00Z");
  c.monsters = [big];
  c.tracker = { active: true, round: 1, combatants: list };
  return c;
};
const ids = (c: Campaign) => c.tracker.combatants.map((x) => x.id);

describe("tracker ↑/↓ stays within a group", () => {
  it("the first monster doesn't swap with the last hero, and a defeated monster is skipped", () => {
    const c = camp([hero("h1"), hero("h2"), mon("m1"), mon("out", { defeated: true }), mon("m2")]);
    moveCombatant(c, "m1", -1);
    expect(ids(c)).toEqual(["h1", "h2", "m1", "out", "m2"]);
    moveCombatant(c, "m1", 1);
    expect(ids(c)).toEqual(["h1", "h2", "m2", "out", "m1"]);
  });
});

describe("Legendary fixes", () => {
  it("Bring back resets the hero-turn count", () => {
    const c = camp([hero("h1"), hero("h2"), mon("m", { monsterId: "m-big", legendary: true, hp: 40, hpMax: 40 })]);
    legendaryTurn(c, "m");
    const m = c.tracker.combatants[2] as Combatant;
    m.defeated = true;
    bringBack(c, "m");
    expect(m.turns).toBeUndefined();
  });

  it("End Last Stand puts back HP for the heroes in the fight now", () => {
    const c = camp([hero("h1"), hero("h2"), mon("m", { monsterId: "m-big", legendary: true, hp: 30, hpMax: 40, lastStandHp: 20 })]);
    startLastStand(c, "m");
    c.tracker.combatants.unshift(hero("h3"));
    rescaleLegendary(c);
    endLastStand(c, "m");
    const m = c.tracker.combatants.find((x) => x.id === "m") as Combatant;
    expect(m.hpMax).toBe(60);
    expect(m.hp).toBe(50);
  });
});

describe("token names follow reveal name unless ticked", () => {
  it("hidden by default for an unrevealed monster, shown once revealed, and the GM's tick wins", () => {
    const reveal = { name: false, status: false, conditions: false, abilities: [] };
    expect(showsTokenName(mon("m"))).toBe(false);
    expect(showsTokenName(mon("m", { reveal }))).toBe(false);
    expect(showsTokenName(mon("m", { reveal: { ...reveal, name: true } }))).toBe(true);
    expect(showsTokenName(mon("m", { tokenShows: { hp: true, conditions: true, name: true } }))).toBe(true);
    expect(showsTokenName(mon("m", { reveal: { ...reveal, name: true }, tokenShows: { hp: true, conditions: true, name: false } }))).toBe(false);
  });
});

describe("taking back a reaction gives back only what it took", () => {
  it("a reaction tapped at 0 actions gives nothing back", () => {
    const content = getContent();
    const ch = heroes("class.zephyr", 1, 1)[0];
    if (!ch) throw new Error("no hero");
    const sheet = derive(content, ch);
    startCombat(ch, sheet, content.core, 15, 12);
    ch.play.combat.actions = 0;
    spendReaction(ch, sheet, "Defend");
    expect(ch.play.combat.actions).toBe(0);
    unspendReaction(ch, sheet, "Defend");
    expect(ch.play.combat.actions).toBe(0);
    ch.play.combat.actions = 2;
    spendReaction(ch, sheet, "Defend");
    unspendReaction(ch, sheet, "Defend");
    expect(ch.play.combat.actions).toBe(2);
  });
});

describe("monster roll Show to", () => {
  afterEach(() => localStorage.clear());
  it("falls back to the choice v0.8.x remembered", () => {
    localStorage.setItem("nimble-bear-lab:gm-roll-privacy", "public");
    expect(monsterPrivacy()).toBe("public");
    localStorage.setItem("nimble-bear-lab:monster-roll-privacy", "gm");
    expect(monsterPrivacy()).toBe("gm");
  });
});
