// One-tap rolls for heroes (user request 2026-12-16): Roll rolls at once, the result goes away by itself, advantage and
// bonuses are switched on beforehand, and the full window opens only with Dialog Box Rolls or when there is something to answer.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { rollSwitches, switchName } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { RollMessage } from "../src/platform/types";
import { derive } from "../src/rules/derive";
import type { Character } from "../src/rules/persistence/character";
import { emptyMeta } from "../src/rules/persistence/loadDecision";
import { CURRENT_SCHEMA_VERSION } from "../src/rules/persistence/migrations";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { RESULT_MS } from "../src/ui/useAutoDismiss";
import { CLASSES, heroes } from "./helpers/heroes";

const hero = (cls: string, level = 1): Character => {
  const h = heroes(cls, 1, level)[0];
  if (!h) throw new Error("no hero");
  const c = structuredClone({ ...h, id: "h1", name: "Vex" });
  c.play.combat = { active: true, round: 1, actions: 3, attacks: {}, reactionsUsed: [] };
  return c;
};

async function open(c: Character) {
  const store = createMemoryStore();
  await store.putCharacter({ id: c.id, schemaVersion: CURRENT_SCHEMA_VERSION, character: c, meta: emptyMeta() });
  const platform = createMockPlatform();
  const sent: RollMessage[] = [];
  platform.sendRoll = async (m: RollMessage) => void sent.push(m);
  render(
    <PlatformProvider platform={platform}>
      <LibraryProvider version="0.9.9" store={store}>
        <App version="0.9.9" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Vex/ }));
  await screen.findByRole("tab", { name: "Play" });
  return sent;
}
const firstAttack = () => {
  const b = within(document.getElementById("sheet-attacks")?.closest("section") ?? document.body).getAllByRole("button", { name: "Roll" })[0];
  if (!b) throw new Error("no attack");
  return b;
};
const actionsLeft = () => screen.getByRole("group", { name: /actions left/ }).getAttribute("aria-label");
const result = () => screen.queryByRole("region", { name: "Roll result" });

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("one-tap hero rolls", () => {
  it("Roll rolls at once, shown to everyone, and pays; a double-click is one attack; Undo gives the action back", async () => {
    const sent = await open(hero("class.hunter"));
    fireEvent.click(firstAttack());
    fireEvent.click(firstAttack());
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.privacy).toBe("public");
    await waitFor(() => expect(actionsLeft()).toBe("2 actions left"));
    fireEvent.click(await screen.findByRole("button", { name: "↶ Undo", hidden: false, description: /already seen/ }));
    expect(actionsLeft()).toBe("3 actions left");
    expect(result()).toBeNull();
    expect(sent).toHaveLength(1);
  });

  it("the result goes away by itself", async () => {
    await open(hero("class.hunter"));
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    fireEvent.click(firstAttack());
    await waitFor(() => expect(result()?.querySelector(".total")).toBeTruthy());
    act(() => void vi.advanceTimersByTime(RESULT_MS - 500));
    expect(result()).toBeTruthy();
    act(() => void vi.advanceTimersByTime(1000));
    expect(result()).toBeNull();
  });

  it("a tap on the result clears it away, so the button under it can be used; its Undo still works", async () => {
    await open(hero("class.hunter"));
    fireEvent.click(firstAttack());
    await waitFor(() => expect(result()?.querySelector(".total")).toBeTruthy());
    fireEvent.pointerDown(screen.getByRole("button", { name: "↶ Undo", description: /already seen/ }));
    expect(result()).toBeTruthy();
    fireEvent.pointerDown(result()?.querySelector(".total") as Element);
    expect(result()).toBeNull();
  });

  it("advantage goes back to 0 after the roll; Hunter's Mark stays on and its two choices exclude each other", async () => {
    const sent = await open(hero("class.hunter"));
    const bar = screen.getByRole("group", { name: "Next roll" });
    fireEvent.click(within(bar).getByRole("button", { name: "More advantage for your" }));
    const adv = () => within(bar).getByRole("button", { name: /Hunter’s Mark: advantage/ });
    const dmg = () => within(bar).getByRole("button", { name: /Hunter’s Mark: \+LVL/ });
    fireEvent.click(dmg());
    fireEvent.click(adv());
    expect(dmg().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(firstAttack());
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.detail.join(" ")).toMatch(/Advantage \+1 Applied: Hunter’s Mark: advantage vs your Quarry d\d+: \S+ \S+ \S+/); // 1 die and 2 extra
    await waitFor(() => expect(within(bar).getByLabelText("your rolls: Normal")).toBeTruthy());
    expect(adv().getAttribute("aria-pressed")).toBe("true");
  });

  it("the button says how rolls work, and stays until tapped again: Dialog Box Rolls opens the window every time and removes Next roll", async () => {
    const sent = await open(hero("class.hunter"));
    const strip = () => screen.queryByRole("group", { name: "Next roll" });
    expect(strip()?.closest("header")).toBeTruthy(); // in the sticky banner
    fireEvent.click(screen.getByRole("button", { name: "More advantage for your" }));
    fireEvent.click(screen.getByRole("button", { name: "1-Click Rolls" }));
    expect(strip()).toBeNull();
    for (let i = 0; i < 2; i++) {
      fireEvent.click(firstAttack());
      const dialog = screen.getByRole("dialog");
      expect(sent).toHaveLength(i);
      fireEvent.click(within(dialog).getByRole("button", { name: "Roll" }));
      await waitFor(() => expect(sent).toHaveLength(i + 1));
      expect(sent[i]?.detail.join(" ")).not.toMatch(/Advantage \+1/); // the hidden strip isn't used
      fireEvent.click(await screen.findByRole("button", { name: "Done" }));
    }
    // Leaving the sheet keeps it.
    fireEvent.click(screen.getByRole("button", { name: "Back to the main menu" }));
    fireEvent.click(await screen.findByRole("button", { name: /Vex/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Dialog Box Rolls" }));
    expect(screen.getByRole("button", { name: "1-Click Rolls" })).toBeTruthy();
    expect(strip()).toBeTruthy();
    fireEvent.click(firstAttack());
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(sent).toHaveLength(3));
  });

  it("Next roll is in the banner on Play and Skills, and nowhere else", async () => {
    await open(hero("class.hunter"));
    for (const [tab, there] of [["Skills", true], ["Gear", false], ["Reference", false], ["Rolls", false], ["Hero", false], ["Play", true]] as const) {
      fireEvent.click(screen.getByRole("tab", { name: tab }));
      expect(!!screen.queryByRole("group", { name: "Next roll" })?.closest("header"), tab).toBe(there);
    }
  });

  // "gain advantage for every 2 spent" (Zephyr 3.1 PDF 3). The box said "how much to spend" but counted advantages.
  it.each([["1-click", 4, 2], ["dialog", 4, 2], ["1-click", 5, 2], ["1-click", 2, 1]] as const)("%s: Piercing Blows with %i Momentum gives %i advantage", async (mode, typed, advantage) => {
    const c = hero("class.zephyr", 5);
    c.play.resources["resource.zephyr.momentum"] = { current: 10 };
    const sent = await open(c);
    const card = screen.getAllByText("Unarmed Strike").map((e) => e.closest("li")).find((li) => li?.querySelector(".roll-btn"));
    const roll = () => fireEvent.click(card?.querySelector(".roll-btn") as HTMLElement);
    const name = "Piercing Blows: advantage per 2 Momentum";
    let box: HTMLElement;
    if (mode === "dialog") {
      fireEvent.click(screen.getByRole("button", { name: "1-Click Rolls" }));
      roll();
      const dialog = screen.getByRole("dialog");
      fireEvent.click(within(dialog).getByRole("checkbox", { name: /Piercing Blows/ }));
      box = within(dialog).getByRole("spinbutton", { name: `${name}: how much to spend` });
    } else {
      fireEvent.click(screen.getByRole("button", { name }));
      box = screen.getByRole("spinbutton", { name: `${name}: how much to spend` });
    }
    expect((box as HTMLInputElement).value).toBe("2");
    fireEvent.change(box, { target: { value: String(typed) } });
    expect(screen.getByText(`Momentum → ${advantage} advantage`)).toBeTruthy();
    if (mode === "dialog") fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Roll" }));
    else roll();
    await waitFor(() => expect(sent).toHaveLength(1));
    const left = within(screen.getByRole("group", { name: "Momentum counter", hidden: true }));
    expect(left.getByText((_t, e) => e?.className === "big-counter-value").textContent).toMatch(new RegExp(`^${10 - advantage * 2}/`));
    // One die dropped (✗) for each advantage.
    expect(sent[0]?.detail.join(" ").match(/✗/g)).toHaveLength(advantage);
  });

  it("Lay on Hands still asks how much to spend", async () => {
    await open(hero("class.oathsworn"));
    const card = screen.getAllByText("Lay on Hands").map((e) => e.closest("li")).find((li) => li?.querySelector(".roll-btn"));
    fireEvent.click(card?.querySelector(".roll-btn") as HTMLElement);
    expect(within(await screen.findByRole("dialog")).getByRole("spinbutton", { name: "Points to spend" })).toBeTruthy();
  });
});

describe("changing a roll after seeing it (audit 2026-12-17)", () => {
  const change = async () => fireEvent.click(await screen.findByRole("button", { name: "Change this roll" }));
  const panel = () => screen.getByRole("group", { name: "Change this roll" });

  it.each(["1-click", "dialog"])("%s: a die raised to its max crits, the table sees it, and nothing is paid twice", async (mode) => {
    const sent = await open(hero("class.hunter"));
    if (mode === "dialog") fireEvent.click(screen.getByRole("button", { name: "1-Click Rolls" }));
    fireEvent.click(firstAttack());
    if (mode === "dialog") fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    await change();
    fireEvent.click(within(panel()).getByRole("button", { name: /Primary Die/ }));
    fireEvent.click(within(panel()).getByRole("button", { name: "Lower the picked dice by 1" }));
    fireEvent.click(within(panel()).getByRole("button", { name: "Max" }));
    fireEvent.change(within(panel()).getByRole("textbox", { name: "Extra dice or bonus" }), { target: { value: "50" } });
    fireEvent.click(within(panel()).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.label).toMatch(/\(changed\)$/);
    expect(sent[1]?.crit).toBe(true);
    expect(sent[1]?.total).toBeGreaterThan(50);
    expect(sent[1]?.detail).toContain("Extra: +50");
    await waitFor(() => expect(screen.queryByRole("group", { name: "Change this roll" })).toBeNull());
    if (mode === "dialog") fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(actionsLeft()).toBe("2 actions left");
  });

  it("the result waits while it's being changed, and Reroll all costs nothing more", async () => {
    const sent = await open(hero("class.hunter"));
    fireEvent.click(firstAttack());
    await waitFor(() => expect(sent).toHaveLength(1));
    await change();
    fireEvent.pointerDown(within(panel()).getByText(/Tap dice/));
    expect(result()).toBeTruthy();
    fireEvent.click(within(panel()).getByRole("button", { name: "Reroll all" }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.detail.join()).toMatch(/all dice rerolled/);
    expect(actionsLeft()).toBe("2 actions left");
  });

  it("an ability used after the roll is paid then, and Undo gives both back", async () => {
    const c = hero("class.zephyr", 20);
    c.play.resources["resource.zephyr.momentum"] = { current: 9 };
    const sent = await open(c);
    // Every die shows 3: a hit, not a crit.
    const random = vi.spyOn(crypto, "getRandomValues").mockImplementation((buf) => {
      (buf as Uint32Array).fill(2);
      return buf;
    });
    fireEvent.click(firstAttack());
    await waitFor(() => expect(sent).toHaveLength(1));
    random.mockRestore();
    const n = 1;
    await change();
    fireEvent.click(within(panel()).getByRole("button", { name: /^Momentum: \+damage/ }));
    fireEvent.change(within(panel()).getByRole("spinbutton", { name: /Momentum/ }), { target: { value: "4" } });
    fireEvent.click(within(panel()).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(sent).toHaveLength(n + 1));
    expect((sent[n]?.total ?? 0) - (sent[n - 1]?.total ?? 0)).toBe(8);
    fireEvent.click(await screen.findByRole("button", { name: "↶ Undo", description: /already seen/ }));
    expect(actionsLeft()).toBe("3 actions left");
  });

  it("an extra die typed beside Next roll goes on the next roll only", async () => {
    const sent = await open(hero("class.hunter"));
    const box = within(screen.getByRole("group", { name: "Next roll" })).getByRole("textbox", { name: "Extra dice or bonus" });
    fireEvent.change(box, { target: { value: "+7" } });
    fireEvent.click(firstAttack());
    await waitFor(() => expect(sent).toHaveLength(1));
    if (!sent[0]?.miss) expect(sent[0]?.detail).toContain("Extra: +7");
    await waitFor(() => expect((box as HTMLInputElement).value).toBe(""));
  });
});

describe("the bonuses offered beside Next roll", () => {
  it.each(CLASSES)("%s: every tickable attack, check and save bonus is on a strip, and no two names read the same", (who) => {
    for (const c of heroes(who)) {
      const sheet = derive(getContent(), c);
      for (const areas of [["attack"], ["check", "save"]] as const) {
        const views = areas.flatMap((a) => rollSwitches(sheet, a, {}));
        const names = views.map((v) => switchName(v, views));
        expect(new Set(names).size, `${who}: ${names.join(" | ")}`).toBe(new Set(views.map((v) => v.option.id)).size);
      }
      const offered = new Set((["attack", "check", "save"] as const).flatMap((a) => rollSwitches(sheet, a, {}).map((v) => v.option.id)));
      const spells = new Set(sheet.spells.known.filter((k) => k.def.roll && !k.aboveTier).map((k) => k.def.id));
      const usable = (o: (typeof sheet.rollOptions)[number]) => !o.action || [o.action].flat().some((id) => spells.has(id) || sheet.actions.some((a) => a.id === id && a.roll));
      // "reroll" and the like, and `after` options, are choices after the roll: under "Change this roll".
      const missing = sheet.rollOptions.filter((o) => o.mode === "toggle" && !o.after && !["reroll", "maximize", "critRange", "missRange"].includes(o.change) && ["attack", "damage", "check", "save"].includes(o.on) && usable(o) && !offered.has(o.id));
      expect(missing.map((o) => o.label), who).toEqual([]);
    }
  });
});
