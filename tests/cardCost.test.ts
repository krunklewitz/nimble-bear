// Every Play card says its cost in the bubbles at its foot, button or not (user request 2026-12-17).
import { describe, expect, it } from "vitest";
import { actionChips, featureChips, oneOf, printedCost, type CostChip } from "../src/app/cardCost";
import { getContent } from "../src/data/content";
import { derive } from "../src/rules/derive";
import { featureWhens, outOfCombatFeatures, playFeatures } from "../src/rules/playGroups";
import { CLASSES, heroes } from "./helpers/heroes";

const texts = (chips: CostChip[]) => chips.map((c) => (c.kind === "uses" ? `${c.label ? `${c.label} ` : ""}uses ${c.max}/${c.per}` : c.text));
/** Every feature card of every build of a class, by name. */
const cache = new Map<string, Map<string, { text: string; chips: string[] }[]>>();
function cards(cls: string, passes = 10) {
  const key = `${cls} ${passes}`;
  const had = cache.get(key);
  if (had) return had;
  const out = new Map<string, { text: string; chips: string[] }[]>();
  for (const c of heroes(cls, passes)) {
    const sheet = derive(getContent(), c);
    const all = [
      ...playFeatures(sheet).map((x) => ({ feature: x.feature, actions: x.single ? [x.single] : x.actions, options: x.options })),
      ...outOfCombatFeatures(sheet).map((o) => ({ feature: o.feature, actions: o.actions, options: sheet.rollOptions.filter((r) => r.sourceId === o.feature.def.id) })),
    ];
    for (const card of all) out.set(card.feature.def.name, [...(out.get(card.feature.def.name) ?? []), { text: card.feature.def.text, chips: texts(featureChips(sheet, card, {})) }]);
  }
  cache.set(key, out);
  return out;
}
const chipsOf = (cls: string, name: string) => cards(cls).get(name)?.[0]?.chips;

describe("the cost a rules text prints first", () => {
  it.each([
    ["(1 Action) Shoot a target", { actions: 1 }],
    ["(2 Actions) (Half Range) Shoot", { actions: 2 }],
    ["(0 Actions) (1/round) Move", { actions: 0, limits: ["1/round"] }],
    ["Action: Change a Sneak Attack die", { actions: 1 }],
    ["(1/turn) Action: Roll a Fury Die", { actions: 1, limits: ["1/turn"] }],
    ["1 Action. (WIL/Safe Rest) End any", { actions: 1, limits: ["WIL/Safe Rest"] }],
    ["1 Action: (Reach 6) Whenever you heal", { actions: 1 }],
    ["(Reach 1) Action: Heal a creature", { actions: 1 }],
    ["Free Reaction. (INT/Safe Rest, Reach 8). Command", { actions: 0, limits: ["INT/Safe Rest"] }],
    ["(1+ Mana) +4 Range", { mana: "1+" }],
    ["(−2 Mana) Spend 1 additional action", { mana: "−2" }],
    ["(1 Mana, Reach 12) Exchange places", { mana: "1" }],
    ["Passive. (1/round) When you are attacked", { passive: true, limits: ["1/round"] }],
    ["(1/Safe Rest) Reaction (when a Distracted enemy attacks you): You may", { limits: ["1/Safe Rest"] }],
    ["Whenever you hit, you may spend an action", {}],
  ])("%s", (text, want) => expect(printedCost(text)).toEqual({ limits: [], ...want }));
});

