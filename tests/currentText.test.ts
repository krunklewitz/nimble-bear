// User report 2026-12-17: Galeforce Strike's card said 1d12 while it rolled 1d20. A card's text must match its roll.
import { describe, expect, it, vi } from "vitest";
import { getContent } from "../src/data/content";
import { actionText, featureText } from "../src/rules/currentText";
import { derive, type Sheet } from "../src/rules/derive";
import { diceText } from "../src/rules/formula";
import { CLASSES, heroes } from "./helpers/heroes";

vi.setConfig({ testTimeout: 60000 }); // leveling heroes to 20 is slow on a busy machine

const sheets = (cls: string, level: number, passes = 1): Sheet[] => heroes(cls, passes, level).map((h) => derive(getContent(), h));
const withFeature = (cls: string, level: number, id: string): Sheet => {
  const s = sheets(cls, level, 3).find((x) => x.features.some((f) => f.def.id === id && !f.replacedBy));
  if (!s) throw new Error(`no ${cls} with ${id}`);
  return s;
};
const text = (s: Sheet, id: string): string => {
  const f = s.features.find((x) => x.def.id === id);
  if (f) return featureText(s, f);
  const a = s.actions.find((x) => x.id === id);
  if (!a) throw new Error(`no ${id}`);
  return actionText(s, a);
};

describe("a card's text shows today's numbers", () => {
  it("every action that rolls: the dice in its text are the dice it rolls, all classes and levels", () => {
    for (const cls of CLASSES)
      for (const level of [1, 5, 10, 15, 20])
        for (const s of sheets(cls, level))
          for (const a of s.actions) {
            if (!a.roll || a.kind === "weapon") continue;
            const printed = [...actionText(s, a).matchAll(/(?<![A-Z] )\b\d+d\d+\b/g)].map((m) => m[0]);
            const rolls = a.gainDice ? `${a.gainDice.amount}d${a.roll.dice.groups[0]?.sides}` : diceText(a.roll.dice);
            if (printed.length) expect(printed.some((d) => rolls.startsWith(d)), `${a.id} level ${level}: "${actionText(s, a)}" rolls ${rolls}`).toBe(true);
          }
  });

  it.each([
    ["class.zephyr", "action.zephyr.galeforce-strike", 5, "Roll 1d12", 7, "Roll 1d20"],
    ["class.zephyr", "feature.zephyr.burst-of-speed", 5, "Roll 1d12", 7, "Roll 1d20"],
    ["class.zephyr", "feature.zephyr.momentum", 5, "add 1 damage", 12, "add 2 damage"],
    ["class.berserker", "feature.berserker.rage", 1, "Roll a Fury Die (1d4) and set it aside", 20, /Roll Fury Dice \(\dd\d+\) and set them aside/],
    ["class.cheat", "feature.cheat.sneak-attack", 1, "+1d6", 20, "+3d20"],
    ["class.commander", "feature.commander.combat-dice", 3, "each a d6", 20, "each a d20"],
    ["class.hexbinder", "feature.hexbinder.soothsayer", 5, "(1d4). (Reach 4)", 20, /\(\dd\d\)\. \(Reach 8\)/],
    ["class.oathsworn", "feature.oathsworn.radiant-judgment", 1, "2d6 Judgment Dice", 20, /\dd20 Judgment Dice/],
    ["class.shepherd", "action.shepherd.spirit-harm", 1, /1d8/, 20, /2d8/],
  ] as const)("%s %s", (cls, id, low, before, high, after) => {
    const at = (level: number) => text(withFeature(cls, level, id.startsWith("feature") ? id : "feature." + cls.slice(6) + (cls === "class.zephyr" ? ".burst-of-speed" : ".my-buddy")), id);
    expect(at(low)).toMatch(before);
    expect(at(high)).toMatch(after);
  });

  it("more uses (Apex Predator, Volatile Toxins) are counted in the text too", () => {
    expect(text(withFeature("class.hunter", 20, "feature.hunter.shadowpath.apex-predator"), "feature.hunter.shadowpath.primal-predator")).toContain("(2/encounter)");
    expect(text(withFeature("class.cheat", 20, "feature.cheat.serpent.volatile-toxins"), "action.cheat.serpent.noxious-cloud")).toContain("(2/encounter");
  });

  it("every replaced passage is in the printed text, which stays as printed", () => {
    let n = 0;
    const walk = (o: unknown): void => {
      if (typeof o !== "object" || o === null) return;
      const x = o as { id?: string; text?: string; now?: { print: string; with?: string }[] };
      for (const r of x.now ?? []) {
        n++;
        expect(x.text, x.id).toContain(r.print);
      }
      for (const v of o instanceof Map ? o.values() : Object.values(o)) walk(v);
    };
    walk(getContent());
    expect(n).toBeGreaterThan(10);
    expect(withFeature("class.cheat", 20, "feature.cheat.sneak-attack").features.find((f) => f.def.id === "feature.cheat.sneak-attack")?.def.text).toContain("+1d6");
  });
});
