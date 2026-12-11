// Minions "ignore dis/advantage" (GMG 3.0 PDF 4, printed 6). The tracker shows no Adv/Dis dial for a minion, and no
// note in its place (user request 2026-12-11), while other monsters keep theirs. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { newCampaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const mob = (id: string, name: string, minion: boolean): Monster => ({ id, name, level: "1/2", minion, hp: minion ? 0 : 15, armor: "none", abilities: [{ name: "Stab", text: "1d6 damage." }] });
const fighter = (id: string, m: Monster): Combatant => ({ id, kind: "monster", name: m.name, monsterId: m.id, armor: "none", minion: m.minion, done: false, defeated: false, conditions: [], ...(m.minion ? {} : { hp: 15, hpMax: 15 }) });

async function openRow(name: string) {
  const row = (await screen.findAllByText(name)).find((e) => e.closest("summary"));
  if (!row) throw new Error(`no row for ${name}`);
  if (!row.closest("details")?.open) fireEvent.click(row);
}

describe("minions have no advantage dial", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("a minion has no dial; a normal monster keeps it", async () => {
    const minion = mob("m-gob", "Test Minion", true);
    const boss = mob("m-boss", "Test Boss", false);
    const camp = newCampaign("camp", "2026-12-11T00:00:00Z");
    camp.monsters = [minion, boss];
    camp.tracker = { active: true, round: 1, combatants: [fighter("c1", minion), fighter("c2", boss)] };
    const store = createMemoryStore();
    await store.putSetting("campaign", JSON.stringify(camp));
    render(
      <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
        <LibraryProvider version="1.0.0" store={store}>
          <App version="1.0.0" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
    fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
    await openRow("Test Minion");
    await openRow("Test Boss");
    expect(await screen.findByRole("button", { name: "More advantage for Test Boss" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "More advantage for Test Minion" })).toBeNull();
    expect(screen.queryByText(/no Adv\/Dis/)).toBeNull();
    // One dial (the boss's), not two.
    expect(screen.getAllByText("Adv/Dis")).toHaveLength(1);
  });
});
