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

async function openBuilder(build = true) {
  const store = createMemoryStore();
  const camp = newCampaign("camp", "2026-12-11T00:00:00Z");
  camp.monsters.push({ id: "monster.beast", name: "Test Snow Beast", level: "6", minion: false, armor: "none", size: "large", hp: 99, abilities: [{ name: "Claws (2x)", text: "1d10+5." }, { name: "Thick Fur", text: "Resists cold." }] });
  await store.putSetting("campaign", JSON.stringify(camp));
  render(
    <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
      <LibraryProvider version="0.9.9" store={store}>
        <App version="0.9.9" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "Monsters" }));
  if (build) fireEvent.click(await screen.findByRole("button", { name: "Build a monster" }));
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
    fireEvent.change(screen.getByLabelText(/^Average level of the party/), { target: { value: "10" } });
    expect(screen.getByText("86 HP per hero (33 at the Last Stand)")).toBeTruthy();
    expect(screen.getByText("64 HP per hero (20 at the Last Stand)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("button", { name: "Build a monster" })).toBeTruthy();
    expect(screen.queryByText("Test Wyrm")).toBeNull();
  });

  it("rebuilds an existing monster as legendary, in place, keeping its non-attack abilities", async () => {
    const store = await openBuilder(false);
    fireEvent.click(await screen.findByText("Test Snow Beast"));
    fireEvent.click(await screen.findByRole("button", { name: "Rebuild" }));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Test Snow Beast");
    fireEvent.click(screen.getByLabelText(/Legendary/));
    next();
    next();
    next();
    expect((screen.getByRole("checkbox", { name: /Thick Fur/ }) as HTMLInputElement).checked).toBe(true);
    // On a legendary monster an attack can become its big action, re-diced to the table (GMG p.40-41).
    const becomes = screen.getByLabelText(/Becomes/) as HTMLSelectElement;
    expect(becomes.value).toBe("drop");
    fireEvent.change(becomes, { target: { value: "big" } });
    expect(screen.getByText(/^Gives: /)).toBeTruthy();
    next();
    fireEvent.click(screen.getByLabelText(/In place of Test Snow Beast/));
    fireEvent.click(screen.getByRole("button", { name: "Save monster" }));
    await expect
      .poll(async () => {
        const saved = JSON.parse((await store.getSetting("campaign")) ?? "{}") as { monsters: { id: string; legendary?: string; abilities: { name: string }[] }[] };
        return saved.monsters;
      })
      .toMatchObject([{ id: "monster.beast", legendary: "Legendary", abilities: [{ name: "Move & Strike" }, { name: "Claws (2x)" }, { name: "Thick Fur" }] }]);
  });
});
