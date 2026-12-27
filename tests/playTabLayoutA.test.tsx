// Lab sheet v3, layout A (chosen by the user 2026-12-12): the Play tab files every option once, under when it's
// used: My turn, Reactions, Always on, Out of combat.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { getContent } from "../src/data/content";
import { combatFeatures } from "../src/rules/combat";
import { derive } from "../src/rules/derive";
import { isAttack, REACTIONS } from "../src/rules/play";
import { featureWhens, outOfCombatFeatures, playCounts, playFeatures, spellWhen } from "../src/rules/playGroups";
import { createMockPlatform } from "../src/platform/mock";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { AbilitiesTab } from "../src/ui/sheet/AbilitiesTab";
import { PlayTab } from "../src/ui/sheet/PlayTab";
import type { RollTarget } from "../src/ui/RollDialog";
import { CLASSES, heroes } from "./helpers/heroes";

const spell = (name: string) => {
  const s = [...getContent().spells.values()].find((x) => x.name === name);
  if (!s) throw new Error(`no spell ${name}`);
  return s;
};

describe("when an option is used (rules/playGroups)", () => {
  it("files spells by their printed restriction and casting time", () => {
    // "Castable only while Defending.": cast on someone else's turn.
    expect(spellWhen(spell("Twitch Curse"))).toBe("reaction");
    // Costs actions: your turn.
    expect(spellWhen(spell("Misery"))).toBe("turn");
    // A casting time in actions ("5 Actions") is still a turn's work.
    expect(spellWhen(spell("Dragonform"))).toBe("turn");
    // "1 Day": between fights.
    expect(spellWhen(spell("Redeem"))).toBe("out");
    for (const s of getContent().spells.values()) {
      if (/^Reaction:/.test(s.restriction ?? "")) expect(spellWhen(s), s.name).toBe("reaction");
      if (s.actions !== undefined && !s.restriction) expect(spellWhen(s), s.name).toBe("turn");
    }
  });

  it("every class at every level: each feature lands in a group, and the chips' counts add up", () => {
    for (const cls of CLASSES) {
      for (const level of [1, 5, 12, 20]) {
        const hero = heroes(cls, 1, level)[0];
        if (!hero) throw new Error("no hero");
        const sheet = derive(getContent(), hero);
        const attacks = sheet.actions.filter((a) => a.kind !== "passive" && isAttack(a)).length;
        const counts = playCounts(sheet, attacks, REACTIONS.length);
        const feats = playFeatures(sheet);
        for (const x of feats) expect(featureWhens(x).length, x.feature.def.name).toBeGreaterThan(0);
        const total = attacks + REACTIONS.length + feats.reduce((n, x) => n + featureWhens(x).length, 0) + sheet.spells.known.length + outOfCombatFeatures(sheet).length;
        expect(counts.turn + counts.reaction + counts.always + counts.out, `${cls} ${level}`).toBe(total);
        // Nothing is dropped without a home: a combat feature left off the cards is an attack's own feature
        // (listed under Attacks) or an option listed on an attack's card.
        for (const x of combatFeatures(sheet)) {
          if (feats.some((f) => f.feature.def.id === x.feature.def.id)) continue;
          expect(x.attacks.length > 0 || x.feature.pool !== undefined, x.feature.def.name).toBe(true);
        }
      }
    }
    // Derives 24 heroes: allow for a busy machine (it sat right at the 5 s default).
  }, 30000);

  it("a reaction is under Reactions even when it's only a use counter (audit 2026-12-13: Pocket Sand was under Always on)", () => {
    let counters = 0;
    for (const cls of CLASSES) {
      for (const hero of heroes(cls, 2, 20)) {
        for (const x of playFeatures(derive(getContent(), hero))) {
          const acts = x.single ? [x.single] : x.actions;
          if (!acts.some((act) => act.kind === "reaction")) continue;
          expect(featureWhens(x), x.feature.def.name).toContain("reaction");
          if (acts.every((act) => !act.roll && !act.actions)) counters++;
        }
      }
    }
    expect(counters).toBeGreaterThan(0);
  }, 30000);
});

