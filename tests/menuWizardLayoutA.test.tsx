// Sheet v3 slice 6 (v0.9.50): the main menu, the new-hero wizard and the level-up screen in layout A.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

function renderApp(role: "GM" | "PLAYER" = "GM") {
  localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  return render(
    <PlatformProvider platform={createMockPlatform({ role })}>
      <LibraryProvider version="0.9.50" store={createMemoryStore()}>
        <App version="0.9.50" />
      </LibraryProvider>
    </PlatformProvider>,
  );
}

const next = () => fireEvent.click(screen.getByRole("button", { name: /^Next: / }));

async function createGrace() {
  fireEvent.click(await screen.findByRole("button", { name: "+ New hero" }));
  fireEvent.click(await screen.findByRole("radio", { name: /^Shepherd/ }));
  next();
  fireEvent.click(screen.getByRole("radio", { name: /^Human/ }));
  next();
  fireEvent.click(screen.getByRole("radio", { name: /^Wild One/ }));
  next();
  fireEvent.click(screen.getByRole("radio", { name: /^Standard/ }));
  next();
  fireEvent.click(screen.getByRole("button", { name: "Add a point to Influence" }));
  fireEvent.click(screen.getByRole("button", { name: "Add a point to Influence" }));
  fireEvent.click(screen.getByRole("button", { name: "Add a point to Insight" }));
  fireEvent.click(screen.getByRole("button", { name: "Add a point to Perception" }));
  next();
  next();
  next();
  fireEvent.change(screen.getByLabelText("Hero name"), { target: { value: "Grace" } });
  fireEvent.click(screen.getByRole("button", { name: "Create hero" }));
  await screen.findByRole("heading", { name: "Grace" });
}

describe("main menu, wizard and level-up (layout A)", () => {
  beforeAll(() => {
    URL.createObjectURL = vi.fn(() => "blob:test");
    URL.revokeObjectURL = vi.fn();
  });
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it("the main menu has a group per job, and every way in is still there", async () => {
    renderApp();
    expect(await screen.findByRole("heading", { name: "Main menu" })).toBeTruthy();
    for (const h of ["Characters", "Add a character", "Backups", "GM Tools", "Settings"]) expect(screen.getByRole("heading", { name: h })).toBeTruthy();
    const add = screen.getByRole("region", { name: "Add a character" });
    for (const b of ["+ New hero", "Load character file", "Paste character file"]) expect(within(add).getByRole("button", { name: b })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "GM Tools" })).getByRole("button", { name: /^GM tools/ })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Settings" })).getAllByRole("radio").length).toBeGreaterThan(1);
    // Snapshots is a labelled card that says what it's for, and its screen has a way back.
    const snaps = within(screen.getByRole("region", { name: "Backups" })).getByRole("button", { name: /^Snapshots and deleted characters/ });
    expect(snaps.textContent).toContain("Bring back an earlier copy");
    fireEvent.click(snaps);
    expect(await screen.findByRole("heading", { name: "Snapshots" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(screen.getByRole("heading", { name: "Main menu" })).toBeTruthy();
  });

  it("a player's main menu has no GM Tools group", async () => {
    render(
      <PlatformProvider platform={{ ...createMockPlatform({ role: "PLAYER" }), host: "owlbear" }}>
        <LibraryProvider version="0.9.50" store={createMemoryStore()}>
          <App version="0.9.50" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "Characters" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "GM Tools" })).toBeNull();
  });

  it("the wizard names its steps, says where Next and Back lead, and uses words for saves", async () => {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "+ New hero" }));
    expect(await screen.findByRole("heading", { name: "New hero: Class" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to the main menu" }).textContent).toBe("← Menu");
    expect(screen.getByText(/^Step 1 of 8\./)).toBeTruthy();
    const steps = within(screen.getByRole("list", { name: "Steps" })).getAllByRole("button");
    expect(steps.map((b) => b.textContent)).toEqual(["1 Class", "2 Ancestry", "3 Background", "4 Stats", "5 Skills", "6 Languages", "7 Equipment", "8 Name & review"]);
    expect(document.querySelector(".wizard")?.textContent).not.toMatch(/[▲▼]/);
    expect(screen.getByRole("radio", { name: /^Shepherd/ }).closest("label")?.textContent).toMatch(/Saves: advantage on [A-Z]{3}, disadvantage on [A-Z]{3}/);

    fireEvent.click(screen.getByRole("radio", { name: /^Shepherd/ }));
    expect(screen.getByRole("region", { name: "Level 1 features" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next: Ancestry →" })).toBeTruthy();
    next();
    expect(screen.getByRole("heading", { name: "New hero: Ancestry" })).toBeTruthy();
    expect(screen.getByText(/^Step 2 of 8\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "← Back: Class" })).toBeTruthy();
    // A finished step shows a tick and still takes you back to it.
    const done = within(screen.getByRole("list", { name: "Steps" })).getAllByRole("button")[0] as HTMLElement;
    expect(done.textContent).toBe("✓ Class");
    fireEvent.click(done);
    expect(screen.getByRole("heading", { name: "New hero: Class" })).toBeTruthy();
    expect((screen.getByRole("radio", { name: /^Shepherd/ }) as HTMLInputElement).checked).toBe(true);

    // Leaving keeps the answers; Start over clears them.
    fireEvent.click(screen.getByRole("button", { name: "Back to the main menu" }));
    fireEvent.click(await screen.findByRole("button", { name: "+ New hero" }));
    expect(((await screen.findByRole("radio", { name: /^Shepherd/ })) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect((screen.getByRole("radio", { name: /^Shepherd/ }) as HTMLInputElement).checked).toBe(false);
  });

  it("a made hero is a card on the main menu with its level and class, and the level-up screen has plain groups", async () => {
    renderApp();
    await createGrace();
    fireEvent.click(screen.getByRole("button", { name: "Back to the main menu" }));
    const card = await screen.findByRole("button", { name: /^Grace/ });
    expect(card.textContent).toContain("Level 1 Shepherd");
    expect(card.closest("li")?.className).toContain("row-item");
    fireEvent.click(card);
    await screen.findByRole("heading", { name: "Grace" });

    fireEvent.click(screen.getByRole("tab", { name: "Hero" }));
    fireEvent.click(screen.getByRole("button", { name: "Level up to 2" }));
    expect(await screen.findByRole("heading", { name: /^Level up: Grace → level 2$/ })).toBeTruthy();
    for (const g of ["New features", "More HP", "Skill point"]) expect(screen.getByRole("region", { name: g })).toBeTruthy();
    expect(document.querySelector(".wizard .panel")).toBeNull();
    const confirm = screen.getByRole("button", { name: "Confirm level 2" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    // Both ways out go back to the sheet without levelling.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("heading", { name: "Grace" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Hero" }));
    expect(screen.getByRole("button", { name: "Level up to 2" })).toBeTruthy();
  });
});
