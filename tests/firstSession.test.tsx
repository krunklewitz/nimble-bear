// Requests from the first session (v0.8.6): no "by hand" design notes on players' sheets, every
// roll starts shown to everyone, and a Dice+ that stops answering is noticed instead of silently
// rolling in the app.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { DiceTray, Platform } from "../src/platform/types";
import { CURRENT_SCHEMA_VERSION } from "../src/rules/persistence/migrations";
import { emptyMeta } from "../src/rules/persistence/loadDecision";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { CLASSES, heroes } from "./helpers/heroes";

async function openHero(cls: string, platform: Platform = createMockPlatform()) {
  const hero = heroes(cls, 1, 20)[0];
  if (!hero) throw new Error("no hero");
  const store = createMemoryStore();
  await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: { ...hero, id: "h1", name: "Vex" }, meta: emptyMeta() });
  render(
    <PlatformProvider platform={platform}>
      <LibraryProvider version="0.8.6" store={store}>
        <App version="0.8.6" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Vex/ }));
  await screen.findByRole("heading", { name: /^Vex/ });
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
});
afterEach(cleanup);

describe("no design notes on players' sheets", () => {
  for (const cls of CLASSES) {
    it(`${cls}: Play, Reference and Skills tabs never say "by hand"`, async () => {
      await openHero(cls);
      expect(document.body.textContent).not.toMatch(/by hand|✋/i);
      // Every group on Play (sheet v3, layout A), then the other tabs.
      for (const chip of [/^Reactions \d+$/, /^Always on \d+$/, /^Out of combat \d+$/]) {
        fireEvent.click(screen.getByRole("button", { name: chip }));
        expect(document.body.textContent).not.toMatch(/by hand|✋/i);
      }
      for (const tab of ["Reference", "Skills"]) {
        fireEvent.click(screen.getByRole("tab", { name: tab }));
        expect(document.body.textContent).not.toMatch(/by hand|✋/i);
      }
    });
  }
});

describe("who sees a roll", () => {
  it("starts on Everyone even after a hidden roll, and says plainly when the GM won't see it", async () => {
    localStorage.setItem("nimble-bear-lab:roll-privacy", "self"); // left by v0.8.5
    await openHero("class.hexbinder");
    // Options opens the full window for the next roll (one-tap rolls, user request 2026-12-16).
    fireEvent.click(screen.getByRole("button", { name: "Options…" }));
    fireEvent.click(screen.getByRole("button", { name: /Roll Initiative/ }));
    const dialog = screen.getByRole("dialog");
    const showTo = within(dialog).getByRole("combobox", { name: "Show to" }) as HTMLSelectElement;
    expect(showTo.value).toBe("public");
    expect(within(dialog).queryByText(/will see this roll/)).toBeNull();
    fireEvent.change(showTo, { target: { value: "self" } });
    expect(within(dialog).getByText("Only you will see this roll. The GM won't.")).toBeTruthy();
    fireEvent.change(showTo, { target: { value: "gm" } });
    expect(within(dialog).getByText("Only you and the GM will see this roll.")).toBeTruthy();
  });

  it("a player can send a roll to the GM only: Show to is labelled, and the roll goes out as GM only (user request 2026-12-11)", async () => {
    const platform = createMockPlatform();
    const sent: { privacy: string }[] = [];
    platform.sendRoll = async (m) => void sent.push(m);
    await openHero("class.hexbinder", platform);
    // Options opens the full window for the next roll (one-tap rolls, user request 2026-12-16).
    fireEvent.click(screen.getByRole("button", { name: "Options…" }));
    fireEvent.click(screen.getByRole("button", { name: /Roll Initiative/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Show to")).toBeTruthy();
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Show to" }), { target: { value: "gm" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.privacy).toBe("gm");
  });
});

describe("Dice+ that stops answering", () => {
  it("asks again at the roll; if it doesn't answer, says so and rolls in the app", async () => {
    let answering = true;
    const throwDice = vi.fn<DiceTray["throwDice"]>(async (groups) => groups.map((g) => Array.from({ length: g.count }, () => 1)));
    const tray: DiceTray = { name: "Dice+", available: async () => answering, throwDice };
    const platform = createMockPlatform({ diceTray: tray });
    const notify = vi.spyOn(platform, "notify");
    await openHero("class.hexbinder", platform);

    // Dice+ answered when the dialog opened, then went quiet (players changing their dice).
    // Options opens the full window for the next roll (one-tap rolls, user request 2026-12-16).
    fireEvent.click(screen.getByRole("button", { name: "Options…" }));
    fireEvent.click(screen.getByRole("button", { name: /Roll Initiative/ }));
    await screen.findByText("3D dice");
    answering = false;
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.stringMatching(/Dice\+ didn't answer/), "WARNING"));
    expect(throwDice).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));

    // It answers again: the next roll uses it, even though it was quiet when this dialog opened.
    answering = true;
    const attack = screen.getAllByRole("button", { name: "Roll" })[0]; // initiative started combat: roll an attack
    if (!attack) throw new Error("no attack to roll");
    fireEvent.click(screen.getByRole("button", { name: "Options…" }));
    fireEvent.click(attack);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(throwDice).toHaveBeenCalled());
  });
});
