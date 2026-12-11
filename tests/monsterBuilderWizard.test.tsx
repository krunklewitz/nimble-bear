// The experimental GMG monster builder wizard (Lab, user request 2026-12-11): walking it saves a monster the GM can
// roll. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { newCampaign } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

async function openBuilder() {
  const store = createMemoryStore();
  await store.putSetting("campaign", JSON.stringify(newCampaign("camp", "2026-12-11T00:00:00Z")));
  render(
    <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
      <LibraryProvider version="0.9.9" store={store}>
        <App version="0.9.9" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "Monsters" }));
  fireEvent.click(await screen.findByRole("button", { name: "Build a monster" }));
  return store;
}

const next = () => fireEvent.click(screen.getByRole("button", { name: "Next" }));

describe("monster builder wizard", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("builds a level 5 monster with an ability, and saves it to the campaign", async () => {
    const store = await openBuilder();
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Test Ice Brute" } });
    next();
    fireEvent.change(screen.getByLabelText(/^Level/), { target: { value: "5" } });
    expect(screen.getByText("64 HP")).toBeTruthy();
    next();
    fireEvent.change(screen.getByLabelText("Attack name"), { target: { value: "Slam" } });
    expect(screen.getByText(/Slam\. \(Reach 1\) 1d10\+15\./)).toBeTruthy();
    next();
    fireEvent.change(screen.getByLabelText("Ability"), { target: { value: "2:0" } });
    expect(screen.getByText("Brawler.")).toBeTruthy();
    next();
    expect(screen.getByText(/Save DC 13/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save monster" }));
    expect(await screen.findByText(/Built Test Ice Brute/)).toBeTruthy();
    await expect
      .poll(async () => {
        const saved = JSON.parse((await store.getSetting("campaign")) ?? "{}") as { monsters?: { name: string; hp?: number; abilities: { name: string }[] }[] };
        return saved.monsters?.find((m) => m.name === "Test Ice Brute");
      })
      .toMatchObject({ hp: 64, abilities: [{ name: "Slam" }, { name: "Brawler" }] });
  });

  it("a legendary monster shows HP per hero by armor, and Cancel leaves nothing behind", async () => {
    await openBuilder();
    fireEvent.click(screen.getByLabelText(/Legendary/));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Test Wyrm" } });
    next();
    fireEvent.change(screen.getByLabelText(/^Party level/), { target: { value: "10" } });
    expect(screen.getByText("86 HP per hero (33 at the Last Stand)")).toBeTruthy();
    expect(screen.getByText("64 HP per hero (20 at the Last Stand)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("button", { name: "Build a monster" })).toBeTruthy();
    expect(screen.queryByText("Test Wyrm")).toBeNull();
  });
});
