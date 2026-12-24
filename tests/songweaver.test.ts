// The Songweaver (added 2026-12-24). Expected values come from Songweaver3.0.pdf: the class table (PDF 3, printed 4–5),
// Vicious Mockery, Lyrical Weaponry and A "People" Person (PDF 4, printed 6–7), the subclasses (PDF 5–7, printed 8–12)
// and the quick builds (PDF 9, printed 16). Made-up heroes only.
import { describe, expect, it } from "vitest";
import { actionChips } from "../src/app/cardCost";
import { attackTags, laterOptions, optionsFor, optionTitle, performRoll, rollCosts, type RollRequest } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { spellDamageBonus } from "../src/rules/combat";
import { derive, type Sheet, type SheetAction } from "../src/rules/derive";
import { scriptedRng } from "../src/rules/dice";
import { toDice } from "../src/rules/formula";
import type { Character } from "../src/rules/persistence/character";
import { spendResource, startCombat } from "../src/rules/play";
import { heroes } from "./helpers/heroes";

const content = getContent();
const INSP = "resource.songweaver.inspiration";
const VM = "spell.songweaver.vicious-mockery";
/** Orin's stats from the quick build: STR −1, DEX +0, INT +2, WIL +2. */
const ORIN = { STR: -1, DEX: 0, INT: 2, WIL: 2 };
const at = (level: number, sub?: string, pass = 0): Character => {
  const h = heroes("class.songweaver", pass + 1, level).filter((x) => level < 3 || !sub || derive(content, x).subclass?.id === `subclass.songweaver.${sub}`)[pass];
  if (!h?.build.stats) throw new Error("no songweaver");
  Object.assign(h.build.stats.assign, ORIN);
  return h;
};
const sheetAt = (level: number, sub?: string, pass = 0): Sheet => derive(content, at(level, sub, pass));
const spell = (s: Sheet, id: string) => s.spells.known.find((x) => x.def.id === id);
const res = (s: Sheet, id: string) => s.resources.find((r) => r.def.id === id);
const names = (s: Sheet, tier: number | "utility") => s.spells.known.filter((x) => x.def.tier === tier).map((x) => x.def.name).sort();
const has = (s: Sheet, id: string) => s.features.some((f) => f.def.id === id && !f.replacedBy);

