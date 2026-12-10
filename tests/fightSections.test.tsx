// The opened tracker row's subsections (Actions, Conditions, Token) fold like the character sheet's sections, marked
// with ◆ (Lab, user request 2026-12-10). Open or closed is remembered per section. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { newCampaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const brute: Monster = { id: "m-brute", name: "Test Brute", level: "2", minion: false, hp: 40, armor: "none", abilities: [{ name: "Stomp", text: "2d6 damage." }] };
const combatant: Combatant = { id: "c1", kind: "monster", name: "Test Brute", monsterId: "m-brute", armor: "none", minion: false, done: false, defeated: false, conditions: ["Prone"], hp: 40, hpMax: 40 };

async function openRow() {
  const camp = newCampaign("camp", "2026-12-10T00:00:00Z");
  camp.monsters = [brute];
  camp.tracker = { active: true, round: 1, combatants: [combatant] };
  const store = createMemoryStore();
  await store.putSetting("campaign", JSON.stringify(camp));
  render(
    <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
      <LibraryProvider version="0.9.13" store={store}>
        <App version="0.9.13" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
  const name = (await screen.findAllByText("Test Brute")).find((e) => e.closest("summary"));
  if (!name) throw new Error("no tracker row");
  if (!name.closest("details")?.open) fireEvent.click(name);
}

const section = (label: string) => {
  const d = document.querySelector(`details.fight-section[aria-label="${label}"]`);
  if (!(d instanceof HTMLDetailsElement)) throw new Error(`no section ${label}`);
  return d;
};
/** Folds or opens a section the way a click on its heading does. */
const toggle = (d: HTMLDetailsElement) => {
  d.open = !d.open;
  fireEvent(d, new Event("toggle"));
};

describe("folding sections in an opened tracker row", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("Actions and Conditions are sections with a heading, open at first", async () => {
    await openRow();
    for (const label of ["Test Brute actions", "Test Brute conditions"]) {
      const d = section(label);
      expect(d.open).toBe(true);
      expect(d.querySelector(":scope > summary")?.textContent).toMatch(/Actions|Conditions/);
    }
    expect(section("Test Brute actions").contains(screen.getByRole("button", { name: /Roll 2d6 for Stomp/ }))).toBe(true);
    expect(section("Test Brute conditions").contains(screen.getByRole("combobox", { name: "Condition for Test Brute" }))).toBe(true);
  });

  it("the advantage stepper on the Actions heading changes advantage without folding it", async () => {
    await openRow();
    fireEvent.click(screen.getByRole("button", { name: "More advantage for Test Brute" }));
    expect(screen.getByLabelText("Test Brute rolls: Adv 1")).toBeTruthy();
    expect(section("Test Brute actions").open).toBe(true);
    expect(section("Test Brute actions").querySelector("summary")?.contains(screen.getByRole("button", { name: "More advantage for Test Brute" }))).toBe(true);
  });

  it("a folded section stays folded, also after the tracker is opened again", async () => {
    await openRow();
    toggle(section("Test Brute conditions"));
    expect(localStorage.getItem("nimble-bear-lab:fight-open:conditions")).toBe("closed");
    cleanup();
    await openRow();
    expect(section("Test Brute conditions").open).toBe(false);
    expect(section("Test Brute actions").open).toBe(true);
  });
});
