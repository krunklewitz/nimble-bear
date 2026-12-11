// Lab Settings tab (user request 2026-12-10): how monster rolls start out (Show to, 3D dice) and the colour scheme,
// kept on this computer. Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { DiceTray, RollMessage } from "../src/platform/types";
import { newCampaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const brute: Monster = { id: "m-brute", name: "Test Brute", level: "2", minion: false, hp: 40, armor: "none", abilities: [{ name: "Stomp", text: "2d6 damage." }] };
const combatant: Combatant = { id: "c1", kind: "monster", name: "Test Brute", monsterId: "m-brute", armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 40, hpMax: 40 };

async function gm(diceTray: DiceTray | null = null) {
  const camp = newCampaign("camp", "2026-12-10T00:00:00Z");
  camp.monsters = [brute];
  camp.tracker = { active: true, round: 1, combatants: [combatant] };
  const store = createMemoryStore();
  await store.putSetting("campaign", JSON.stringify(camp));
  const sent: RollMessage[] = [];
  const platform = createMockPlatform({ role: "GM", diceTray });
  platform.sendRoll = async (m: RollMessage) => void sent.push(m);
  render(
    <PlatformProvider platform={platform}>
      <LibraryProvider version="0.9.21" store={store}>
        <App version="0.9.21" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  return sent;
}
const tab = async (name: string) => fireEvent.click(await screen.findByRole("tab", { name }));
const openBrute = async () => {
  const name = (await screen.findAllByText("Test Brute")).find((e) => e.closest("summary"));
  if (!name) throw new Error("no tracker row");
  if (!name.closest("details")?.open) fireEvent.click(name);
};

describe("Settings tab", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("monster rolls start out with the Show to and 3D dice picked in Settings", async () => {
    const throwDice = vi.fn<DiceTray["throwDice"]>(async (groups) => groups.map((g) => Array.from({ length: g.count }, () => 3)));
    const sent = await gm({ name: "Dice+", available: async () => true, throwDice });
    await tab("Settings");
    fireEvent.change(screen.getByRole("combobox", { name: "Show to" }), { target: { value: "public" } });
    fireEvent.click(await screen.findByRole("checkbox", { name: /3D dice \(Dice\+\)/ }));
    await tab("Tracker");
    await openBrute();
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6 for Stomp/ }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]?.privacy).toBe("public");
    expect(throwDice).toHaveBeenCalledTimes(1);
  });

  it("turning 3D dice off in a roll's Options doesn't change the default", async () => {
    localStorage.setItem("nimble-bear-lab:3d-dice-monsters", "on");
    const throwDice = vi.fn<DiceTray["throwDice"]>(async (groups) => groups.map((g) => Array.from({ length: g.count }, () => 3)));
    await gm({ name: "Dice+", available: async () => true, throwDice });
    await tab("Tracker");
    await openBrute();
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6 for Stomp/ }));
    fireEvent.click(await within(screen.getByRole("region", { name: "Roll result" })).findByRole("button", { name: "Options" }));
    const box = (await within(await screen.findByRole("dialog")).findByRole("checkbox", { name: "3D dice" })) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(localStorage.getItem("nimble-bear-lab:3d-dice-monsters")).toBe("on");
  });

  it("Options puts Show to back to the default, so the next one-tap roll isn't public (audit 2026-12-11)", async () => {
    const sent = await gm();
    await tab("Tracker");
    await openBrute();
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6 for Stomp/ }));
    await expect.poll(() => sent.length).toBe(1);
    const result = screen.getByRole("region", { name: "Roll result" });
    fireEvent.change(within(result).getByRole("combobox", { name: "Show to" }), { target: { value: "public" } });
    fireEvent.click(within(result).getByRole("button", { name: "Options" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6 for Stomp/ }));
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]?.privacy).toBe("gm");
  });

  it("the main menu has Characters, GM Tools and Settings; the colour scheme recolours the app at once", async () => {
    render(
      <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
        <LibraryProvider version="0.9.22" store={createMemoryStore()}>
          <App version="0.9.22" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Main menu" })).toBeTruthy();
    for (const h of ["Characters", "GM Tools", "Settings"]) expect(screen.getByRole("heading", { name: h })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Parchment/ }));
    expect(document.documentElement.dataset["scheme"]).toBe("parchment");
    expect(document.documentElement.style.getPropertyValue("--bg")).toBe("#efe2c2");
    expect(localStorage.getItem("nimble-bear-lab:color-scheme")).toBe("parchment");
    fireEvent.click(screen.getByRole("radio", { name: /Owlbear/ }));
    expect(document.documentElement.dataset["scheme"]).toBe("owlbear");
    expect(document.documentElement.style.getPropertyValue("--bg")).not.toBe("#efe2c2");
  });
});
