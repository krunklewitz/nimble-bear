// Lab character sheet v2 (approved 2026-12-10): five tabs, Rest in the header, action circles and End turn beside the
// HP bar, quick actions (Move, Assess, Grapple; Core Rules 3.2 PDF 8, printed 14, and PDF 6, printed 10), reactions
// you tap again to take back, and folding sections with a Rules link.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { getContent } from "../src/data/content";
import { derive } from "../src/rules/derive";
import type { Character } from "../src/rules/persistence/character";
import { CURRENT_SCHEMA_VERSION } from "../src/rules/persistence/migrations";
import { emptyMeta } from "../src/rules/persistence/loadDecision";
import { assessedSkills, endCombat, spendActions, spendReaction, takeAssess, unspendReaction } from "../src/rules/play";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { heroes } from "./helpers/heroes";

const zephyr = (inCombat: boolean): Character => {
  const hero = heroes("class.zephyr", 1, 20)[0];
  if (!hero) throw new Error("no hero");
  const c = structuredClone({ ...hero, id: "h1", name: "Vex" });
  if (inCombat) c.play.combat = { active: true, round: 1, actions: 3, attacks: {}, reactionsUsed: [] };
  return c;
};

describe("quick action and reaction rules", () => {
  it("Assess spends an action and uses the skill up until the encounter ends", () => {
    const c = zephyr(true);
    takeAssess(c, "might");
    expect(c.play.combat.actions).toBe(2);
    expect(assessedSkills(c)).toEqual(["might"]);
    endCombat(c, derive(getContent(), c));
    expect(assessedSkills(c)).toEqual([]);
  });

  it("spending actions counts only in combat, never below 0", () => {
    const c = zephyr(true);
    spendActions(c, 5);
    expect(c.play.combat.actions).toBe(0);
    const out = zephyr(false);
    spendActions(out, 1);
    expect(out.play.combat.actions).toBe(3);
  });

  it("a reaction taken back is unused again and its action comes back", () => {
    const c = zephyr(true);
    const sheet = derive(getContent(), c);
    spendReaction(c, sheet, "Help");
    expect(c.play.combat).toMatchObject({ actions: 2, reactionsUsed: ["Help"] });
    unspendReaction(c, sheet, "Help");
    expect(c.play.combat).toMatchObject({ actions: 3, reactionsUsed: [] });
  });
});

async function open(inCombat: boolean) {
  const store = createMemoryStore();
  await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: zephyr(inCombat), meta: emptyMeta() });
  render(
    <PlatformProvider platform={createMockPlatform()}>
      <LibraryProvider version="0.9.18" store={store}>
        <App version="0.9.18" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Vex/ }));
  await screen.findByRole("heading", { name: "Vex" });
}
const actionsLeft = () => screen.getByRole("group", { name: /actions left/ }).getAttribute("aria-label");

