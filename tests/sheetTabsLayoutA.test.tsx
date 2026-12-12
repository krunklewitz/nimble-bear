// Lab sheet v3, layout A, slice 3: Skills and Gear say things in words under plain headings.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { getContent } from "../src/data/content";
import { STAT_IDS } from "../src/data/schema";
import { derive } from "../src/rules/derive";
import type { Character } from "../src/rules/persistence/character";
import { SkillsTab } from "../src/ui/sheet/AbilitiesTab";
import { GearTab } from "../src/ui/sheet/GearTab";
import type { RollTarget } from "../src/ui/RollDialog";
import { heroes } from "./helpers/heroes";

const hero = () => {
  const h = heroes("class.commander", 1, 5)[0];
  if (!h) throw new Error("no hero");
  return h;
};

describe("the Skills tab, layout A", () => {
  afterEach(cleanup);

  it("each stat shows its save bonus, and advantage or disadvantage in words", () => {
    const h = hero();
    const sheet = derive(getContent(), h);
    const onRoll = vi.fn<(t: RollTarget) => void>();
    render(<SkillsTab sheet={sheet} character={h} update={() => undefined} onRoll={onRoll} />);
    const stats = screen.getByRole("region", { name: "Stats & saves" });
    for (const s of STAT_IDS) {
      const save = sheet.saves[s];
      const button = within(stats).getByRole("button", { name: new RegExp(`^${s}\\b`) });
      expect(button.textContent).toContain(`Save ${save.mod >= 0 ? "+" : ""}${save.mod}`.replace("+-", "-"));
      expect(/advantage/.test(button.textContent ?? "")).toBe(save.advantage !== 0);
      if (save.advantage < 0) expect(button.textContent).toContain("disadvantage");
    }
    // The class has a save with advantage and one with disadvantage, so both words are on show.
    expect(STAT_IDS.some((s) => sheet.saves[s].advantage > 0) && STAT_IDS.some((s) => sheet.saves[s].advantage < 0)).toBe(true);
    const first = STAT_IDS[0];
    fireEvent.click(within(stats).getByRole("button", { name: new RegExp(`^${first}\\b`) }));
    expect(onRoll).toHaveBeenCalledWith(expect.objectContaining({ kind: "save", label: `${first} save`, modifier: sheet.saves[first].mod, baseAdvantage: sheet.saves[first].advantage }));
    // The other numbers are labelled, one each.
    for (const label of ["Speed", "Initiative", "Size", "Save DC", "KEY"]) expect(within(stats).getByText(label)).toBeTruthy();
  });

  it("every skill rolls its check", () => {
    const h = hero();
    const sheet = derive(getContent(), h);
    const onRoll = vi.fn<(t: RollTarget) => void>();
    render(<SkillsTab sheet={sheet} character={h} update={() => undefined} onRoll={onRoll} />);
    const skills = screen.getByRole("region", { name: "Skills" });
    expect(within(skills).getAllByRole("button")).toHaveLength(sheet.skills.length);
    const sk = sheet.skills[0];
    if (!sk) throw new Error("no skill");
    fireEvent.click(within(skills).getByRole("button", { name: new RegExp(`^${sk.name}`) }));
    expect(onRoll).toHaveBeenCalledWith(expect.objectContaining({ kind: "check", skill: sk.id, modifier: sk.total }));
  });
});

describe("the Gear tab, layout A", () => {
  afterEach(cleanup);

  function open(readOnly = false) {
    let h = hero();
    const labels: string[] = [];
    const update = (label: string, fn: (d: Character) => void) => {
      labels.push(label);
      const next = structuredClone(h);
      fn(next);
      h = next;
    };
    render(<GearTab sheet={derive(getContent(), h)} character={h} update={update} onRoll={() => undefined} readOnly={readOnly} />);
    return { first: h.play.inventory[0], labels, now: () => h };
  }

  it("groups what's carried, adding an item, and money; quantity buttons say what they do", () => {
    const { first, labels, now } = open();
    if (!first) throw new Error("no gear");
    const carried = screen.getByRole("region", { name: "Carried" });
    expect(within(carried).getByText(/\d+\/\d+ inventory slots · Core Rules p\.20/)).toBeTruthy();
    expect(within(carried).getByText(new RegExp(`^${first.name}`))).toBeTruthy();
    expect(screen.getByRole("region", { name: "Add an item" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Money" })).getByLabelText("Gold (gp)")).toBeTruthy();
    const more = within(carried).getByRole("button", { name: `One more ${first.name}` });
    expect(more.textContent).toBe("+ One more");
    fireEvent.click(more);
    expect(labels).toEqual([`${first.name} +1`]);
    expect(now().play.inventory[0]?.qty).toBe(first.qty + 1);
    expect(within(carried).getByRole("button", { name: `One fewer ${first.name}` }).textContent).toBe(first.qty <= 1 ? "− Drop it" : "− One fewer");
  });

  it("the GM's read-only view can't add items", () => {
    open(true);
    expect(screen.getByRole("region", { name: "Carried" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Add an item" })).toBeNull();
  });
});
