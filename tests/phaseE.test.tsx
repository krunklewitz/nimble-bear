// Lab Phase E (DESIGN.md §12, approved 2026-12-05): defeated monsters go to Out with Bring back, a Last Stand can be
// ended by hand, and a roll's Options can use the printed dice instead of the Bloodied ones. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { RollMessage } from "../src/platform/types";
import { newCampaign, type Campaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { bringBack, damageCombatant, endLastStand, startLastStand } from "../src/rules/tracker";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const boss: Monster = {
  id: "m-boss",
  name: "Test Warlord",
  level: "3",
  minion: false,
  hp: 40,
  armor: "none",
  legendary: "Legendary",
  lastStandHp: 20,
  abilities: [
    { name: "Bash", text: "2d6+2 damage." },
    { name: "BLOODIED", text: "At 20 HP, its damage increases to 2d8+2." },
  ],
};
const mob = (extra: Partial<Combatant> = {}): Combatant => ({ id: "c1", kind: "monster", name: "Test Warlord", monsterId: "m-boss", armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 40, hpMax: 40, legendary: true, lastStandHp: 20, ...extra });
const camp = (list: Combatant[]): Campaign => {
  const c = newCampaign("camp", "2026-12-10T00:00:00Z");
  c.monsters = [boss];
  c.tracker = { active: true, round: 1, combatants: list };
  return c;
};
const only = (c: Campaign) => {
  const x = c.tracker.combatants[0];
  if (!x) throw new Error("no combatant");
  return x;
};

describe("Phase E rules", () => {
  it("Bring back: back at 1 HP if it had none, and able to act", () => {
    const c = camp([mob({ hp: 0, defeated: true, done: true })]);
    bringBack(c, "c1");
    expect(only(c)).toMatchObject({ defeated: false, done: false, hp: 1 });
  });

  it("Bring back keeps HP it still has, and a minion just stands again", () => {
    const c = camp([mob({ hp: 12, defeated: true }), { ...mob(), id: "c2", minion: true, defeated: true, hp: undefined, hpMax: undefined }]);
    bringBack(c, "c1");
    bringBack(c, "c2");
    expect(c.tracker.combatants.map((x) => [x.defeated, x.hp])).toEqual([
      [false, 12],
      [false, undefined],
    ]);
  });

  it("End Last Stand puts back the HP it had when it started by hand", () => {
    const c = camp([mob({ hp: 17 })]);
    startLastStand(c, "c1");
    expect(only(c)).toMatchObject({ lastStand: true, hp: 20, hpMax: 20 });
    endLastStand(c, "c1");
    expect(only(c).lastStand).toBeUndefined();
    expect(only(c)).toMatchObject({ hp: 17, hpMax: 40 });
  });

  it("End Last Stand after the automatic start at 0 HP leaves it at 1 HP", () => {
    const c = camp([mob({ hp: 5 })]);
    damageCombatant(c, "c1", 9, false);
    expect(only(c).lastStand).toBe(true);
    endLastStand(c, "c1");
    expect(only(c)).toMatchObject({ hp: 1, hpMax: 40, defeated: false });
  });

  it("a Last Stand saved before this version ends with the stat block's HP", () => {
    const c = camp([mob({ hp: 8, hpMax: 20, lastStand: true })]);
    endLastStand(c, "c1");
    expect(only(c)).toMatchObject({ hp: 1, hpMax: 40 });
  });
});

async function tracker(list: Combatant[]) {
  const store = createMemoryStore();
  await store.putSetting("campaign", JSON.stringify(camp(list)));
  const sent: RollMessage[] = [];
  const platform = createMockPlatform({ role: "GM" });
  platform.sendRoll = async (m: RollMessage) => void sent.push(m);
  render(
    <PlatformProvider platform={platform}>
      <LibraryProvider version="0.9.17" store={store}>
        <App version="0.9.17" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
  return sent;
}
const openRow = async (section: string) => {
  const name = (await screen.findAllByText(/Test Warlord/)).find((e) => e.closest("summary") && e.closest("section")?.getAttribute("aria-label") === section);
  if (!name) throw new Error(`no row in ${section}`);
  if (!name.closest("details")?.open) fireEvent.click(name);
};

describe("Phase E in the tracker", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("a defeated monster sits in Out, and Bring back returns it to Monsters", async () => {
    await tracker([mob({ hp: 0, defeated: true })]);
    await openRow("Out");
    expect(screen.queryByRole("region", { name: "Monsters" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Bring back" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Out" })).toBeNull());
    expect(within(screen.getByRole("region", { name: "Monsters" })).getByText(/1\/20|1\/40/)).toBeTruthy();
  });

  it("End Last Stand is offered during a Last Stand", async () => {
    await tracker([mob({ hp: 20, hpMax: 20, lastStand: true, beforeLastStand: { hp: 15, hpMax: 40 } })]);
    await openRow("Monsters");
    fireEvent.click(await screen.findByRole("button", { name: "End Last Stand" }));
    expect(await screen.findByText("15/40")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "End Last Stand" })).toBeNull();
  });

  it("Options can roll the printed dice instead of the Bloodied ones", async () => {
    const sent = await tracker([mob({ hp: 15 })]);
    await openRow("Monsters");
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d8\+2 for Bash/ }));
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    fireEvent.click(await within(sheet).findByRole("button", { name: "Options" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Printed dice: 2d6\+2 instead of the Bloodied 2d8\+2/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(sent.length).toBe(2));
    expect(sent[0]?.summary).toMatch(/2d8\+2/);
    expect(sent[1]?.summary).toMatch(/2d6\+2/);
  });
});