describe("the sheet v2 layout", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("has six tabs (Rolls added 2026-12-11), a line about the hero, and Rest in the header", async () => {
    await open(false);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Play", "Reference", "Skills", "Gear", "Rolls", "Hero"]);
    expect(screen.getByText(/Zephyr \d+ · Speed \d+ · Hit Dice/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "⛺ Rest" }));
    const rest = screen.getByRole("dialog", { name: "Rest" });
    expect(within(rest).getByRole("button", { name: "Safe Rest" })).toBeTruthy();
    // Two labelled boxes, each with its own buttons (sheet v3, layout A).
    const field = within(rest).getByRole("region", { name: "Field Rest" });
    expect(within(field).getByRole("button", { name: "Catch Breath" })).toBeTruthy();
    expect(within(field).getByRole("button", { name: "Make Camp" })).toBeTruthy();
    expect(within(field).getByLabelText(/Hit Dice to spend/)).toBeTruthy();
    expect(within(within(rest).getByRole("region", { name: "Safe Rest" })).getByRole("button", { name: "Safe Rest" })).toBeTruthy();
  });

  it("the Hero tab: level, notes, table rules and backups under plain headings, nothing lost", async () => {
    await open(false);
    fireEvent.click(screen.getByRole("tab", { name: "Hero" }));
    expect(within(screen.getByRole("region", { name: "Level" })).getByRole("button", { name: /^Highest level reached$/ })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Level" })).getByRole("button", { name: "Undo last level" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Notes" })).getByRole("textbox", { name: "Notes" })).toBeTruthy();
    const rules = screen.getByRole("region", { name: "Table rules & adjustments" });
    for (const label of ["Defense", "Initiative", "Max HP", "Speed", "Max Wounds", "Max Hit Dice", "Save DC", "Inventory slots"]) expect(within(rules).getByRole("spinbutton", { name: `Override ${label}` })).toBeTruthy();
    fireEvent.change(within(rules).getByRole("spinbutton", { name: "Override Speed" }), { target: { value: "9" } });
    expect(await within(rules).findByText("overridden")).toBeTruthy();
    expect(screen.getByText(/Speed 9 ·/)).toBeTruthy();
    const backups = screen.getByRole("region", { name: "Backups" });
    for (const name of ["Snapshots", "Copy as text", "Remove from this computer"]) expect(within(backups).getByRole("button", { name })).toBeTruthy();
  });

  it("the header buttons say what they do, and Defense is labelled (sheet v3, layout A)", async () => {
    await open(false);
    expect(screen.getByRole("button", { name: "Back to the main menu" }).textContent).toBe("← Menu");
    expect(screen.getByRole("button", { name: "Nothing to undo" }).textContent).toBe("↶ Undo");
    const save = screen.getByRole("button", { name: /^Save file/ });
    expect(save.textContent).toMatch(/not saved|saved/);
    fireEvent.click(save);
    expect(screen.getByRole("button", { name: "Save character file" })).toBeTruthy();
    expect(screen.getByLabelText(/^Defense \d+$/).textContent).toMatch(/^Defense \d+$/);
    // The players' Creatures card is retired (Lab v0.9.45).
    expect(screen.queryByRole("region", { name: "Creatures the GM has shown" })).toBeNull();
  });

  it("action circles beside the HP bar spend and give back actions, with End turn", async () => {
    await open(true);
    expect(actionsLeft()).toBe("3 actions left");
    expect(screen.getByText("3 actions left")).toBeTruthy();
    const circles = within(screen.getByRole("group", { name: /actions left/ })).getAllByRole("button");
    fireEvent.click(circles[2] as HTMLElement);
    expect(actionsLeft()).toBe("2 actions left");
    fireEvent.click(within(screen.getByRole("group", { name: /actions left/ })).getAllByRole("button")[2] as HTMLElement);
    expect(actionsLeft()).toBe("3 actions left");
    expect(screen.getByRole("button", { name: "End turn" })).toBeTruthy();
  });

  it("Move spends an action; Assess asks what and which skill, then rolls a DC 10 check", async () => {
    await open(true);
    fireEvent.click(screen.getByRole("button", { name: /^Move \d+$/ }));
    expect(actionsLeft()).toBe("2 actions left");
    // With Dialog Box Rolls, the window opens first; cancelling it costs nothing (audit 2026-12-11).
    fireEvent.click(screen.getByRole("button", { name: "1-Click Rolls" }));
    fireEvent.click(screen.getByRole("button", { name: "Assess ▾" }));
    const menu = screen.getByRole("menu", { name: "Assess" });
    fireEvent.click(within(menu).getByRole("menuitemradio", { name: /Create an Opening/ }));
    fireEvent.click(within(menu).getByRole("button", { name: /^Might/ }));
    const dialog = screen.getByRole("dialog", { name: /Assess: Create an Opening \(Might, DC 10\)/ });
    expect(actionsLeft()).toBe("2 actions left");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(actionsLeft()).toBe("2 actions left");
    fireEvent.click(screen.getByRole("button", { name: "Assess ▾" }));
    const again = screen.getByRole("menu", { name: "Assess" });
    fireEvent.click(within(again).getByRole("menuitemradio", { name: /Create an Opening/ }));
    expect(within(again).getByRole("button", { name: /^Might/ }).textContent).not.toContain("✓");
    fireEvent.click(within(again).getByRole("button", { name: /^Might/ }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    // With 1-Click Rolls, one tap rolls and pays.
    fireEvent.click(screen.getByRole("button", { name: "Dialog Box Rolls" }));
    fireEvent.click(screen.getByRole("button", { name: "Assess ▾" }));
    const third = screen.getByRole("menu", { name: "Assess" });
    fireEvent.click(within(third).getByRole("menuitemradio", { name: /Create an Opening/ }));
    fireEvent.click(within(third).getByRole("button", { name: /^Might/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await within(await screen.findByRole("region", { name: "Roll result" })).findByText(/Assess: Create an Opening/, { selector: "strong" });
    await waitFor(() => expect(actionsLeft()).toBe("1 actions left"));
  });

  it("the headings say Heroic Actions (your turn) and Heroic Reactions (others' turns), whatever the turn", async () => {
    await open(true);
    // Sheet v3 (layout A): the two headings are under the My turn and Reactions chips.
    const title = (label: string) => {
      const head = document.querySelector(`section.play-group[aria-label="${label}"] .play-group-head`);
      return `${head?.querySelector(".section-title")?.textContent} (${head?.querySelector(".section-note")?.textContent})`;
    };
    expect(title("Combat")).toBe("Heroic Actions (on your turn only)");
    fireEvent.click(screen.getByRole("button", { name: /^Reactions \d+$/ }));
    expect(title("Reactions")).toBe("Heroic Reactions (only on others' turns)");
    fireEvent.click(screen.getByRole("button", { name: /^My turn \d+$/ }));
    fireEvent.click(screen.getByRole("button", { name: "End turn" }));
    // Ending the turn doesn't switch what's shown (the tracker can be wrong).
    expect(title("Combat")).toBe("Heroic Actions (on your turn only)");
    expect(screen.getByRole("button", { name: "Start my turn" })).toBeTruthy();
  });

  it("a reaction tapped again is taken back", async () => {
    await open(true);
    fireEvent.click(screen.getByRole("button", { name: /^Reactions \d+$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    expect(actionsLeft()).toBe("2 actions left");
    fireEvent.click(screen.getByRole("button", { name: "Help (used this round)" }));
    expect(actionsLeft()).toBe("3 actions left");
    expect(screen.getByRole("button", { name: "Help" })).toBeTruthy();
  });

  it("the Rules link shows the rules and leaves the reactions in view", async () => {
    await open(true);
    fireEvent.click(screen.getByRole("button", { name: /^Reactions \d+$/ }));
    const section = screen.getByRole("region", { name: "Reactions" });
    fireEvent.click(within(section).getByRole("button", { name: "Reactions rules" }));
    expect(within(section).getByText(/Core Rules p.13, p.15/)).toBeTruthy();
    expect(within(section).getByRole("button", { name: "Defend" })).toBeTruthy();
    // The link hides them again.
    fireEvent.click(within(section).getByRole("button", { name: "Reactions rules" }));
    expect(within(section).queryByText(/Core Rules p.13, p.15/)).toBeNull();
  });
});
