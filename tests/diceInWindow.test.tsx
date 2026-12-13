// Lab (user request 2026-12-11): rolls stay in Nimble Bear's window. The dice shown there are the ones that make the
// total, and they land (on the rolled numbers) after a short tumble. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMockDiceTray, createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { RollMessage } from "../src/platform/types";
import { newCampaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { DiceRoll, TUMBLE_MS } from "../src/ui/DiceRoll";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const brute: Monster = { id: "m-brute", name: "Test Brute", level: "2", minion: false, hp: 40, armor: "none", abilities: [{ name: "Stomp", text: "2d6+3 damage, then Prone." }] };
const combatant: Combatant = { id: "c1", kind: "monster", name: "Test Brute", monsterId: "m-brute", armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 40, hpMax: 40 };

describe("dice in the roll window", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("a monster roll shows its dice, and they add up to the total", async () => {
    const camp = newCampaign("camp", "2026-12-10T00:00:00Z");
    camp.monsters = [brute];
    camp.tracker = { active: true, round: 1, combatants: [combatant] };
    const store = createMemoryStore();
    await store.putSetting("campaign", JSON.stringify(camp));
    const sent: RollMessage[] = [];
    const platform = createMockPlatform({ role: "GM" });
    platform.sendRoll = async (m: RollMessage) => void sent.push(m);
    render(
      <PlatformProvider platform={platform}>
        <LibraryProvider version="0.9.9" store={store}>
          <App version="0.9.9" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
    fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
    const name = (await screen.findAllByText("Test Brute")).find((e) => e.closest("summary"));
    if (name && !name.closest("details")?.open) fireEvent.click(name);
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6\+3 for Stomp/ }));
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    await within(sheet).findByText(/Stomp/);
    // The result sheet is drawn outside the app's box (a portal). A crit adds exploding dice, so 2 or more.
    await expect.poll(() => sheet.querySelectorAll(".dice-roll.landed .die").length, { timeout: TUMBLE_MS * 4 }).toBeGreaterThanOrEqual(2);
    const faces = [...sheet.querySelectorAll(".dice-roll .die.d6 .face")].map((e) => Number(e.textContent));
    expect(faces.every((f) => f >= 1 && f <= 6)).toBe(true);
    // A 1 on the Primary Die is a miss: the total is 0 (Core Rules p.14). Otherwise the dice plus 3.
    const miss = faces[0] === 1;
    expect(sheet.querySelector(".total")?.classList.contains("miss")).toBe(miss);
    const total = miss ? 0 : faces.reduce((a, b) => a + b, 0) + 3;
    expect(parseInt(sheet.querySelector(".total")?.textContent ?? "", 10)).toBe(total);
    expect(sent[0]?.total).toBe(total);
    // Screen readers hear the result from a live region that's always on the page (audit 2026-12-11).
    await expect.poll(() => document.querySelector('.visually-hidden[aria-live="polite"]')?.textContent).toBe(`${sent[0]?.label}: ${total}${miss ? ", miss" : sent[0]?.crit ? ", crit" : ""}`);
  });

  it("lands on the rolled numbers", () => {
    const { container } = render(
      <PlatformProvider platform={createMockPlatform()}>
        <DiceRoll dice={[{ sides: 20, value: 17 }, { sides: 4, value: 1 }]} />
      </PlatformProvider>,
    );
    act(() => {
      /* first frame */
    });
    return expect
      .poll(() => [...container.querySelectorAll(".dice-roll.landed .face")].map((e) => e.textContent), { timeout: TUMBLE_MS * 4 })
      .toEqual(["17", "1"]);
  });

  it("draws no dice in the window in a build that throws them in a tray on the map (Dice+ version, 2026-12-13)", () => {
    const { container } = render(
      <PlatformProvider platform={createMockPlatform({ diceTray: createMockDiceTray(0) })}>
        <DiceRoll dice={[{ sides: 20, value: 17 }]} />
      </PlatformProvider>,
    );
    expect(container.querySelector(".dice-roll, .dice-3d")).toBeNull();
  });
});
