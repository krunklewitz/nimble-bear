// The sheet's Rolls tab (Lab, user request 2026-12-11): simple dice rolls and the roll log for players.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { addDie, readSimpleDice, simpleRoll } from "../src/app/simpleRoll";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { DiceTray, RollMessage } from "../src/platform/types";
import { scriptedRng } from "../src/rules/dice";
import { CURRENT_SCHEMA_VERSION } from "../src/rules/persistence/migrations";
import { emptyMeta } from "../src/rules/persistence/loadDecision";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { heroes } from "./helpers/heroes";

describe("simple dice", () => {
  it("reads dice and numbers, and says plainly what's wrong", () => {
    expect(readSimpleDice("2d6 + 3")).toEqual({ spec: { groups: [{ count: 2, sides: 6, tens: false }], flat: 3 } });
    expect("spec" in readSimpleDice("1d20-1")).toBe(true);
    expect("spec" in readSimpleDice("1d100")).toBe(true);
    expect(readSimpleDice("")).toMatchObject({ error: expect.stringMatching(/Type dice/) });
    expect(readSimpleDice("STR+2")).toMatchObject({ error: expect.stringMatching(/dice and numbers only/) });
    expect(readSimpleDice("5")).toMatchObject({ error: expect.stringMatching(/at least one die/) });
    expect(readSimpleDice("60d6")).toMatchObject({ error: expect.stringMatching(/At most 50/) });
    expect(readSimpleDice("1d1000")).toMatchObject({ error: expect.stringMatching(/d2 to d100/) });
  });

  it("tapping a die adds one more of it, or adds it", () => {
    expect(addDie("1d20", 20)).toBe("2d20");
    expect(addDie("2d6+3", 8)).toBe("2d6+1d8+3");
    expect(addDie("", 6)).toBe("1d6");
    expect(addDie("nonsense", 4)).toBe("1d4");
  });

  it("adds the dice and the modifier", () => {
    const r = simpleRoll({ groups: [{ count: 2, sides: 6, tens: false }], flat: 3 }, scriptedRng([4, 5]));
    expect(r).toMatchObject({ total: 12, summary: "2d6+3 → 12", detail: ["Dice: 4, 5", "Modifier: +3"] });
  });
});

describe("Rolls tab", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("rolls simple dice, shares them, and shows them in the roll log with others' rolls", async () => {
    const hero = heroes("class.hexbinder", 1, 20)[0];
    if (!hero) throw new Error("no hero");
    const store = createMemoryStore();
    await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: { ...hero, id: "h1", name: "Vex" }, meta: emptyMeta() });
    const platform = createMockPlatform();
    const sent: RollMessage[] = [];
    platform.sendRoll = async (m) => void sent.push(m);
    render(
      <PlatformProvider platform={platform}>
        <LibraryProvider version="0.9.9" store={store}>
          <App version="0.9.9" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Vex/ }));
    fireEvent.click(await screen.findByRole("tab", { name: "Rolls" }));
    const dice = screen.getByRole("textbox", { name: "Dice" }) as HTMLInputElement;
    expect(dice.value).toBe("1d20");
    fireEvent.click(within(screen.getByRole("group", { name: "Add a die" })).getByRole("button", { name: "d20" }));
    expect(dice.value).toBe("2d20");
    fireEvent.change(dice, { target: { value: "2d6+3" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Show to" }), { target: { value: "gm" } });
    fireEvent.click(screen.getByRole("button", { name: "Roll 2d6+3" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ character: "Vex", label: "Dice roll", privacy: "gm" });
    expect(sent[0]?.total).toBeGreaterThanOrEqual(5);
    expect(sent[0]?.total).toBeLessThanOrEqual(15);
    const logList = document.querySelector("#roll-log .roll-log, .roll-log");
    expect(logList?.textContent).toMatch(/Vex: Dice roll/);
    expect(logList?.textContent).toMatch(/GM only/);
    // A bad formula can't be rolled, and says why.
    fireEvent.change(dice, { target: { value: "STR+2" } });
    expect(screen.getByText(/dice and numbers only/)).toBeTruthy();
    expect((screen.getByRole("button", { name: /^Roll/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("with a dice tray in the room (Dice+ version), simple dice are thrown there and none are drawn in the window", async () => {
    const hero = heroes("class.hexbinder", 1, 20)[0];
    if (!hero) throw new Error("no hero");
    const store = createMemoryStore();
    await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: { ...hero, id: "h1", name: "Vex" }, meta: emptyMeta() });
    const thrown: { count: number; sides: number }[][] = [];
    const tray: DiceTray = {
      name: "Dice+",
      available: async () => true,
      throwDice: async (groups) => {
        thrown.push(groups.map((g) => ({ count: g.count, sides: g.sides })));
        return groups.map((g) => Array.from({ length: g.count }, () => 4));
      },
    };
    const platform = createMockPlatform({ diceTray: tray });
    const sent: RollMessage[] = [];
    platform.sendRoll = async (m) => void sent.push(m);
    render(
      <PlatformProvider platform={platform}>
        <LibraryProvider version="0.9.9" store={store}>
          <App version="0.9.9" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Vex/ }));
    fireEvent.click(await screen.findByRole("tab", { name: "Rolls" }));
    // The 3D dice switch shows once the tray has answered.
    expect(await screen.findByRole("checkbox", { name: "3D dice" })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Dice" }), { target: { value: "2d6+3" } });
    fireEvent.click(screen.getByRole("button", { name: "Roll 2d6+3" }));
    await waitFor(() => expect(sent.length).toBe(1));
    expect(thrown).toEqual([[{ count: 2, sides: 6 }]]);
    expect(sent[0]?.total).toBe(11);
    expect(document.querySelector(".roll-result .total")?.textContent).toBe("11");
    expect(document.querySelector(".roll-result .dice-roll, .roll-result .dice-3d")).toBeNull();
  });
});
