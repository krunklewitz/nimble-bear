// Fixes from the local test fights (v0.8.11): "1 monster standing", defeated monsters have no
// Acted button and no "LAST STAND", one row open at a time, and a monster that falls folds its row.
// Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { newCampaign, type Combatant } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const monster = (id: string, name: string, extra: Partial<Combatant> = {}): Combatant => ({ id, kind: "monster", name, armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 20, hpMax: 20, ...extra });

async function tracker(list: Combatant[]) {
  const camp = newCampaign("camp", "2026-12-03T00:00:00Z");
  camp.tracker = { active: true, round: 1, combatants: list };
  const store = createMemoryStore();
  await store.putSetting("campaign", JSON.stringify(camp));
  render(
    <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
      <LibraryProvider version="0.8.11" store={store}>
        <App version="0.8.11" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
}

const details = (name: string) => screen.getByText((_, el) => el?.textContent?.replace(" ✝", "") === name, { selector: ".row-name" }).closest("details") as HTMLDetailsElement;
const summary = (name: string) => details(name).querySelector("summary") as HTMLElement;

describe("tracker fixes from the test fights", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("says 1 monster, 2 monsters", async () => {
    await tracker([monster("a", "Alpha"), monster("b", "Beta", { defeated: true, hp: 0 })]);
    expect(await screen.findByText("1 monster standing")).toBeTruthy();
    // Sheet v3 (layout A): plain headings, and words where there were shield symbols and bare arrows.
    expect(document.querySelector(".gm")?.textContent).not.toMatch(/🛡/);
    expect(within(screen.getByRole("region", { name: "Monsters" })).getByRole("heading", { name: /^Monsters \d+$/ })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Roll log" })).toBeTruthy();
    cleanup();
    await tracker([monster("a", "Alpha"), monster("b", "Beta")]);
    expect(await screen.findByText("2 monsters standing")).toBeTruthy();
  });

  it("a defeated monster has no Acted button and no LAST STAND", async () => {
    await tracker([monster("a", "Queen", { defeated: true, hp: 0, hpMax: 48, legendary: true, lastStand: true, lastStandHp: 48 })]);
    await screen.findByText("0 monsters standing");
    expect(screen.queryByRole("button", { name: /has acted this round/ })).toBeNull();
    // Shown as out: it sits in the Out section (Lab Phase E), which replaced the Out tag.
    expect(summary("Queen").closest("section")?.getAttribute("aria-label")).toBe("Out");
    expect(summary("Queen").textContent).not.toContain("LAST STAND");
    expect(screen.queryByText(/Last Stand: it is Dying/)).toBeNull();
  });

  it("opens one row at a time", async () => {
    await tracker([monster("a", "Alpha"), monster("b", "Beta")]);
    await screen.findByText("2 monsters standing");
    fireEvent.click(summary("Alpha"));
    await waitFor(() => expect(details("Alpha").open).toBe(true));
    fireEvent.click(summary("Beta"));
    await waitFor(() => expect(details("Beta").open).toBe(true));
    expect(details("Alpha").open).toBe(false);
    fireEvent.click(summary("Beta"));
    await waitFor(() => expect(details("Beta").open).toBe(false));
  });

  it("Mark as acted is in the opened row; the row stays open and greys out once folded", async () => {
    await tracker([monster("a", "Alpha")]);
    fireEvent.click(summary("Alpha"));
    await waitFor(() => expect(details("Alpha").open).toBe(true));
    const acted = await screen.findByRole("button", { name: "Alpha has acted this round" });
    expect(acted.closest("summary")).toBeNull();
    fireEvent.click(acted);
    await waitFor(() => expect(screen.getByRole("button", { name: "Alpha has acted this round" }).getAttribute("aria-pressed")).toBe("true"));
    expect(details("Alpha").open).toBe(true);
    expect(details("Alpha").closest("li")?.className).toContain("done");
  });

  it("a monster that falls folds its row; it can be opened again", async () => {
    await tracker([monster("a", "Alpha", { hp: 5, hpMax: 5 })]);
    await screen.findByText("1 monster standing");
    fireEvent.click(summary("Alpha"));
    await waitFor(() => expect(details("Alpha").open).toBe(true));
    const box = screen.getByRole("textbox", { name: "Damage to Alpha" });
    fireEvent.change(box, { target: { value: "9" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await screen.findByText("0 monsters standing");
    await waitFor(() => expect(details("Alpha").open).toBe(false));
    fireEvent.click(summary("Alpha"));
    await waitFor(() => expect(details("Alpha").open).toBe(true));
  });
});
