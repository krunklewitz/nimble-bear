// PDF-backed Commander audit fixes (Commander3.0.pdf, 2026-12-27):
// Bulwark Armor Master / Shield Expert / Shield Wall, Arena Superior Striker / Pushed to the Brink,
// Master Commander ignore disadvantage, Commanding Presence Influence roll, Field Medic Rest hook,
// and Spellblade Spellforge / Deep Knowledge (tier N or lower).
import { describe, expect, it } from "vitest";
import { getContent } from "../src/data/content";
import { optionsFor, performRoll } from "../src/app/rolls";
import { derive } from "../src/rules/derive";
import { applyDamage, reactionCost, startCombat } from "../src/rules/play";
import { heroes } from "./helpers/heroes";

const content = getContent();

function commanderOf(subclassId: string, level: number) {
  const list = heroes("class.commander", 1, level);
  const hero = list.find((h) => h.build.levels.some((l) => Object.values(l.choices).flat().includes(subclassId)));
  if (!hero) throw new Error(`no Commander for ${subclassId} at level ${level}`);
  return hero;
}

describe("Commander PDF audit fixes (Commander3.0.pdf)", () => {
  it("Bulwark Armor Master grants plate proficiency; Shield Expert makes Defend free with a shield; Shield Wall adds +2 Defense", () => {
    const hero = commanderOf("subclass.commander.bulwark", 15);
    // Equip Plate Armor (no shield yet).
    hero.play.inventory = [
      { itemId: "armor.plate-armor", name: "Plate Armor", qty: 1, equipped: true, notes: "" },
    ];
    const noShield = derive(content, hero);
    expect(noShield.defense.armorProficient).toBe(true);
    expect(noShield.warnings.some((w) => /Not proficient/i.test(w))).toBe(false);
    expect(reactionCost(noShield, "Defend")).toBe(1);

    // Equip a Wooden Buckler (+2 Defense): Shield Expert makes Defend 0 actions; Shield Wall adds +2 Defense.
    hero.play.inventory.push({ itemId: "shield.wooden-buckler", name: "Wooden Buckler", qty: 1, equipped: true, notes: "" });
    const withShield = derive(content, hero);
    expect(reactionCost(withShield, "Defend")).toBe(0);
    expect(withShield.defense.shield).toBe(4);
    expect(withShield.defense.value).toBe(noShield.defense.value + 4);
  });

  it("Arena Pushed to the Brink refreshes Showstopping Strike on first Dying per encounter; Superior Striker refreshes it on Initiative", () => {
    const hero7 = commanderOf("subclass.commander.arena", 7);
    const sheet7 = derive(content, hero7);
    hero7.play.hp = 5;
    hero7.play.uses["action.commander.arena.showstopping-strike"] = 1;
    // First time dropping to 0 HP in the encounter refreshes Showstopping Strike.
    applyDamage(hero7, sheet7, 10);
    expect(hero7.play.uses["action.commander.arena.showstopping-strike"]).toBeUndefined();

    // Spend it again, heal, and drop to 0 HP a second time in the same encounter: does NOT refresh again.
    hero7.play.uses["action.commander.arena.showstopping-strike"] = 1;
    hero7.play.hp = 5;
    applyDamage(hero7, sheet7, 10);
    expect(hero7.play.uses["action.commander.arena.showstopping-strike"]).toBe(1);

    // Level 11 Superior Striker: rolling Initiative refreshes Showstopping Strike.
    const hero11 = commanderOf("subclass.commander.arena", 11);
    const sheet11 = derive(content, hero11);
    hero11.play.uses["action.commander.arena.showstopping-strike"] = 1;
    startCombat(hero11, sheet11, content.core, 12, 10);
    expect(hero11.play.uses["action.commander.arena.showstopping-strike"]).toBeUndefined();
  });

  it("Master Commander offers a roll option that ignores disadvantage on Coordinated Strike attacks", () => {
    const hero = commanderOf("subclass.commander.bulwark", 5);
    const sheet = derive(content, hero);
    const attack = sheet.actions.find((a) => a.kind === "weapon" && a.roll);
    expect(attack).toBeTruthy();
    if (!attack) return;
    const opts = optionsFor(sheet, "attack", { group: "melee", action: attack.id, tags: ["weapon", "melee", "reach", "str"] }, {});
    const mc = opts.find((o) => o.option.id === "roll.commander.master-commander.ignore-dis");
    expect(mc).toBeTruthy();
    expect(mc?.how).toBe("toggle");

    // With disadvantage (-2) and Master Commander toggled on, disadvantage is ignored (0 dropped dice).
    const out = performRoll(
      sheet,
      { kind: "attack", label: attack.name, action: attack, advantage: -2, rushed: 0, options: opts, toggles: ["roll.commander.master-commander.ignore-dis"] },
      () => 3,
    );
    expect(out.kind).toBe("attack");
    if (out.kind === "attack") {
      expect(out.result.dice.filter((d) => !d.kept)).toHaveLength(0);
    }
  });

  it("Commanding Presence opens an Influence check; Field Medic adds a Field Rest reminder", () => {
    const hero = commanderOf("subclass.commander.bulwark", 5);
    // Ensure Commanding Presence is one of the level 4 Orders.
    const l4 = hero.build.levels.find((l) => l.level === 4);
    if (l4) l4.choices["choice.commander.orders"] = ["feature.commander.orders.commanding-presence", "feature.commander.orders.reposition"];
    const sheet = derive(content, hero);
    const cp = sheet.actions.find((a) => a.id === "action.commander.commanding-presence");
    expect(cp?.opens?.skill).toBe("influence");
    expect(sheet.hooks.some((h) => h.on === "fieldRest" && /Field Medic/i.test(h.text))).toBe(true);
  });

  it("Spellblade Spellforge adds an Initiative reminder and Deep Knowledge offers tier N or lower spells (incl. cantrips)", () => {
    const hero = commanderOf("subclass.commander.spellblade", 7);
    const sheet = derive(content, hero);
    expect(sheet.hooks.some((h) => h.on === "initiative" && /Enchant Weapon/i.test(h.text))).toBe(true);

    const dk2 = sheet.choices.find((c) => c.choice.id === "choice.commander.spellblade.deep-knowledge-2.spell");
    expect(dk2).toBeTruthy();
    const tiers = new Set(dk2?.options.map((o) => content.spells.get(o.id)?.tier));
    expect(tiers.has(0)).toBe(true); // cantrips
    expect(tiers.has(1)).toBe(true); // tier 1
    expect(tiers.has(2)).toBe(true); // tier 2
    expect(tiers.has(3)).toBe(false); // above tier 2 excluded
    expect(tiers.has("utility")).toBe(false);
  });
});
