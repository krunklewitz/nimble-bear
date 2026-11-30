// v0.8.2 (user requests): the tracker shows a hero's actions as the player spends them, and
// numbered conditions ("Empowered X", Core Rules 3.2 PDF 29, printed 56) ask for their number.
import { describe, expect, it } from "vitest";
import { heroActions, heroSummary } from "../src/app/party";
import { getContent } from "../src/data/content";
import { parseHeroSummary } from "../src/platform/validate";
import { derive } from "../src/rules/derive";
import { newCampaign } from "../src/rules/persistence/campaign";
import { conditionLabel, conditionTakesX, endTurn, OFF_TURN, spendReaction } from "../src/rules/play";
import { addCondition, addHeroes } from "../src/rules/tracker";
import { heroes } from "./helpers/heroes";

const content = getContent();

describe("a hero's actions reach the tracker", () => {
  it("are shared while in combat, and change as the player spends them", () => {
    const c = heroes("class.cheat", 1, 3)[0];
    if (!c) throw new Error("hero");
    expect(heroSummary(content, c, derive(content, c), "t").combat).toBeUndefined();
    c.play.combat = { active: true, round: 2, actions: 3, attacks: {}, reactionsUsed: [] };
    const sheet = derive(content, c);
    expect(heroSummary(content, c, sheet, "t").combat).toEqual({ round: 2, actions: 3, offTurn: false });
    // An attack-like spend on their turn, then a reaction on others' turns.
    c.play.combat.actions = 2;
    endTurn(c, sheet);
    c.play.flags[OFF_TURN] = true;
    spendReaction(c, sheet, "Defend");
    const s = heroSummary(content, c, derive(content, c), "t");
    expect(s.combat?.offTurn).toBe(true);
    expect(s.combat?.actions).toBe(c.play.combat.actions);
    // Survives the check every client runs on what other players share.
    expect(parseHeroSummary(JSON.parse(JSON.stringify(s)))?.combat).toEqual(s.combat);
    expect(heroActions({ ...s, combat: { round: 1, actions: 1, offTurn: false } })).toBe("◆◇◇ 1 action (their turn)");
  });
  it("bad combat data from another client is dropped", () => {
    const c = heroes("class.cheat", 1, 1)[0];
    if (!c) throw new Error("hero");
    const s = { ...heroSummary(content, c, derive(content, c), "t"), combat: { actions: "lots" } };
    expect(parseHeroSummary(s)?.combat).toBeUndefined();
  });
});

describe("numbered conditions", () => {
  it("know which take a number, and fill it in", () => {
    expect(conditionTakesX("Empowered X")).toBe(true);
    expect(conditionTakesX("Prone")).toBe(false);
    expect(conditionLabel("Weakened X", "2")).toBe("Weakened 2");
    expect(conditionLabel("Prone")).toBe("Prone");
  });
  it("tracker: a new number replaces the old one; other conditions stay", () => {
    const camp = newCampaign("c", "t");
    camp.tracker.active = true;
    addHeroes(camp, ["Ann"], () => "a");
    addCondition(camp, "a", "Prone");
    addCondition(camp, "a", "Empowered 2");
    addCondition(camp, "a", "Empowered 3");
    addCondition(camp, "a", "Weakened 1");
    expect(camp.tracker.combatants[0]?.conditions).toEqual(["Prone", "Empowered 3", "Weakened 1"]);
  });
  it("a hero's numbered condition shows its number to the GM", () => {
    const c = heroes("class.cheat", 1, 1)[0];
    if (!c) throw new Error("hero");
    c.play.conditions = [{ id: "condition.empowered", note: "2" }, { id: "condition.prone" }];
    expect(heroSummary(content, c, derive(content, c), "t").conditions).toEqual(["Empowered 2", "Prone"]);
  });
});
