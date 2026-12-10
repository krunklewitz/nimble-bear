// Linked monster tokens show an HP bar and conditions to everyone (user request, v0.8.4); the GM
// can hide either per monster. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { overlaysFor } from "../src/app/tokenOverlays";
import { createMockPlatform } from "../src/platform/mock";
import { hpColor, layout } from "../src/platform/overlayLayout";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { TokenOverlay } from "../src/platform/types";
import { newCampaign, type Campaign, type Combatant } from "../src/rules/persistence/campaign";
import { setTokenShows } from "../src/rules/tracker";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const monster = (id: string, extra: Partial<Combatant> = {}): Combatant => ({ id, kind: "monster", name: id, armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 20, hpMax: 40, ...extra });

function fight(...combatants: Combatant[]): Campaign {
  const c = newCampaign("camp", "2026-11-30T00:00:00Z");
  c.tracker = { active: true, round: 1, combatants };
  return c;
}

describe("what tokens show", () => {
  it("a linked monster's HP and conditions; unlinked monsters and heroes show nothing", () => {
    const c = fight(monster("ogre", { tokenId: "t1", conditions: ["Prone"] }), monster("bat"), { ...monster("Ann"), kind: "hero", tokenId: "t9" });
    expect(overlaysFor(c)).toEqual({ t1: { hp: { current: 20, max: 40 }, conditions: ["Prone"] } });
  });
  it("the GM can hide the HP bar or the conditions; with neither, nothing is drawn", () => {
    const c = fight(monster("ogre", { tokenId: "t1", conditions: ["Prone"] }));
    setTokenShows(c, "ogre", { hp: false });
    expect(overlaysFor(c)).toEqual({ t1: { conditions: ["Prone"] } });
    setTokenShows(c, "ogre", { conditions: false });
    expect(overlaysFor(c)).toEqual({});
  });
  it("minions have no bar; a defeated monster's bar is empty; no fight, nothing", () => {
    const c = fight(monster("m", { tokenId: "t1", minion: true, hp: undefined, hpMax: undefined, conditions: ["Dazed"] }), monster("dead", { tokenId: "t2", defeated: true }));
    expect(overlaysFor(c)).toEqual({ t1: { conditions: ["Dazed"] }, t2: { hp: { current: 0, max: 40 }, conditions: [] } });
    c.tracker.active = false;
    expect(overlaysFor(c)).toEqual({});
  });
});

describe("drawing under the token", () => {
  const bounds = { min: { x: 100, y: 100 }, max: { x: 250, y: 250 } };
  it("a bar as wide as the token, filled to the HP left, coloured by it", () => {
    const l = layout(bounds, { hp: { current: 10, max: 40 }, conditions: ["Prone", "Dazed"] });
    expect(l.bar).toMatchObject({ x: 100, width: 150, fillWidth: 37.5, color: hpColor(0.25) });
    expect(l.bar?.y).toBeGreaterThan(250);
    expect(l.conditions).toMatchObject({ x: 175, text: "Prone, Dazed" });
    expect(l.conditions?.y).toBeGreaterThan(l.bar?.y ?? 0);
    expect([hpColor(0.8), hpColor(0.4), hpColor(0.1)]).toEqual(["#3fb950", "#d29922", "#f85149"]);
  });
  it("conditions only: no bar, label just under the token", () => {
    const l = layout(bounds, { conditions: ["Prone"] });
    expect(l.bar).toBeNull();
    expect(l.conditions?.y).toBeLessThan(270);
  });
});

describe("GM tools keep tokens in step", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("sends what tokens show, and the HP bar switch hides it", async () => {
    const store = createMemoryStore();
    await store.putSetting("campaign", JSON.stringify(fight(monster("Ogre", { tokenId: "t1", conditions: ["Prone"] }))));
    const sent: Record<string, TokenOverlay>[] = [];
    const platform = createMockPlatform({ role: "GM", tokens: [{ id: "t1", name: "Ogre token" }], onTokenOverlays: (o) => sent.push(o) });
    render(
      <PlatformProvider platform={platform}>
        <LibraryProvider version="0.8.4" store={store}>
          <App version="0.8.4" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
    // Up to 5 s: under a full test run the token update can take over the default 1 s (it failed now and then).
    await waitFor(() => expect(sent.at(-1)).toEqual({ t1: { hp: { current: 20, max: 40 }, conditions: ["Prone"] } }), { timeout: 5000 });
    fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "HP bar" }));
    await waitFor(() => expect(sent.at(-1)).toEqual({ t1: { conditions: ["Prone"] } }), { timeout: 5000 });
  });
});
