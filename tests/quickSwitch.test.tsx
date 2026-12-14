// User requests 2026-12-14 (Lab v0.9.52): a − and + for Hit Dice in the sheet header (abilities that spend them in
// combat), and a quick switch between a character sheet and the GM tools that keeps each as it was.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getContent } from "../src/data/content";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { derive } from "../src/rules/derive";
import type { Character } from "../src/rules/persistence/character";
import { emptyMeta } from "../src/rules/persistence/loadDecision";
import { CURRENT_SCHEMA_VERSION } from "../src/rules/persistence/migrations";
import { setHitDiceRemaining } from "../src/rules/play";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { heroes } from "./helpers/heroes";

const hero = (id: string, name: string, level = 3): Character => {
  const h = heroes("class.zephyr", 1, level).at(-1);
  if (!h) throw new Error("no hero");
  return structuredClone({ ...h, id, name });
};

async function open(role: "GM" | "PLAYER", names: string[] = ["Vex"]) {
  const store = createMemoryStore();
  for (const [i, name] of names.entries()) await store.putCharacter({ id: `h${i + 1}`, schemaVersion: CURRENT_SCHEMA_VERSION, character: hero(`h${i + 1}`, name), meta: emptyMeta() });
  render(
    <PlatformProvider platform={{ ...createMockPlatform({ role }), host: "owlbear" }}>
      <LibraryProvider version="0.9.52" store={store}>
        <App version="0.9.52" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Vex/ }));
  await screen.findByRole("heading", { name: "Vex" });
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
});
afterEach(cleanup);

describe("Hit Dice by hand", () => {
  it("the rule keeps the count between 0 and the max", () => {
    const c = hero("h1", "Vex");
    const sheet = derive(getContent(), c);
    expect(sheet.hitDice.max).toBe(3);
    setHitDiceRemaining(c, sheet, 1);
    expect(derive(getContent(), c).hitDice.remaining).toBe(1);
    setHitDiceRemaining(c, sheet, -4);
    expect(derive(getContent(), c).hitDice.remaining).toBe(0);
    setHitDiceRemaining(c, sheet, 99);
    expect(derive(getContent(), c).hitDice.remaining).toBe(3);
  });

  it("the header has − and + that spend and return a Hit Die, and Undo takes it back", async () => {
    await open("PLAYER");
    const chip = () => document.querySelector(".hit-dice-chip")?.textContent?.replace(/\s+/g, " ");
    const minus = () => screen.getByRole("button", { name: "Spend 1 Hit Die" }) as HTMLButtonElement;
    const plus = () => screen.getByRole("button", { name: "Add 1 Hit Die" }) as HTMLButtonElement;
    expect(chip()).toContain("Hit Dice 3/3");
    expect(plus().disabled).toBe(true);
    fireEvent.click(minus());
    expect(chip()).toContain("Hit Dice 2/3");
    fireEvent.click(minus());
    fireEvent.click(minus());
    expect(chip()).toContain("Hit Dice 0/3");
    expect(minus().disabled).toBe(true);
    fireEvent.click(plus());
    expect(chip()).toContain("Hit Dice 1/3");
    fireEvent.click(screen.getByRole("button", { name: "Undo: Hit Dice +1" }));
    expect(chip()).toContain("Hit Dice 0/3");
  });
});

describe("quick switch between a sheet and the GM tools", () => {
  it("a player's sheet has no GM tools button", async () => {
    await open("PLAYER");
    expect(screen.queryByRole("button", { name: /GM tools/ })).toBeNull();
  });

  it("the GM goes from the sheet to the GM tools and back in one click each, and both stay as they were", async () => {
    await open("GM");
    // Something on the sheet that isn't saved anywhere: the Rest panel left open.
    fireEvent.click(screen.getByRole("button", { name: /Rest/ }));
    const restOpen = () => screen.queryAllByRole("button", { name: /Safe Rest/ }).length > 0;
    expect(restOpen()).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: /GM tools/ }));
    expect(await screen.findByRole("heading", { name: "GM tools" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Vex" })).toBeNull();
    // The GM tools open on Encounters when no fight is running; move to another tab.
    fireEvent.click(screen.getByRole("tab", { name: "Monsters" }));
    expect(screen.getByRole("tab", { name: "Monsters" }).getAttribute("aria-selected")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Open Vex's sheet" }));
    expect(screen.getByRole("heading", { name: "Vex" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "GM tools" })).toBeNull();
    expect(restOpen()).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: /GM tools/ }));
    expect(screen.getByRole("heading", { name: "GM tools" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Monsters" }).getAttribute("aria-selected")).toBe("true");
  });

  it("from the GM tools the GM can open another hero, and the Menu ends the quick switch", async () => {
    await open("GM", ["Vex", "Brakk"]);
    fireEvent.click(screen.getByRole("button", { name: /GM tools/ }));
    await screen.findByRole("heading", { name: "GM tools" });
    fireEvent.change(screen.getByRole("combobox", { name: "Open another character sheet" }), { target: { value: "h2" } });
    expect(await screen.findByRole("heading", { name: "Brakk" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /GM tools/ }));
    expect(screen.getByRole("button", { name: "Open Brakk's sheet" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to the main menu" }));
    expect(await screen.findByRole("heading", { name: "Main menu" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "GM tools" })).toBeNull();
    expect(document.querySelector(".sheet")).toBeNull();
  });
});
