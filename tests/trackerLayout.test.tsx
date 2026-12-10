// Tracker layout and "Find on map" (user requests, v0.8.9; Lab 2026-12-09: Link / Find on the folded row, then HP,
// Damage and the actions, with no notes or tactics in the fight), a clear Acted button per row, and Find on map centring on
// the token without filling the screen with it. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { viewToFind } from "../src/platform/viewportMath";
import { newCampaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const ogre: Monster = { id: "m-ogre", name: "Test Ogre", level: "2", minion: false, hp: 40, armor: "none", abilities: [{ name: "Club", text: "(1 action) 2d8+3 damage." }], notes: "Hides behind the made-up rocks.", source: "made up p.1" };
const combatant = (extra: Partial<Combatant> = {}): Combatant => ({ id: "c1", kind: "monster", name: "Test Ogre", monsterId: "m-ogre", armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 40, hpMax: 40, tokenId: "t1", ...extra });

async function tracker(c: Combatant) {
  const camp = newCampaign("camp", "2026-12-02T00:00:00Z");
  camp.monsters = [ogre];
  camp.tracker = { active: true, round: 1, combatants: [c] };
  const store = createMemoryStore();
  await store.putSetting("campaign", JSON.stringify(camp));
  render(
    <PlatformProvider platform={createMockPlatform({ role: "GM", tokens: [{ id: "t1", name: "Ogre token" }] })}>
      <LibraryProvider version="0.8.9" store={store}>
        <App version="0.8.9" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
}

/** Document order: is `a` before `b`? */
const before = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("tracker monster layout", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("Find on the folded row; HP, then Damage, then actions, then conditions; no notes or source", async () => {
    await tracker(combatant());
    const find = await screen.findByRole("button", { name: "Find Test Ogre on the map" });
    expect(find.closest("summary")).toBeTruthy();
    if (!find.closest("details")?.open) fireEvent.click(screen.getByText("Test Ogre"));
    await screen.findByRole("button", { name: /Roll 2d8\+3/ });
    const hp = screen.getByLabelText(/^Test Ogre: HP/);
    const damage = screen.getByRole("textbox", { name: "Damage to Test Ogre" });
    const roll = screen.getByRole("button", { name: /Roll 2d8\+3/ });
    const condition = screen.getByRole("combobox", { name: "Condition for Test Ogre" });
    expect(before(hp, damage)).toBe(true);
    expect(before(damage, roll)).toBe(true);
    expect(before(roll, condition)).toBe(true);
    expect(screen.queryByText(/Notes and tactics/)).toBeNull();
    expect(screen.queryByText("made up p.1")).toBeNull();
    expect(screen.getByRole("button", { name: "Unlink" })).toBeTruthy();
    expect(screen.queryByText(/Ogre token/)).toBeNull();
    expect(screen.queryByText(/Show to players|Shown to players/)).toBeNull();
    // Lab 2026-12-09: the Acted button is in the opened row, not on the folded one.
    expect(screen.getByRole("button", { name: "Test Ogre has acted this round" }).closest("summary")).toBeNull();
  });


  it("Link is on the folded row, after the name and HP (Name, HP, Link)", async () => {
    await tracker(combatant({ tokenId: undefined }));
    const link = await screen.findByRole("button", { name: "Link Test Ogre to the selected token" });
    expect(link.textContent).toBe("Link");
    expect(link.closest("summary")).toBeTruthy();
    expect(before(screen.getByText("Test Ogre"), screen.getByLabelText(/^Test Ogre: HP/))).toBe(true);
    expect(before(screen.getByLabelText(/^Test Ogre: HP/), link)).toBe(true);
  });

  it("an Acted button marks who has acted, and Next round clears it", async () => {
    await tracker(combatant());
    const acted = () => screen.getByRole("button", { name: "Test Ogre has acted this round" });
    expect(acted().textContent).toBe("Mark as acted");
    fireEvent.click(acted());
    await waitFor(() => expect(acted().getAttribute("aria-pressed")).toBe("true"));
    expect(acted().textContent).toBe("✓ Acted");
    expect(acted().closest("li")?.className).toContain("done");
    fireEvent.click(screen.getByRole("button", { name: "Next round" }));
    await waitFor(() => expect(acted().textContent).toBe("Mark as acted"));
    expect(within(acted().closest("li") as HTMLElement).getByText(/Test Ogre/)).toBeTruthy();
  });
});

describe("Find on map", () => {
  const token = { min: { x: 900, y: 400 }, max: { x: 1050, y: 550 } }; // 150 wide, centre (975, 475)
  const centre = (v: ReturnType<typeof viewToFind>) => ({ x: 975 * v.scale + v.position.x, y: 475 * v.scale + v.position.y });

  it("keeps a comfortable zoom and centres the token", () => {
    const v = viewToFind(token, 1, 1400, 800); // token is ~11% of the screen: fine as it is
    expect(v.scale).toBe(1);
    expect(centre(v)).toEqual({ x: 700, y: 400 });
  });
  it("never fills the screen with it (at most a fifth of the width), nor leaves it tiny", () => {
    const close = viewToFind(token, 6, 1400, 800);
    expect((150 * close.scale) / 1400).toBeCloseTo(1 / 5);
    expect(centre(close)).toEqual({ x: 700, y: 400 });
    const far = viewToFind(token, 0.1, 1400, 800);
    expect((150 * far.scale) / 1400).toBeCloseTo(1 / 14);
  });
});
