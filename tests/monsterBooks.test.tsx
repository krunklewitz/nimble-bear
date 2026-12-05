// Older copies of a book's monsters (v0.8.13): the GMG monster file now leaves out the monsters
// Monsters & More also prints, and loading it offers to remove the GMG copies already in the
// campaign, switching encounters and the fight to the other book's monster. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { olderCopies, removeMonsters } from "../src/rules/monsters";
import { MONSTER_FILE_FORMAT, newCampaign, type Campaign, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { ConfirmProvider } from "../src/ui/Confirm";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const mon = (id: string, name: string, source: string): Monster => ({ id, name, level: "1", minion: false, hp: 10, armor: "none", abilities: [{ name: "Hit", text: "1d6." }], source });
const oldBrute = mon("ob.brute-1", "Test Brute", "OB p.5");
const oldImp = mon("ob.imp-1", "Test Imp", "OB p.6");
const oldWisp = mon("ob.wisp-1", "Test Wisp", "OB p.7");
const newBrute = mon("nb.brute-1", "Test Brute", "NB p.9");
const mine = mon("monster.x", "My Thing", "");

function campaign(): Campaign {
  const c = newCampaign("camp", "2026-12-03T00:00:00Z");
  c.monsters = [oldBrute, oldImp, oldWisp, newBrute, mine];
  c.encounters = [
    {
      id: "e1",
      name: "Ambush",
      heroLevels: [1],
      monsters: [
        { monsterId: "ob.brute-1", count: 2 },
        { monsterId: "nb.brute-1", count: 1 },
        { monsterId: "ob.imp-1", count: 3 },
      ],
    },
  ];
  c.tracker = { active: true, round: 1, combatants: [{ id: "k1", kind: "monster", name: "Test Brute", monsterId: "ob.brute-1", armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 10, hpMax: 10 }] };
  return c;
}

describe("older copies of a book's monsters", () => {
  it("finds the book's monsters a new file for that book leaves out", () => {
    expect(olderCopies(campaign().monsters, [oldWisp]).map((m) => m.id)).toEqual(["ob.brute-1", "ob.imp-1"]);
  });
  it("finds none for a file mixing books or with the GM's own monsters", () => {
    expect(olderCopies(campaign().monsters, [oldWisp, newBrute])).toEqual([]);
    expect(olderCopies(campaign().monsters, [mine])).toEqual([]);
  });
  it("removes them, switching encounters and the fight to the same-named monster", () => {
    const c = campaign();
    expect(removeMonsters(c, ["ob.brute-1", "ob.imp-1"])).toEqual({ switched: 1, dropped: 1 });
    expect(c.monsters.map((m) => m.id)).toEqual(["ob.wisp-1", "nb.brute-1", "monster.x"]);
    expect(c.encounters[0]?.monsters).toEqual([{ monsterId: "nb.brute-1", count: 3 }]);
    expect(c.tracker.combatants[0]?.monsterId).toBe("nb.brute-1");
  });
});

describe("loading a new monster file for a book", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  async function openTab(tab: string) {
    const store = createMemoryStore();
    await store.putSetting("campaign", JSON.stringify(campaign()));
    render(
      <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
        <LibraryProvider version="0.8.13" store={store}>
          <ConfirmProvider>
            <App version="0.8.13" />
          </ConfirmProvider>
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
    fireEvent.click(await screen.findByRole("tab", { name: tab }));
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error("no file input");
    const file = new File([JSON.stringify({ format: MONSTER_FILE_FORMAT, monsters: [oldWisp] })], "ob.nimble-monsters.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [file] } });
  }

  it("Monsters tab: offers to remove the old copies, and does when asked", async () => {
    await openTab("Monsters");
    expect(await screen.findByText(/still has 2 OB monsters this file leaves out \(Test Brute, Test Imp\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove them" }));
    await screen.findByText(/Removed 2 old OB monsters\. 1 encounter entry had no other copy and was removed\./);
    await waitFor(() => expect(screen.getByText("Test Wisp")).toBeTruthy());
    expect(screen.queryByText("Test Imp")).toBeNull();
    expect(screen.getAllByText("Test Brute")).toHaveLength(1);
  });

  it("Campaign tab: the same offer after Add them", async () => {
    await openTab("Campaign");
    fireEvent.click(await screen.findByRole("button", { name: "Add them" }));
    expect(await screen.findByText(/still has 2 OB monsters this file leaves out/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove them" }));
    await screen.findByText(/Loaded 1 monsters. Removed 2 old OB monsters./);
  });
});
