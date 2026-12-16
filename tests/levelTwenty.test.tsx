// Reaching level 20 (found 2026-12-15): the last level-up must still end on the "save your file" screen, not a dead end,
// and a level 20 hero isn't offered a level 21.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { emptyMeta } from "../src/rules/persistence/loadDecision";
import { CURRENT_SCHEMA_VERSION } from "../src/rules/persistence/migrations";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { heroes } from "./helpers/heroes";

describe("level 20", () => {
  afterEach(cleanup);
  it("the last level-up ends on the save reminder, then the sheet", async () => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
    const hero = heroes("class.hunter", 1, 19)[0];
    if (!hero?.build.stats) throw new Error("no hero");
    // Room under the +5 cap for every stat the helper raised.
    Object.assign(hero.build.stats.assign, { STR: 0, DEX: 0, INT: 0, WIL: 0 });
    const store = createMemoryStore();
    await store.putCharacter({ id: "h1", schemaVersion: CURRENT_SCHEMA_VERSION, character: { ...hero, id: "h1", name: "Vex" }, meta: emptyMeta() });
    render(
      <PlatformProvider platform={createMockPlatform()}>
        <LibraryProvider version="0.9.0" store={store}>
          <App version="0.9.0" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Vex/ }));
    fireEvent.click(await screen.findByRole("tab", { name: "Hero" }));
    fireEvent.click(await screen.findByRole("button", { name: "Level up to 20" }));
    fireEvent.click(screen.getByRole("button", { name: /^Take \+/ }));
    const skill = screen.getAllByRole("combobox")[0] as HTMLSelectElement;
    fireEvent.change(skill, { target: { value: "lore" } });
    for (const stat of [/STR/, /INT/]) fireEvent.click(screen.getByRole("checkbox", { name: stat }));
    fireEvent.click(screen.getByRole("button", { name: /^Confirm|^Level up|^Gain level/ }));
    expect(await screen.findByRole("heading", { name: "Level 20!" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Hero" }));
    expect((screen.getByRole("button", { name: "Highest level reached" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
