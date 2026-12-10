// Every monster at half HP or less has its Bloodied ability highlighted in the tracker, not just Legendary ones
// (Lab, user request 2026-12-10), as the map ring and HP colour already are. Made-up monster only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { newCampaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const beast: Monster = {
  id: "m-beast",
  name: "Test Snow Beast",
  level: "6",
  minion: false,
  hp: 100,
  armor: "none",
  abilities: [
    { name: "Choose 1", text: "" },
    { name: "• Claws", text: "2d10 damage." },
    { name: "BLOODIED", text: "At 50 HP gain a frost breath." },
  ],
};

async function openWith(hp: number) {
  const combatant: Combatant = { id: "c1", kind: "monster", name: "Test Snow Beast", monsterId: "m-beast", armor: "none", minion: false, done: false, defeated: false, conditions: [], hp, hpMax: 100 };
  const camp = newCampaign("camp", "2026-12-10T00:00:00Z");
  camp.monsters = [beast];
  camp.tracker = { active: true, round: 1, combatants: [combatant] };
  const store = createMemoryStore();
  await store.putSetting("campaign", JSON.stringify(camp));
  render(
    <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
      <LibraryProvider version="0.9.15" store={store}>
        <App version="0.9.15" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
  const name = (await screen.findAllByText("Test Snow Beast")).find((e) => e.closest("summary"));
  if (!name) throw new Error("no tracker row");
  if (!name.closest("details")?.open) fireEvent.click(name);
  await screen.findByText(/gain a frost breath/);
}

const highlighted = () => [...document.querySelectorAll(".stat-block p.active strong")].map((e) => e.textContent?.trim());

describe("Bloodied highlight for monsters that aren't Legendary", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("lights up at half HP", async () => {
    await openWith(50);
    expect(highlighted()).toEqual(["BLOODIED."]);
  });

  it("stays plain above half HP", async () => {
    await openWith(51);
    expect(highlighted()).toEqual([]);
  });
});