describe("the Play tab, layout A", () => {
  afterEach(cleanup);

  function open(readOnly = false) {
    const hero = heroes("class.hexbinder", 1, 6)[0];
    if (!hero) throw new Error("no hero");
    const sheet = derive(getContent(), hero);
    const onRoll = vi.fn<(t: RollTarget) => void>();
    render(
      <PlatformProvider platform={createMockPlatform()}>
        <fieldset className="sheet readonly-sheet" disabled={readOnly}>
          <PlayTab sheet={sheet} character={hero} update={() => undefined} onRoll={onRoll} readOnly={readOnly} />
        </fieldset>
      </PlatformProvider>,
    );
    return { hero, sheet, onRoll };
  }
  const chip = (name: RegExp) => screen.getByRole("button", { name });
  const cardNames = () => [...document.querySelectorAll(".option-card > details > summary .row-name")].map((e) => (e.textContent ?? "").replace(/\s*✦.*$/, "").trim());

  it("the sub-tabs come first on the tab, above set-aside dice (user request 2026-12-17)", () => {
    const hero = heroes("class.berserker", 1, 5)[0];
    if (!hero) throw new Error("no hero");
    const { container } = render(
      <PlatformProvider platform={createMockPlatform()}>
        <PlayTab sheet={derive(getContent(), hero)} character={hero} update={() => undefined} onRoll={() => undefined} />
      </PlatformProvider>,
    );
    expect(container.querySelector(".play-tab")?.firstElementChild?.getAttribute("aria-label")).toBe("Show options for");
    expect(screen.getByRole("group", { name: "Fury Dice set aside" })).toBeTruthy();
  });

  it("a large counter for every class currency that isn't set-aside dice, on every sub-tab (user request 2026-12-17)", () => {
    for (const cls of CLASSES) {
      const hero = heroes(cls, 1, 20)[0];
      if (!hero) throw new Error("no hero");
      const sheet = derive(getContent(), hero);
      render(
        <PlatformProvider platform={createMockPlatform()}>
          <PlayTab sheet={sheet} character={hero} update={() => undefined} onRoll={() => undefined} />
        </PlatformProvider>,
      );
      for (const c of [/^My turn \d+$/, /^Reactions \d+$/, /^Always on \d+$/, /^Out of combat \d+$/]) {
        fireEvent.click(chip(c));
        const names = [...document.querySelectorAll(".big-counter-name")].map((e) => e.textContent);
        // Charges held inside another counter for one combat (Quick Wit) show on that counter, not as their own.
        expect(names, cls).toEqual(sheet.resources.filter((r) => !r.pool && !r.def.regainsInto && !(r.def.onlyWhenHeld && r.current === 0)).map((r) => r.def.name));
      }
      cleanup();
    }
  }, 30000);

  it("a large counter spends and adds one, and stops at 0 and the maximum", () => {
    const hero = structuredClone(heroes("class.zephyr", 1, 5)[0]);
    if (!hero) throw new Error("no hero");
    const id = "resource.zephyr.momentum";
    const at = (n: number) => {
      cleanup();
      hero.play.resources[id] = { current: n };
      render(
        <PlatformProvider platform={createMockPlatform()}>
          <PlayTab sheet={derive(getContent(), hero)} character={hero} update={(_label, change) => change(hero)} onRoll={() => undefined} />
        </PlatformProvider>,
      );
      const box = within(screen.getByRole("group", { name: "Momentum counter" }));
      return { minus: box.getByRole("button", { name: "Momentum: spend 1" }) as HTMLButtonElement, plus: box.getByRole("button", { name: "Momentum: add 1" }) as HTMLButtonElement };
    };
    const max = derive(getContent(), hero).resources.find((r) => r.def.id === id)?.max ?? 0;
    expect(max).toBeGreaterThan(2);
    fireEvent.click(at(2).minus);
    expect(hero.play.resources[id]?.current).toBe(1);
    fireEvent.click(at(1).plus);
    expect(hero.play.resources[id]?.current).toBe(2);
    expect(at(0).minus.disabled).toBe(true);
    expect(at(max).plus.disabled).toBe(true);
  });

  it("My turn: attacks, class actions and spells, with the roll and cost as labelled badges", () => {
    const { sheet, onRoll } = open();
    expect(chip(/^My turn \d+$/).getAttribute("aria-pressed")).toBe("true");
    const attacks = screen.getByRole("region", { name: "Attacks" });
    const hex = within(attacks).getByText("Hex").closest("li") as HTMLElement;
    expect(within(hex).getByText("1d4")).toBeTruthy();
    expect(within(hex).getByText("1 action")).toBeTruthy();
    fireEvent.click(within(hex).getByRole("button", { name: "Roll" }));
    expect(onRoll).toHaveBeenCalledWith(expect.objectContaining({ label: "Hex", kind: "attack" }));
    // Spells sit under plain tier headings, each with its mana and action cost.
    const spells = screen.getByRole("region", { name: "Spells" });
    const turnSpells = sheet.spells.known.filter((s) => spellWhen(s.def) === "turn");
    expect(within(spells).getAllByRole("button", { name: "Cast" })).toHaveLength(turnSpells.length);
    expect(within(spells).getByText(/^Tier 1 · 1 mana$/)).toBeTruthy();
    // No symbols to decode.
    expect(document.querySelector(".play-tab")?.textContent).not.toMatch(/\d◆/);
  });

  it("each option is listed once: Afflictions are on Hex's card, not cards of their own", () => {
    const { sheet } = open();
    const afflictions = sheet.features.filter((f) => f.pool === "hexbinder.afflictions").map((f) => f.def.name);
    expect(afflictions.length).toBeGreaterThan(0);
    const seen: string[] = [];
    for (const c of [/^My turn \d+$/, /^Reactions \d+$/, /^Always on \d+$/, /^Out of combat \d+$/]) {
      fireEvent.click(chip(c));
      seen.push(...cardNames());
    }
    for (const a of afflictions) expect(seen, a).not.toContain(a);
    // No card twice, on any chip. (Hex the feature isn't listed beside Hex the attack.)
    expect(seen.filter((n, i) => seen.indexOf(n) !== i)).toEqual([]);
    fireEvent.click(chip(/^My turn \d+$/));
    const box = screen.getByRole("group", { name: "Afflictions" });
    for (const a of afflictions) expect(within(box).getByText(a)).toBeTruthy();
    expect(within(box).getByText(/Afflict 1 creature at a time/)).toBeTruthy();
  });

  it("an Affliction with its own ability keeps its Use button and counter on Hex's card (audit 2026-12-13: Doomed)", () => {
    const content = getContent();
    const hero = heroes("class.hexbinder", 8, 20).find((h) => derive(content, h).actions.some((act) => act.id === "action.hexbinder.afflictions.doomed"));
    if (!hero) throw new Error("no Hexbinder with Doomed");
    const sheet = derive(content, hero);
    const onRoll = vi.fn<(t: RollTarget) => void>();
    render(
      <PlatformProvider platform={createMockPlatform()}>
        <div className="sheet">
          <PlayTab sheet={sheet} character={hero} update={() => undefined} onRoll={onRoll} readOnly={false} />
        </div>
      </PlatformProvider>,
    );
    const box = screen.getByRole("group", { name: "Afflictions" });
    const row = within(box).getByText("Doomed").closest("li") as HTMLElement;
    expect(row.textContent).toMatch(/Uses \(0\/\d+\)/);
    fireEvent.click(within(row).getByRole("button", { name: "Use Doomed" }));
    expect(onRoll).toHaveBeenCalledTimes(1);
    // Every ability the hero has is somewhere on the Play tab: none is left without a button.
    const labels = new Set<string>();
    for (const c of [/^My turn \d+$/, /^Reactions \d+$/, /^Always on \d+$/, /^Out of combat \d+$/]) {
      fireEvent.click(chip(c));
      for (const e of document.querySelectorAll(".play-tab .option-card, .play-tab .reference-rows li")) labels.add(e.textContent ?? "");
    }
    const all = [...labels].join("\n");
    for (const act of sheet.actions.filter((x) => x.kind !== "passive")) expect(all, act.name).toContain(act.name);
  }, 30000);

  it("Reactions: the four heroic reactions and spells cast while Defending; they aren't under My turn", () => {
    const { sheet } = open();
    const reactionSpells = sheet.spells.known.filter((s) => spellWhen(s.def) === "reaction").map((s) => s.def.name);
    expect(reactionSpells).toContain("Twitch Curse");
    expect(cardNames()).not.toContain("Twitch Curse");
    fireEvent.click(chip(/^Reactions \d+$/));
    for (const r of REACTIONS) expect(screen.getByRole("button", { name: r })).toBeTruthy();
    expect(cardNames()).toContain("Twitch Curse");
    expect(screen.getAllByText(/Reduce incoming damage from a single attack by your Defense/).length).toBeGreaterThan(0);
  });

  it("Out of combat: abilities for between fights keep their Use buttons and counters", () => {
    const { onRoll } = open();
    fireEvent.click(chip(/^Out of combat \d+$/));
    const bones = screen.getByText("Consult the BONES").closest("li") as HTMLElement;
    expect(within(bones).getByText(/Uses \(0\/1\)/)).toBeTruthy();
    fireEvent.click(within(bones).getByRole("button", { name: "Use" }));
    expect(onRoll).toHaveBeenCalledWith(expect.objectContaining({ label: "Consult the BONES" }));
  });

  it("Always on: features with nothing to press, then conditions and situations", () => {
    open();
    fireEvent.click(chip(/^Always on \d+$/));
    const always = screen.getByRole("region", { name: "Always on" });
    expect(within(always).getByText("Haunted")).toBeTruthy();
    expect(within(always).queryByRole("button", { name: /^(Use|Roll|Cast)$/ })).toBeNull();
    expect(screen.getByRole("combobox", { name: "Add a condition" })).toBeTruthy();
  });

  it("Soothsayer has a button that rolls the Futuresight Dice (audit 2026-12-17: nothing filled them)", () => {
    const { onRoll } = open();
    // On its card, and beside the dice at the top.
    const buttons = screen.getAllByRole("button", { name: "Roll Futuresight Dice" });
    fireEvent.click(buttons[0] as HTMLElement);
    expect(onRoll).toHaveBeenCalledWith(expect.objectContaining({ label: "Roll Futuresight Dice" }));
  });

  it("the chips' counts match what each shows", () => {
    open();
    for (const c of [/^My turn \d+$/, /^Reactions \d+$/, /^Always on \d+$/, /^Out of combat \d+$/]) {
      fireEvent.click(chip(c));
      const n = Number(chip(c).querySelector(".when-count")?.textContent);
      expect(cardNames().length, String(c)).toBe(n);
    }
  });

  it("the GM's read-only view can still switch groups and open cards", () => {
    open(true);
    fireEvent.click(chip(/^Reactions \d+$/));
    expect(cardNames()).toContain("Defend");
    expect(screen.queryByRole("combobox", { name: "Add a condition" })).toBeNull();
    fireEvent.click(chip(/^Always on \d+$/));
    expect(screen.queryByRole("combobox", { name: "Add a condition" })).toBeNull();
    expect(cardNames()).toContain("Haunted");
  });

  it("the Abilities tab is for reading: nothing to press there", () => {
    const hero = heroes("class.hexbinder", 1, 6)[0];
    if (!hero) throw new Error("no hero");
    render(<AbilitiesTab sheet={derive(getContent(), hero)} character={hero} update={() => undefined} onRoll={() => undefined} />);
    expect(screen.getByText("Consult the BONES")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Use|Roll)$/ })).toBeNull();
    expect(screen.getByText(/find it on the Play tab/)).toBeTruthy();
  });

  it("quick filter narrows Play and Reference items and clears back to the full list", () => {
    open();
    const before = cardNames().length;
    const filter = screen.getByRole("searchbox", { name: "Filter Play options" });
    fireEvent.change(filter, { target: { value: "hex" } });
    expect(cardNames()).toContain("Hex");
    expect(cardNames().length).toBeLessThan(before);
    fireEvent.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(cardNames().length).toBe(before);

    cleanup();
    const hero = heroes("class.hexbinder", 1, 6)[0];
    if (!hero) throw new Error("no hero");
    render(<AbilitiesTab sheet={derive(getContent(), hero)} character={hero} update={() => undefined} onRoll={() => undefined} />);
    const refFilter = screen.getByRole("searchbox", { name: "Filter reference features" });
    fireEvent.change(refFilter, { target: { value: "BONES" } });
    expect(screen.getByText("Consult the BONES")).toBeTruthy();
    expect(screen.queryByText("Haunted")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(screen.getByText("Haunted")).toBeTruthy();
  });
});
