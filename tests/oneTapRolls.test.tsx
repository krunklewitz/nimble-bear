// Lab Phase D (DESIGN.md §12, approved 2026-12-05): in the tracker a monster's dice button rolls with one tap (no
// dialog), one attack per tap even for a repeated attack (decided 2026-12-09), using the advantage stepper on the
// Actions heading; the result slides up from the bottom with Roll again and Options, and goes away by itself. The Monsters tab does the same since 2026-12-16 (user request).
// Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { DiceTray, RollMessage } from "../src/platform/types";
import { newCampaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const brute: Monster = {
  id: "m-brute",
  name: "Test Brute",
  level: "2",
  minion: false,
  hp: 40,
  armor: "none",
  abilities: [
    { name: "Chop (3×)", text: "1d8+1 damage." },
    { name: "Stomp", text: "2d6 damage, then Prone." },
  ],
};
const combatant: Combatant = { id: "c1", kind: "monster", name: "Test Brute", monsterId: "m-brute", armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 40, hpMax: 40 };

async function open(tab: "Tracker" | "Monsters", diceTray: DiceTray | null = null) {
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
      <LibraryProvider version="0.9.9" store={store}>
        <App version="0.9.9" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: tab }));
  if (tab === "Tracker") {
    // The roll log can list earlier rolls by name too: take the tracker row's.
    const name = (await screen.findAllByText("Test Brute")).find((e) => e.closest("summary"));
    if (!name) throw new Error("no tracker row");
    if (!name.closest("details")?.open) fireEvent.click(name);
  } else {
    fireEvent.click(await screen.findByText("Test Brute"));
  }
  return sent;
}

describe("one-tap monster rolls in the tracker", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("one tap rolls at once: no dialog, the result slides up, and it goes to the room", async () => {
    const sent = await open("Tracker");
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6 for Stomp/ }));
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await within(sheet).findByText(/Test Brute: Stomp 2d6/);
    await within(sheet).findByRole("button", { name: "Roll again" });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ character: "Test Brute", privacy: "gm" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Roll again" }));
    await within(screen.getByRole("region", { name: "Roll result" })).findByText(/Test Brute: Stomp/);
    await expect.poll(() => sent.length).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "Close the roll" }));
    expect(screen.queryByRole("region", { name: "Roll result" })).toBeNull();
  });

  it("a repeated attack shows ×3 and rolls ONE attack per tap", async () => {
    const sent = await open("Tracker");
    const chop = await screen.findByRole("button", { name: /Roll 1d8\+1 for Chop/ });
    expect(chop.textContent).toContain("×3");
    fireEvent.click(chop);
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    await within(sheet).findByText(/One of 3 attacks/);
    await expect.poll(() => sent.length).toBe(1);
    // One attack: one result line, not three.
    expect(sent[0]?.detail.filter((l) => /^#\d/.test(l))).toHaveLength(0);
  });

  it("the advantage stepper on the Actions heading applies to the next tap", async () => {
    const sent = await open("Tracker");
    const label = await screen.findByLabelText("Test Brute rolls: Normal");
    expect(label.textContent).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "More advantage for Test Brute" }));
    fireEvent.click(screen.getByRole("button", { name: "More advantage for Test Brute" }));
    expect(screen.getByLabelText("Test Brute rolls: Adv 2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Roll 2d6 for Stomp/ }));
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    await within(sheet).findByText("Advantage 2");
    await expect.poll(() => sent.length).toBe(1);
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "Less advantage for Test Brute" }));
    expect(screen.getByLabelText("Test Brute rolls: Dis 1")).toBeTruthy();
  });

  it("Options opens the dialog for one attack, with the stepper's advantage", async () => {
    await open("Tracker");
    fireEvent.click(screen.getByRole("button", { name: "More advantage for Test Brute" }));
    fireEvent.click(await screen.findByRole("button", { name: /Roll 1d8\+1 for Chop/ }));
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    fireEvent.click(await within(sheet).findByRole("button", { name: "Options" }));
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByRole("spinbutton", { name: /Times/ }) as HTMLInputElement).value).toBe("1");
    expect(within(dialog).getByText("+1")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Roll result" })).toBeNull();
  });

  it("Show to on the sheet holds for Roll again; closing it goes back to GM only", async () => {
    const sent = await open("Tracker");
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6 for Stomp/ }));
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    await expect.poll(() => sent.length).toBe(1);
    fireEvent.change(within(sheet).getByRole("combobox", { name: "Show to" }), { target: { value: "public" } });
    fireEvent.click(await within(sheet).findByRole("button", { name: "Roll again" }));
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]?.privacy).toBe("public");
    fireEvent.click(screen.getByRole("button", { name: "Close the roll" }));
    fireEvent.click(screen.getByRole("button", { name: /Roll 2d6 for Stomp/ }));
    await expect.poll(() => sent.length).toBe(3);
    expect(sent[2]?.privacy).toBe("gm");
  });

  it("monster rolls use no 3D dice unless turned on, even with the heroes' 3D dice on", async () => {
    localStorage.setItem("nimble-bear-lab:3d-dice", "on");
    const throwDice = vi.fn<DiceTray["throwDice"]>(async (groups) => groups.map((g) => Array.from({ length: g.count }, () => 3)));
    const sent = await open("Tracker", { name: "Dice+", available: async () => true, throwDice });
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6 for Stomp/ }));
    await expect.poll(() => sent.length).toBe(1);
    expect(throwDice).not.toHaveBeenCalled();
    // Turned on in the Options dialog, monster rolls use the tray.
    fireEvent.click(await within(screen.getByRole("region", { name: "Roll result" })).findByRole("button", { name: "Options" }));
    const dialog = await screen.findByRole("dialog");
    const box = (await within(dialog).findByRole("checkbox", { name: "3D dice" })) as HTMLInputElement;
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    fireEvent.click(within(dialog).getByRole("button", { name: "Roll" }));
    await expect.poll(() => throwDice.mock.calls.length).toBe(1);
    expect(localStorage.getItem("nimble-bear-lab:3d-dice")).toBe("on");
  });
});

describe("the Monsters tab rolls with one tap too (user request 2026-12-16)", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("a dice button rolls one attack at once, with the Adv/Dis dial; Options still opens the dialog", async () => {
    const sent = await open("Monsters");
    fireEvent.click(await screen.findByRole("button", { name: "More advantage for Test Brute" }));
    const chop = await screen.findByRole("button", { name: /Roll 1d8\+1 for Chop/ });
    expect(chop.textContent).toContain("×3");
    fireEvent.click(chop);
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    await within(sheet).findByText("Advantage 1");
    expect(screen.queryByRole("dialog")).toBeNull();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ privacy: "gm" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Options" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("the result goes away with a tap elsewhere, and Show to goes back to GM only", async () => {
    const sent = await open("Monsters");
    fireEvent.click(await screen.findByRole("button", { name: /Roll 2d6 for Stomp/ }));
    const sheet = await screen.findByRole("region", { name: "Roll result" });
    await expect.poll(() => sent.length).toBe(1);
    await waitFor(() => expect((within(sheet).getByRole("button", { name: "Roll again" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.pointerDown(within(sheet).getByRole("combobox", { name: "Show to" }));
    expect(screen.getByRole("region", { name: "Roll result" })).toBeTruthy();
    fireEvent.change(within(sheet).getByRole("combobox", { name: "Show to" }), { target: { value: "public" } });
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("region", { name: "Roll result" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Roll 2d6 for Stomp/ }));
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]?.privacy).toBe("gm");
  });
});