describe("Songweaver: the class table", () => {
  it("level 1 is the quick build: 13 HP, d8 Hit Die, Wind cantrips and Vicious Mockery 1d6+2", () => {
    const s = sheetAt(1);
    expect(s.hp.max).toBe(13);
    expect(s.hitDice.die).toBe("d8");
    expect(names(s, 0)).toEqual(["Breath of Life", "Razor Wind", "Vicious Mockery"]);
    expect(spell(s, VM)?.def.roll).toMatchObject({ dice: "1d6+INT", damageType: "psychic", ignoresArmor: true });
    expect(s.stats.INT).toBe(2);
    expect(s.mana).toBeUndefined();
    expect(s.saves.WIL.advantage).toBe(1);
    expect(s.saves.STR.advantage).toBe(-1);
  });

  it("Songweaver's Inspiration: 2×WIL charges, a Free Reaction that spends one", () => {
    const s = sheetAt(1);
    expect(res(s, INSP)?.max).toBe(4);
    const a = s.actions.find((x) => x.id === "action.songweaver.songweavers-inspiration");
    expect(a?.actions).toBe(0);
    expect(actionChips(s, a as NonNullable<typeof a>).map((c) => ("text" in c ? c.text : ""))).toEqual(["free", "1 Songweaver’s Inspiration"]);
  });

  it("level 2: 18 HP, 8 mana ((INT×3)+LVL), a second school with its cantrips and tier 1 spells", () => {
    const s = sheetAt(2);
    expect(s.hp.max).toBe(18);
    expect(s.mana?.max).toBe(8);
    expect(s.spells.schools).toEqual(["fire", "songweaver", "wind"]);
    expect(s.spells.maxTier).toBe(1);
    expect(names(s, 0).length).toBeGreaterThan(3);
    expect(s.spells.known.some((x) => x.def.school === "fire" && x.def.tier === 1)).toBe(true);
    expect(s.spells.known.some((x) => typeof x.def.tier === "number" && x.def.tier > 1)).toBe(false);
    // The school pick never offers Wind (already known) or a class's own list.
    expect(s.choices.find((c) => c.choice.id === "choice.songweaver.school")?.options.map((o) => o.id)).toEqual(["fire", "ice", "lightning", "necrotic", "radiant"]);
  });

  it("spell tiers follow the table: 2 at level 4, 3 at 6, 5 at 10, 9 at 18", () => {
    expect([2, 3, 4, 5, 6, 8, 10, 12, 14, 16, 17, 18, 20].map((l) => sheetAt(l, "snark").spells.maxTier)).toEqual([1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 8, 9, 9]);
  });

  it("I Know Just the Song: 1 Utility Spell from each school at 3, a 2nd from each at 6, all of them at 14", () => {
    const schoolsOf = (s: Sheet) => s.spells.known.filter((x) => x.def.tier === "utility").map((x) => x.def.school).sort();
    expect(schoolsOf(sheetAt(2))).toEqual([]);
    expect(schoolsOf(sheetAt(3, "snark"))).toEqual(["fire", "wind"]);
    expect(schoolsOf(sheetAt(6, "snark"))).toEqual(["fire", "fire", "wind", "wind"]);
    expect(new Set(names(sheetAt(6, "snark"), "utility")).size).toBe(4);
    expect(schoolsOf(sheetAt(14, "snark"))).toEqual(["fire", "fire", "fire", "wind", "wind", "wind"]);
    // The pick for the other school offers only that school's Utility Spells.
    const other = sheetAt(3, "snark").choices.find((c) => c.choice.id === "choice.songweaver.song-1.other");
    expect(other?.options.map((o) => content.spells.get(o.id)?.school)).toEqual(["fire", "fire", "fire"]);
  });

  it("Vicious Mockery: +3 damage every 5 levels", () => {
    const bonus = (l: number) => {
      const s = sheetAt(l, "courage");
      const v = spell(s, VM);
      return v ? spellDamageBonus(v.def, s.level, 0, s.scope) : -1;
    };
    expect([1, 4, 5, 9, 10, 15, 20].map(bonus)).toEqual([0, 0, 3, 3, 6, 9, 12]);
  });

  it("Quick Wit: rolling Initiative gives back 2 spent charges, never above the max", () => {
    const h = at(3, "courage");
    h.play.resources[INSP] = { current: 4 };
    spendResource(h, derive(content, h), INSP, 3);
    expect(res(derive(content, h), INSP)?.current).toBe(1);
    startCombat(h, derive(content, h), content.core, 12, 10);
    expect(res(derive(content, h), INSP)?.current).toBe(3);
    startCombat(h, derive(content, h), content.core, 12, 10);
    expect(res(derive(content, h), INSP)?.current).toBe(4);
  });

  it("Lyrical Weaponry picks at 4, 9, 13 and 17; A “People” Person gives 2 friends, each 1/Safe Rest", () => {
    const picked = (l: number) => sheetAt(l, "courage").features.filter((f) => f.def.id.startsWith("feature.songweaver.lyrical-weaponry.")).length;
    expect([3, 4, 9, 13, 17].map(picked)).toEqual([0, 1, 2, 3, 4]);
    const s = sheetAt(5, "courage");
    const friends = s.actions.filter((a) => a.id.startsWith("action.songweaver.people."));
    expect(friends.length).toBe(2);
    expect(friends.every((a) => a.limit?.max === 1 && a.limit.per === "safeRest")).toBe(true);
    expect(sheetAt(4, "courage").actions.some((a) => a.id.startsWith("action.songweaver.people."))).toBe(false);
  });

  it("Heroic Ballad adds 2 Songweaver's Inspiration charges", () => {
    const all = heroes("class.songweaver", 5, 4).map((h) => {
      Object.assign(h.build.stats?.assign ?? {}, ORIN);
      return derive(content, h);
    });
    const withBallad = all.find((s) => has(s, "feature.songweaver.lyrical-weaponry.heroic-ballad"));
    const without = all.find((s) => s.subclass?.id !== "subclass.songweaver.legends" && !has(s, "feature.songweaver.lyrical-weaponry.heroic-ballad"));
    // 2×WIL, plus 2 with Heroic Ballad (WIL may have grown at level 4).
    expect((res(withBallad as Sheet, INSP)?.max ?? 0) - 2 * (withBallad as Sheet).stats.WIL).toBe(2);
    expect((res(without as Sheet, INSP)?.max ?? 0) - 2 * (without as Sheet).stats.WIL).toBe(0);
  });

  it("Song of Domination: 2 actions, 1/encounter", () => {
    const s = heroes("class.songweaver", 5, 4).map((h) => derive(content, h)).find((x) => x.actions.some((a) => a.id === "action.songweaver.song-of-domination"));
    const a = s?.actions.find((x) => x.id === "action.songweaver.song-of-domination");
    expect(a?.actions).toBe(2);
    expect(a?.limit).toMatchObject({ max: 1, per: "encounter" });
  });
});