describe("cost bubbles", () => {
  it("one of a currency is named as one", () => {
    expect(["Fury Dice", "Bursts of Speed", "Healing Salves", "Thrill of the Hunt", "Mend", "Lay on Hands"].map(oneOf)).toEqual(["Fury Die", "Burst of Speed", "Healing Salve", "Thrill of the Hunt", "Mend", "Lay on Hand"]);
  });

  // The user's examples: no button, yet the same bubbles as Fleet Feet.
  it("Hunter: abilities ticked in the dialog box say their action and their charge, like the ones with a button", () => {
    const hunter = cards("class.hunter");
    const of = (n: string) => hunter.get(n)?.[0]?.chips;
    expect(of("Addling Arrow")).toEqual(["1 action", "1 Thrill of the Hunt"]);
    expect(of("Come Get Some!")).toEqual(["1 action", "1 Thrill of the Hunt"]);
    expect(of("Heavy Shot")).toEqual(["1 action", "1 Thrill of the Hunt"]);
    expect(of("Hail of Arrows")).toEqual(["2 actions", "1 Thrill of the Hunt"]);
    expect(of("Roll & Strike")).toEqual(["1 action"]);
    expect(of("Hunter’s Mark")).toEqual(["1 action"]);
  }, 60000);

  it("other classes: costs paid in the dialog box or only said in the text are bubbles too", () => {
    expect(chipsOf("class.berserker", "Rage")).toEqual(["1 action", "uses 1/turn"]);
    expect(chipsOf("class.berserker", "Whirlwind")).toEqual(["2 actions"]);
    expect(chipsOf("class.berserker", "Deathless Rage")).toEqual(["free", "1 Wound", "uses 1/turn"]);
    expect(chipsOf("class.berserker", "Epic Resistance")).toEqual(["uses 1/encounter"]);
    expect(chipsOf("class.cheat", "Twist the Blade")).toEqual(["1 action"]);
    expect(chipsOf("class.cheat", "Sneak Attack")).toEqual(["uses 1/turn"]);
    expect(chipsOf("class.cheat", "Cheat")).toEqual(["free", "Move or Hide uses 1/round", "change skill check to 10+INT uses 1/safeRest"]);
    expect(chipsOf("class.cheat", "THAT’S Not What Happened!")).toEqual(["1 action", "uses 1/safeRest"]);
    expect(chipsOf("class.hexbinder", "Spitecurse")).toEqual(["1 action", "uses 1/encounter"]);
    expect(chipsOf("class.shepherd", "Veilwalker’s Blessing")).toEqual(["1 action", "1 Veilwalker’s Blessing"]);
    expect(chipsOf("class.commander", "I Can Do This ALL DAY!")).toEqual(["1 action", "1+ Hit Dice", "uses 1/encounter"]);
    expect(chipsOf("class.hexbinder", "Doombringer")).toEqual(["1 mana"]);
    expect(chipsOf("class.mage", "Elemental Destruction")).toEqual(["1+ mana"]);
    expect(chipsOf("class.mage", "Methodical Spellweaver")).toEqual(["+1 action", "−2 mana"]);
    expect(chipsOf("class.oathsworn", "Zealot")).toEqual(["1+ mana"]);
    expect(chipsOf("class.oathsworn", "Lay on Hands")).toEqual(["1 action", "1+ Lay on Hands"]);
    expect(chipsOf("class.oathsworn", "Stand Fast, Friends!")).toEqual([]);
    expect(chipsOf("class.shepherd", "My Buddy!")).toEqual(["1 action", "1 Mend"]);
    expect(chipsOf("class.zephyr", "Momentum")).toEqual(["1+ Momentum"]);
    expect(chipsOf("class.zephyr", "Burst of Speed")).toEqual(["free", "1 Burst of Speed"]);
    expect(chipsOf("class.zephyr", "Bring the Pain")).toEqual(["free", "1 Wound", "uses 1/round"]);
  }, 120000);

  it.each(CLASSES)("%s: a card whose text starts with an action or mana cost has that bubble; no bubble is said twice", (cls) => {
    for (const [name, list] of cards(cls)) {
      for (const { text, chips } of list) {
        const printed = printedCost(text);
        if (printed.actions !== undefined) expect(chips.some((c) => /action|^free$/.test(c)), `${name}: ${chips.join(" | ")}`).toBe(true);
        if (printed.mana) expect(chips.some((c) => /mana$/.test(c)), `${name}: ${chips.join(" | ")}`).toBe(true);
        expect(new Set(chips).size, `${name}: ${chips.join(" | ")}`).toBe(chips.length);
      }
    }
    // "Reactions cost 1 action" (Core 3.2 PDF 8, p.15; GM ruling 2026-12-17): a printed Reaction says its actions, never "reaction".
    for (const c of heroes(cls, 6)) {
      const sheet = derive(getContent(), c);
      for (const a of sheet.actions) if (/\bReaction\b/.test(a.text)) expect(a.actions, a.name).toBeDefined();
      for (const a of sheet.actions) expect(texts(actionChips(sheet, a)), a.name).not.toContain("reaction");
      for (const x of playFeatures(sheet)) if ((x.single ? [x.single] : x.actions).some((a) => /\bReaction\b/.test(a.text))) expect(featureWhens(x), x.feature.def.name).toContain("reaction");
    }
    // Attacks say their actions.
    for (const c of heroes(cls, 2)) {
      const sheet = derive(getContent(), c);
      for (const a of sheet.actions) if (a.kind === "weapon" || a.kind === "attack") expect(texts(actionChips(sheet, a))[0], a.name).toMatch(/action|free/);
    }
  }, 60000);
});
