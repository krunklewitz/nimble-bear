// Party summaries and token links in the GM's tracker (made-up heroes and monsters).
import { describe, expect, it } from "vitest";
import { heroFor, heroStatus, partyHeroes } from "../src/app/party";
import { createMockPlatform } from "../src/platform/mock";
import type { HeroSummary, PartyMember } from "../src/platform/types";
import { newCampaign, type Campaign } from "../src/rules/persistence/campaign";
import { heroCombatant, linkToken, startEncounter } from "../src/rules/tracker";

const hero = (over: Partial<HeroSummary> = {}): HeroSummary => ({ v: 1, characterId: "c1", name: "Brakka", level: 2, className: "Shepherd", ancestry: "Dwarf", hp: 12, hpMax: 20, tempHp: 0, wounds: 1, woundsMax: 6, dying: false, dead: false, conditions: [], updatedAt: "2026-11-28T10:00:00Z", ...over });
const member = (h: HeroSummary | undefined, name = "Sam"): PartyMember => ({ playerId: name, playerName: name, role: "PLAYER", self: false, hero: h });

describe("party summaries", () => {
  it("one entry per character, the newest wins", () => {
    const heroes = partyHeroes([member(hero({ hp: 5 }), "A"), member(hero({ hp: 9, updatedAt: "2026-11-28T11:00:00Z" }), "B"), member(undefined, "C")]);
    expect(heroes).toHaveLength(1);
    expect(heroes[0]).toMatchObject({ hp: 9, playerName: "B" });
  });

  it("matches tracker heroes by character id, else by name", () => {
    const h = hero();
    expect(heroFor(heroCombatant({ name: "Somebody", characterId: "c1" }, "x"), [h])).toBe(h);
    expect(heroFor(heroCombatant(" brakka ", "x"), [h])).toBe(h);
    expect(heroFor(heroCombatant("Hazel", "x"), [h])).toBeUndefined();
  });

  it("reads plainly", () => {
    expect(heroStatus(hero({ tempHp: 3, dying: true, conditions: ["Prone"] }))).toBe("12/20 HP (+3 temp) · Wounds 1/6 · Dying · Prone");
    expect(heroStatus(hero({ dead: true, dying: true }))).toBe("Dead · Wounds 1/6");
  });

  it("the mock platform shares a published hero with the party", async () => {
    const p = createMockPlatform();
    const seen: PartyMember[][] = [];
    p.onParty((m) => seen.push(m));
    await p.publishHero(hero());
    expect(seen.at(-1)?.[0]).toMatchObject({ self: true, hero: { name: "Brakka" } });
  });
});

describe("token links", () => {
  function fight(): Campaign {
    const c = newCampaign("camp", "2026-11-28T00:00:00Z");
    c.monsters.push({ id: "m.wolf", name: "Wolf", level: "1", minion: false, hp: 10, armor: "none", abilities: [] });
    c.encounters.push({ id: "e1", name: "Wolves", heroLevels: [2], monsters: [{ monsterId: "m.wolf", count: 2 }] });
    let n = 0;
    startEncounter(c, "e1", [{ name: "Brakka", characterId: "c1" }], () => `id${++n}`);
    return c;
  }

  it("heroes keep the shared character id", () => {
    expect(fight().tracker.combatants[0]).toMatchObject({ kind: "hero", name: "Brakka", characterId: "c1" });
  });

  it("links one token to one combatant, and unlinks", () => {
    const c = fight();
    const [, wolf1, wolf2] = c.tracker.combatants;
    linkToken(c, wolf1?.id ?? "", "tok");
    expect(c.tracker.combatants[1]?.tokenId).toBe("tok");
    linkToken(c, wolf2?.id ?? "", "tok");
    expect(c.tracker.combatants[1]?.tokenId).toBeUndefined();
    expect(c.tracker.combatants[2]?.tokenId).toBe("tok");
    linkToken(c, wolf2?.id ?? "", undefined);
    expect(c.tracker.combatants[2]?.tokenId).toBeUndefined();
  });
});
