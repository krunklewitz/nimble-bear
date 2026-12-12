// The GM looks at players' heroes, read-only, from the Party tab and the tracker (v0.8.0).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { heroPayload } from "../src/app/heroCopies";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { CharacterStore } from "../src/platform/storage/types";
import { newCampaign } from "../src/rules/persistence/campaign";
import { CURRENT_SCHEMA_VERSION } from "../src/rules/persistence/migrations";
import { emptyMeta } from "../src/rules/persistence/loadDecision";
import { addHeroes } from "../src/rules/tracker";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { heroes } from "./helpers/heroes";

function cheat(name: string, id: string) {
  const c = heroes("class.cheat", 1, 5)[0];
  if (!c) throw new Error("no hero");
  return { ...c, id, name };
}

async function setup(store: CharacterStore) {
  const platform = createMockPlatform({ role: "GM" });
  render(
    <PlatformProvider platform={platform}>
      <LibraryProvider version="0.8.0" store={store}>
        <App version="0.8.0" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  return platform;
}

const viewer = () => screen.getByRole("dialog");

describe("GM hero viewer", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("opens a hero on this computer from the Party tab, read-only", async () => {
    const store = createMemoryStore();
    await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: cheat("Vex", "h1"), meta: emptyMeta() });
    await setup(store);
    fireEvent.click(await screen.findByRole("tab", { name: "Party" }));
    expect(await screen.findByText("Other heroes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    const v = viewer();
    expect(within(v).getByText("Vex")).toBeTruthy();
    expect(within(v).queryByText(/on this computer/i)).toBeNull();
    // Play: attacks shown, nothing to press.
    expect(within(v).getByText("Dagger")).toBeTruthy();
    expect(within(v).queryByRole("button", { name: /Roll Initiative/ })).toBeNull();
    const body = v.querySelector("fieldset.readonly-sheet");
    expect(body?.hasAttribute("disabled")).toBe(true);
    // The groups can be looked through, read-only (sheet v3, layout A).
    fireEvent.click(within(v).getByRole("button", { name: /^Always on \d+$/ }));
    expect(within(v).getByRole("region", { name: "Always on" })).toBeTruthy();
    expect(within(v).queryByRole("combobox", { name: "Add a condition" })).toBeNull();
    fireEvent.click(within(v).getByRole("tab", { name: "Reference" }));
    expect(within(v).getByRole("region", { name: /^Class Features/ })).toBeTruthy();
    fireEvent.click(within(v).getByRole("tab", { name: "Skills" }));
    expect(within(v).getByText("Stats & saves")).toBeTruthy();
    fireEvent.click(within(v).getByRole("tab", { name: "Gear" }));
    expect(within(v).queryByText("Add an item")).toBeNull();
    fireEvent.click(within(v).getByRole("button", { name: "Back" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps a hero a player sends, and shows it with who sent it", async () => {
    const platform = await setup(createMemoryStore());
    fireEvent.click(await screen.findByRole("tab", { name: "Party" }));
    await act(async () => {
      await platform.sendHeroSheet(heroPayload(cheat("Nyx", "h2"), "Sam", "2026-11-30T10:00:00Z"));
    });
    expect(await screen.findByText("Nyx")).toBeTruthy();
    expect(screen.getByText(/^Sam · updated/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(within(viewer()).getByText(/Sam's hero · updated/)).toBeTruthy();
  });

  it("tracker: a hero row shows its saved HP and opens its sheet; known heroes can be added", async () => {
    const store = createMemoryStore();
    await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: cheat("Vex", "h1"), meta: emptyMeta() });
    await store.putCharacter({ id: "h3", schemaVersion: CURRENT_SCHEMA_VERSION, character: cheat("Ash", "h3"), meta: emptyMeta() });
    const campaign = newCampaign("camp", "2026-11-30T00:00:00Z");
    campaign.tracker.active = true;
    campaign.tracker.round = 1;
    addHeroes(campaign, ["vex"], () => "row1");
    await store.putSetting("campaign", JSON.stringify(campaign));
    await setup(store);
    fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
    expect(await screen.findByText(/^\d+\/\d+ HP · Wounds 0\/\d+$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "vex's sheet" }));
    expect(within(viewer()).getByText("Vex")).toBeTruthy();
    fireEvent.click(within(viewer()).getByRole("button", { name: "Back" }));
    const pick = screen.getByRole("combobox", { name: "Add a hero" });
    fireEvent.change(pick, { target: { value: "h3" } });
    fireEvent.click(within(pick.parentElement as HTMLElement).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ash's sheet" })).toBeTruthy());
  });

  it("player side: an open sheet sends its hero when the GM asks", async () => {
    const store = createMemoryStore();
    await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: cheat("Vex", "h1"), meta: emptyMeta() });
    const platform = createMockPlatform();
    const got: unknown[] = [];
    platform.onHeroSheet((x) => got.push(x));
    render(
      <PlatformProvider platform={platform}>
        <LibraryProvider version="0.8.0" store={store}>
          <App version="0.8.0" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /^Vex/ }));
    await screen.findByRole("heading", { name: /Vex/ });
    await act(async () => {
      await platform.requestHeroSheets();
    });
    await waitFor(() => expect(got.length).toBeGreaterThan(0));
    expect(JSON.stringify(got[0])).toContain("\"name\":\"Vex\"");
  });

  it("Party tab: Add to tracker starts a fight with the hero; an encounter from the hero list keeps them", async () => {
    const store = createMemoryStore();
    await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: cheat("Vex", "h1"), meta: emptyMeta() });
    await store.putCharacter({ id: "h3", schemaVersion: CURRENT_SCHEMA_VERSION, character: cheat("Ash", "h3"), meta: emptyMeta() });
    const campaign = newCampaign("camp", "2026-11-30T00:00:00Z");
    campaign.monsters.push({ id: "m.blob", name: "Blob", level: "1", minion: false, hp: 10, armor: "none", abilities: [] });
    campaign.encounters.push({ id: "e1", name: "Blobs", heroLevels: [5, 5], monsters: [{ monsterId: "m.blob", count: 1 }] });
    await store.putSetting("campaign", JSON.stringify(campaign));
    await setup(store);
    fireEvent.click(await screen.findByRole("tab", { name: "Party" }));
    const vexRow = (await screen.findByText("Vex")).closest("li") as HTMLElement;
    fireEvent.click(within(vexRow).getByRole("button", { name: "Add to tracker" }));
    await waitFor(() => expect(within(vexRow).getByText("In the fight")).toBeTruthy());
    // Encounters: pick Ash from the list and start; Vex (already waiting) joins too, with no "replace" question.
    fireEvent.click(screen.getByRole("tab", { name: "Encounters" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Blobs/ }));
    expect(screen.getByText(/joining this fight: Vex/)).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Add a hero to the fight" }), { target: { value: "h3" } });
    expect(screen.getByRole("button", { name: "Take Ash out" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start in tracker" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Vex's sheet" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "Ash's sheet" })).toBeTruthy();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("the GM tools' header says what its buttons do, and Campaign file opens the Campaign tab (sheet v3, layout A)", async () => {
    const store = createMemoryStore();
    await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: cheat("Vex", "h1"), meta: emptyMeta() });
    await setup(store);
    expect((await screen.findByRole("button", { name: "Back to the main menu" })).textContent).toBe("← Menu");
    expect(screen.getByRole("button", { name: "Nothing to undo" }).textContent).toBe("↶ Undo");
    fireEvent.click(await screen.findByRole("tab", { name: "Party" }));
    // Other heroes are under their own heading, as cards.
    const others = await screen.findByRole("region", { name: "Other heroes" });
    expect(within(others).getByRole("button", { name: "Sheet" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Heroes in play" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Campaign file (● not saved|✓ saved)$/ }));
    expect(screen.getByRole("tab", { name: "Campaign" }).getAttribute("aria-selected")).toBe("true");
    expect(within(screen.getByRole("region", { name: "Campaign file" })).getByRole("button", { name: "Save campaign file" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Campaign" })).getByLabelText("Campaign name")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    expect(within(screen.getByRole("region", { name: "Monster rolls" })).getByLabelText("Show to")).toBeTruthy();
  });
});
