// Linked monster tokens show an HP bar and conditions to everyone (user request, v0.8.4); the GM
// can hide either per monster. Lab 2026-12-10: its name too, and the text scales with the token. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { overlaysFor } from "../src/app/tokenOverlays";
import { createMockPlatform } from "../src/platform/mock";
import { fitText, hpColor, layout } from "../src/platform/overlayLayout";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { TokenOverlay } from "../src/platform/types";
import { newCampaign, type Campaign, type Combatant } from "../src/rules/persistence/campaign";
import { setTokenShows } from "../src/rules/tracker";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

// Name revealed, so its token label shows by default (audit 2026-12-11: an unrevealed name stays off the map).
const revealed = { name: true, status: false, conditions: false, abilities: [] };
const monster = (id: string, extra: Partial<Combatant> = {}): Combatant => ({ id, kind: "monster", name: id, armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 20, hpMax: 40, reveal: revealed, ...extra });

function fight(...combatants: Combatant[]): Campaign {
  const c = newCampaign("camp", "2026-11-30T00:00:00Z");
  c.tracker = { active: true, round: 1, combatants };
  return c;
}

describe("what tokens show", () => {
  it("a linked monster's HP, name and conditions; unlinked monsters and heroes show nothing", () => {
    const c = fight(monster("ogre", { tokenId: "t1", conditions: ["Prone"] }), monster("bat"), { ...monster("Ann"), kind: "hero", tokenId: "t9" });
    // 20 of 40 is half: Bloodied, so a mustard ring.
    expect(overlaysFor(c)).toEqual({ t1: { hp: { current: 20, max: 40 }, name: "ogre", ring: "bloodied", conditions: ["Prone"] } });
  });
  it("ring: none above half HP, mustard at half or less, red in a Last Stand, none when out; shown even with the HP bar off", () => {
    const ogre = monster("ogre", { tokenId: "t1", hp: 21 });
    const c = fight(ogre);
    expect(overlaysFor(c).t1?.ring).toBeUndefined();
    ogre.hp = 20;
    expect(overlaysFor(c).t1?.ring).toBe("bloodied");
    ogre.lastStand = true;
    expect(overlaysFor(c).t1?.ring).toBe("last-stand");
    ogre.defeated = true;
    expect(overlaysFor(c).t1?.ring).toBeUndefined();
    ogre.defeated = false;
    setTokenShows(c, "ogre", { hp: false });
    expect(overlaysFor(c).t1?.ring).toBe("last-stand");
  });
  it("the ring is centred on the token, a little bigger, mustard or red", () => {
    const b = { min: { x: 100, y: 100 }, max: { x: 250, y: 250 } };
    expect(layout(b, { ring: "bloodied", conditions: [] }).ring).toMatchObject({ x: 175, y: 175, color: "#d4a72c" });
    expect(layout(b, { ring: "last-stand", conditions: [] }).ring?.color).toBe("#e5534b");
    expect(layout(b, { ring: "bloodied", conditions: [] }).ring?.width).toBeGreaterThan(150);
    expect(layout(b, { conditions: [] }).ring).toBeNull();
  });
  it("the GM can hide the HP bar, the name or the conditions; with none, nothing is drawn", () => {
    const c = fight(monster("ogre", { tokenId: "t1", hp: 30, conditions: ["Prone"] })); // above half: no ring
    setTokenShows(c, "ogre", { hp: false });
    expect(overlaysFor(c)).toEqual({ t1: { name: "ogre", conditions: ["Prone"] } });
    setTokenShows(c, "ogre", { name: false });
    expect(overlaysFor(c)).toEqual({ t1: { conditions: ["Prone"] } });
    setTokenShows(c, "ogre", { conditions: false });
    expect(overlaysFor(c)).toEqual({});
  });
  it("with no name switch, the name follows reveal name: shown once revealed, hidden before (audit 2026-12-11)", () => {
    const c = fight(monster("ogre", { tokenId: "t1", hp: 30, tokenShows: { hp: false, conditions: true } }));
    expect(overlaysFor(c)).toEqual({ t1: { name: "ogre", conditions: [] } });
    const hidden = fight(monster("mimic", { tokenId: "t1", hp: 30, reveal: { ...revealed, name: false }, tokenShows: { hp: false, conditions: true } }));
    expect(overlaysFor(hidden)).toEqual({});
    const never = fight(monster("mimic", { tokenId: "t1", hp: 30, reveal: undefined, tokenShows: { hp: false, conditions: true } }));
    expect(overlaysFor(never)).toEqual({});
  });
  it("minions have no bar; a defeated monster's bar is empty; no fight, nothing", () => {
    const c = fight(monster("m", { tokenId: "t1", minion: true, hp: undefined, hpMax: undefined, conditions: ["Dazed"] }), monster("dead", { tokenId: "t2", defeated: true }));
    expect(overlaysFor(c)).toEqual({ t1: { name: "m", conditions: ["Dazed"] }, t2: { hp: { current: 0, max: 40 }, name: "dead", conditions: [] } });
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
    expect(l.conditions).toMatchObject({ x: 175, text: "Prone · Dazed" });
    expect(l.conditions?.y).toBeGreaterThan(l.bar?.y ?? 0);
    expect([hpColor(0.8), hpColor(0.4), hpColor(0.1)]).toEqual(["#3fb950", "#d29922", "#f85149"]);
  });
  it("name under the bar, conditions under the name, both centred on the token", () => {
    const l = layout(bounds, { hp: { current: 40, max: 40 }, name: "Bandit Captain", conditions: ["Prone"] });
    expect(l.name).toMatchObject({ x: 175, text: "Bandit Captain" });
    expect(l.name?.y).toBeGreaterThan(l.bar?.y ?? 0);
    expect(l.conditions?.y).toBeGreaterThan(l.name?.y ?? 0);
    // Text items are placed by their top-left corner: the box is centred on the token.
    expect((l.name?.left ?? 0) + (l.name?.width ?? 0) / 2).toBe(175);
  });
  it("the text is sized from the token, so it scales with the map like the token (not one size on screen)", () => {
    const small = layout(bounds, { name: "Ogre", conditions: ["Prone"] });
    const big = layout({ min: { x: 0, y: 0 }, max: { x: 300, y: 300 } }, { name: "Ogre", conditions: ["Prone"] });
    expect(big.name?.fontSize).toBe((small.name?.fontSize ?? 0) * 2);
    expect(big.conditions?.fontSize).toBeCloseTo((small.conditions?.fontSize ?? 0) * 2, -1);
    expect(small.conditions?.fontSize).toBeLessThan(small.name?.fontSize ?? 0);
  });
  it("a long name is shortened with … to fit", () => {
    expect(fitText("Ogre", 225, 21)).toBe("Ogre");
    const long = fitText("Test Ice Knight Commander of the Frozen Gate", 225, 21);
    expect(long.endsWith("…")).toBe(true);
    expect(long.length).toBeLessThan(25);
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

  it("sends what tokens show; the HP bar switch hides the bar but not the ring", async () => {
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
    await waitFor(() => expect(sent.at(-1)).toEqual({ t1: { hp: { current: 20, max: 40 }, name: "Ogre", ring: "bloodied", conditions: ["Prone"] } }), { timeout: 5000 });
    fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "HP bar" }));
    // The ring stays with the HP bar off: the players' baseline view of how a foe is doing.
    await waitFor(() => expect(sent.at(-1)).toEqual({ t1: { name: "Ogre", ring: "bloodied", conditions: ["Prone"] } }), { timeout: 5000 });
    fireEvent.click(screen.getByRole("checkbox", { name: "Name" }));
    await waitFor(() => expect(sent.at(-1)).toEqual({ t1: { ring: "bloodied", conditions: ["Prone"] } }), { timeout: 5000 });
  });
});
