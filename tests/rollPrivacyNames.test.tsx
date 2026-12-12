// User request 2026-12-11: monster rolls the GM shows to everyone hide names players haven't been shown, and
// players can send a roll to the GM only. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { publicNameOf, UNKNOWN_CREATURE } from "../src/app/reveals";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { RollMessage } from "../src/platform/types";
import { newCampaign, type Campaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const brute: Monster = { id: "m-brute", name: "Test Brute", level: "2", minion: false, hp: 40, armor: "none", abilities: [{ name: "Stomp", text: "2d6+3 damage, then Prone." }] };
const fighter = (id: string, name: string, extra: Partial<Combatant> = {}): Combatant => ({ id, kind: "monster", name, monsterId: "m-brute", armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 40, hpMax: 40, ...extra });
const hidden = { name: false, status: true, conditions: false, abilities: [] };

function campaignWith(combatants: Combatant[]): Campaign {
  const camp = newCampaign("camp", "2026-12-11T00:00:00Z");
  camp.monsters = [brute];
  camp.tracker = { active: true, round: 1, combatants };
  return camp;
}

describe("the name players know a monster by", () => {
  it("its name once revealed (or shown under its token), else the reveal board's Unknown creature N", () => {
    const camp = campaignWith([
      fighter("a", "Test Brute A", { reveal: hidden }),
      fighter("b", "Test Brute B", { reveal: { ...hidden, name: true } }),
      fighter("c", "Test Brute C", { reveal: hidden }),
      fighter("d", "Test Brute D"),
      fighter("e", "Test Brute E", { tokenShows: { hp: true, conditions: true, name: true } }),
    ]);
    expect(["a", "b", "c", "d", "e", "zzz"].map((id) => publicNameOf(camp, id))).toEqual(["Unknown creature 1", "Test Brute B", "Unknown creature 2", UNKNOWN_CREATURE, "Test Brute E", UNKNOWN_CREATURE]);
  });
});

describe("rolls and who sees what", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  async function gmRolls(c: Combatant) {
    localStorage.setItem("nimble-bear-lab:monster-roll-privacy", "public");
    const store = createMemoryStore();
    await store.putSetting("campaign", JSON.stringify(campaignWith([c])));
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
    const name = (await screen.findAllByText(c.name)).find((e) => e.closest("summary"));
    if (name && !name.closest("details")?.open) fireEvent.click(name);
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6\+3 for Stomp/ }));
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    await within(sheet).findByText(/Stomp/);
    await expect.poll(() => sent.length).toBe(1);
    return { sent, sheet };
  }

  it("an unrevealed monster's public roll reaches players as Unknown creature; the GM still sees its name", async () => {
    const { sent, sheet } = await gmRolls(fighter("c1", "Test Brute", { reveal: hidden }));
    expect(sent[0]?.privacy).toBe("public");
    expect(sent[0]?.character).toBe("Unknown creature 1");
    expect(within(sheet).getAllByText(/Test Brute/).length).toBeGreaterThan(0);
  });

  it("once its name is revealed, players see it", async () => {
    const { sent } = await gmRolls(fighter("c1", "Test Brute", { reveal: { ...hidden, name: true } }));
    expect(sent[0]?.character).toBe("Test Brute");
  });
});