describe("Songweaver: the subclasses", () => {
  const cast = (s: Sheet, toggles: string[], dice: number[]) => {
    const v = spell(s, VM)?.def;
    if (!v?.roll) throw new Error("no Vicious Mockery");
    const bonus = spellDamageBonus(v, s.level, 0, s.scope);
    const formula = bonus ? `${v.roll.dice}+${bonus}` : v.roll.dice;
    // The spell as the Play tab rolls it (its dice with the hero's INT).
    const a = { id: VM, name: v.name, kind: "spell", text: "", sourceId: VM, actions: 1, range: v.range, roll: { kind: "damage", dice: toDice(formula, s.scope), formula, canMiss: true, canCrit: true, vicious: false } } as unknown as SheetAction;
    const options = optionsFor(s, "attack", { action: VM, tags: attackTags(a, undefined) }, {});
    const req: RollRequest = { kind: "attack", label: a.name, action: a, advantage: 0, rushed: 0, toggles, options };
    return { out: performRoll(s, req, scriptedRng(dice)), options, req };
  };

  it("Herald of Snark: Opportunistic Snark is a reaction (1 action) that doubles Vicious Mockery and can't miss", () => {
    const s = sheetAt(3, "snark");
    expect(s.actions.find((a) => a.id === "action.songweaver.snark.opportunistic-snark")).toMatchObject({ kind: "reaction", actions: 1 });
    const plain = cast(s, [], [4]);
    const snark = cast(s, ["roll.songweaver.snark.opportunistic-snark"], [4]);
    if (plain.out.kind !== "attack" || snark.out.kind !== "attack") throw new Error("not an attack");
    expect(plain.out.result.total).toBe(6); // 4 + INT 2
    expect(snark.out.result.total).toBe(12);
    const missed = cast(s, ["roll.songweaver.snark.opportunistic-snark"], [1]);
    expect(missed.out.kind === "attack" && missed.out.result.miss).toBe(false);
    expect(cast(s, [], [1]).out).toMatchObject({ result: { miss: true } });
  });

  it("Rhapsody of the Normal is decided after the roll and spends 1 Songweaver's Inspiration", () => {
    const s = heroes("class.songweaver", 6, 9).map((h) => derive(content, h)).find((x) => x.rollOptions.some((o) => o.id === "roll.songweaver.rhapsody-of-the-normal"));
    if (!s) throw new Error("no hero picked Rhapsody of the Normal");
    const plain = cast(s, [], [5]);
    expect(laterOptions(plain.req).map((v) => v.option.id)).toContain("roll.songweaver.rhapsody-of-the-normal");
    expect(plain.options.find((v) => v.option.id === "roll.songweaver.rhapsody-of-the-normal")?.option.after).toBe(true);
    expect(rollCosts(s, plain.req, plain.out).spend).toEqual([]);
    const on = cast(s, ["roll.songweaver.rhapsody-of-the-normal"], [5]);
    expect(rollCosts(s, on.req, on.out).spend).toEqual([{ resource: INSP, amount: 1 }]);
    // It changes no numbers.
    expect(on.out.kind === "attack" && plain.out.kind === "attack" && on.out.result.total === plain.out.result.total).toBe(true);
    // Never on another spell.
    const other = s.spells.known.find((x) => x.def.id !== VM && x.def.roll);
    expect(optionsFor(s, "attack", { action: other?.def.id ?? "", tags: [] }, {}).some((v) => v.option.id === "roll.songweaver.rhapsody-of-the-normal")).toBe(false);
  });

  it("Herald of Legends: the Exerts with a printed Reach carry it", () => {
    const a = (id: string) => sheetAt(11, "legends").actions.find((x) => x.id === `action.songweaver.legends.exert-${id}`)?.reach;
    expect(["the-aegis", "the-stiletto", "the-mender", "the-tactician", "the-warlord", "old-oakum"].map(a)).toEqual([undefined, "12", undefined, "12", "12", undefined]);
  });

  it("Herald of Snark 15: Words Like Swords makes the damage die a d12", () => {
    const s = sheetAt(15, "snark");
    const { out } = cast(s, [], [11]);
    if (out.kind !== "attack") throw new Error("not an attack");
    expect(out.result.dice[0]?.sides).toBe(12);
    // The die changes; INT 2 and +9 from High Levels stay.
    expect(out.result.total).toBe(11 + s.stats.INT + 9);
    expect(sheetAt(11, "snark").rollOptions.some((o) => o.id === "roll.songweaver.snark.words-like-swords")).toBe(false);
  });

  it("Herald of Singing Steel: Songwoven Blade adds Vicious Mockery's damage to melee attacks only", () => {
    const s = sheetAt(10, "singing-steel");
    const dagger = s.actions.find((a) => a.id === "attack.weapon.dagger");
    if (!dagger) throw new Error("no dagger");
    const ids = (g: string) => optionsFor(s, "attack", { group: g, action: dagger.id, tags: attackTags(dagger, g) }, {}).map((v) => v.option.id);
    expect(ids("melee")).toContain("roll.songweaver.singing-steel.songwoven-blade");
    expect(ids("ranged")).not.toContain("roll.songweaver.singing-steel.songwoven-blade");
    const options = optionsFor(s, "attack", { group: "melee", action: dagger.id, tags: attackTags(dagger, "melee") }, {});
    const total = (toggles: string[]) => {
      const out = performRoll(s, { kind: "attack", label: "Dagger", action: dagger, advantage: 0, rushed: 0, toggles, options }, scriptedRng([3, 5]));
      return out.kind === "attack" ? out.result.total : -1;
    };
    // Level 10: 1d6 (5) + INT 2 + 6 from High Levels.
    expect(total(["roll.songweaver.singing-steel.songwoven-blade"]) - total([])).toBe(13);
  });

  it("Herald of Legends loses Lyrical Weaponry and gains Legend's Tale and its Legends to Exert", () => {
    const s = sheetAt(17, "legends");
    expect(s.features.some((f) => f.def.id.startsWith("feature.songweaver.lyrical-weaponry.") && !f.replacedBy)).toBe(false);
    expect(s.choices.some((c) => c.choice.id.startsWith("choice.songweaver.lyrical-weaponry") && c.selected.length > 0)).toBe(false);
    expect(s.actions.find((a) => a.id === "action.songweaver.legends.legends-tale")).toMatchObject({ actions: 1, reach: "8" });
    const exert = (l: number) => sheetAt(l, "legends").actions.filter((a) => a.id.startsWith("action.songweaver.legends.exert-")).map((a) => a.name);
    expect(exert(3)).toEqual(["Exert: The Aegis", "Exert: The Stiletto"]);
    expect(exert(7).length).toBe(4);
    expect(exert(11).length).toBe(6);
    expect(sheetAt(11, "legends").actions.filter((a) => a.id.startsWith("action.songweaver.legends.exert-")).every((a) => a.kind === "reaction" && a.actions === 1)).toBe(true);
  });

  it("Herald of Torment 15: advantage on spells against Poisoned creatures is a tick box on spells", () => {
    const s = sheetAt(15, "torment");
    const { options } = cast(s, [], [3]);
    const weak = options.find((v) => v.option.id === "roll.songweaver.torment.weak-mind-easy-prey");
    expect(weak && optionTitle(weak.option)).toBe("Weak Mind, Easy Prey: advantage on your spells vs Poisoned creatures");
    expect(weak?.how).toBe("toggle");
    const dagger = s.actions.find((a) => a.id === "attack.weapon.dagger");
    expect(optionsFor(s, "attack", { group: "melee", action: "attack.weapon.dagger", tags: dagger ? attackTags(dagger, "melee") : [] }, {}).some((v) => v.option.id === "roll.songweaver.torment.weak-mind-easy-prey")).toBe(false);
    // Mind Worm is shown with Vicious Mockery on the Play tab.
    expect(s.features.find((f) => f.def.id === "feature.songweaver.torment.mind-worm")?.def.modifies).toEqual([VM]);
    expect(s.actions.find((a) => a.id === "action.songweaver.torment.tormented-mind")).toMatchObject({ actions: 1, limit: { max: 1, per: "encounter" } });
  });

  it("Herald of Courage 15: Chorus of Champions is a Free Reaction, 1/encounter", () => {
    const a = sheetAt(15, "courage").actions.find((x) => x.id === "action.songweaver.courage.chorus-of-champions");
    expect(a).toMatchObject({ kind: "reaction", actions: 0, limit: { max: 1, per: "encounter" } });
  });

  it("every Songweaver feature points at a page of Songweaver3.0.pdf", () => {
    const cls = content.classes.get("class.songweaver");
    const subs = [...content.subclasses.values()].filter((s) => s.classId === "class.songweaver");
    expect(subs.map((s) => s.name).sort()).toEqual(["Herald of Courage", "Herald of Legends", "Herald of Singing Steel", "Herald of Snark", "Herald of Torment"]);
    expect(subs.filter((s) => s.storyBased).map((s) => s.name)).toEqual(["Herald of Legends"]);
    const all = [...(cls?.features ?? []), ...Object.values(cls?.optionPools ?? {}).flat(), ...subs.flatMap((s) => s.features)];
    expect(all.length).toBeGreaterThan(60);
    for (const f of all) expect(f.source, f.id).toMatchObject({ file: "Songweaver3.0.pdf", status: "verified" });
  });
});
