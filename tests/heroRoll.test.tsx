// A hero's rolls: every Roll button opens the roll window (the user took one-tap rolls for heroes out again on 2026-12-17:
// their bonuses crowded the sheet), and a roll can be changed after seeing it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { attackGroup, attackTags, optionsFor, switchName } from "../src/app/rolls";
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
/** Opens the first attack and rolls it. */
const rollFirstAttack = async () => {
  fireEvent.click(firstAttack());
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Roll" }));
};
const actionsLeft = () => screen.getByRole("group", { name: /actions left/ }).getAttribute("aria-label");

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
});
afterEach(() => {
  cleanup();
});

describe("rolling", () => {
  it("every Roll button opens the window; rolling shows everyone and pays once; nothing about one-click rolls is on the sheet", async () => {
    const sent = await open(hero("class.hunter"));
    for (const tab of ["Skills", "Gear", "Reference", "Play"]) {
      fireEvent.click(screen.getByRole("tab", { name: tab }));
      expect(screen.queryByRole("group", { name: "Next roll" })).toBeNull();
      expect(screen.queryByRole("button", { name: /1-Click Rolls|Dialog Box Rolls/ })).toBeNull();
    }
    for (let i = 0; i < 2; i++) {
      await rollFirstAttack();
      await waitFor(() => expect(sent).toHaveLength(i + 1));
      expect(sent[i]?.privacy).toBe("public");
      fireEvent.click(await screen.findByRole("button", { name: "Done" }));
      expect(actionsLeft()).toBe(`${2 - i} actions left`);
    }
  });

  // "gain advantage for every 2 spent" (Zephyr 3.1 PDF 3). The box said "how much to spend" but counted advantages.
  it.each([[4, 2], [5, 2], [2, 1]] as const)("Piercing Blows with %i Momentum gives %i advantage", async (typed, advantage) => {
    const c = hero("class.zephyr", 5);
    c.play.resources["resource.zephyr.momentum"] = { current: 10 };
    const sent = await open(c);
    const card = screen.getAllByText("Unarmed Strike").map((e) => e.closest("li")).find((li) => li?.querySelector(".roll-btn"));
    fireEvent.click(card?.querySelector(".roll-btn") as HTMLElement);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Piercing Blows/ }));
    const box = within(dialog).getByRole("spinbutton", { name: "Piercing Blows: advantage per 2 Momentum: how much to spend" }) as HTMLInputElement;
    expect(box.value).toBe("2");
    fireEvent.change(box, { target: { value: String(typed) } });
    expect(screen.getByText(`Momentum → ${advantage} advantage`)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    const left = within(screen.getByRole("group", { name: "Momentum counter", hidden: true }));
    expect(left.getByText((_t, e) => e?.className === "big-counter-value").textContent).toMatch(new RegExp(`^${10 - advantage * 2}/`));
    // One die dropped (✗) for each advantage.
    expect(sent[0]?.detail.join(" ").match(/✗/g)).toHaveLength(advantage);
  });

  it("an extra number typed in the window is added to that roll", async () => {
    const sent = await open(hero("class.hunter"));
    fireEvent.click(firstAttack());
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Extra dice or bonus" }), { target: { value: "+7" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    if (!sent[0]?.miss) expect(sent[0]?.detail).toContain("Extra: +7");
  });

  it("Lay on Hands asks how much to spend", async () => {
    await open(hero("class.oathsworn"));
    const card = screen.getAllByText("Lay on Hands").map((e) => e.closest("li")).find((li) => li?.querySelector(".roll-btn"));
    fireEvent.click(card?.querySelector(".roll-btn") as HTMLElement);
    expect(within(await screen.findByRole("dialog")).getByRole("spinbutton", { name: "Points to spend" })).toBeTruthy();
  });
});

describe("changing a roll after seeing it (audit 2026-12-17)", () => {
  const change = async () => fireEvent.click(await screen.findByRole("button", { name: "Change this roll" }));
  const panel = () => screen.getByRole("group", { name: "Change this roll" });

  it("a die raised to its max crits, the table sees it, and nothing is paid twice", async () => {
    const sent = await open(hero("class.hunter"));
    await rollFirstAttack();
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
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(actionsLeft()).toBe("2 actions left");
  });

  it("Reroll all costs nothing more", async () => {
    const sent = await open(hero("class.hunter"));
    await rollFirstAttack();
    await waitFor(() => expect(sent).toHaveLength(1));
    await change();
    fireEvent.click(within(panel()).getByRole("button", { name: "Reroll all" }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.detail.join()).toMatch(/all dice rerolled/);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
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
    await rollFirstAttack();
    await waitFor(() => expect(sent).toHaveLength(1));
    random.mockRestore();
    const n = 1;
    await change();
    fireEvent.click(within(panel()).getByRole("button", { name: /^Momentum: \+damage/ }));
    fireEvent.change(within(panel()).getByRole("spinbutton", { name: /Momentum/ }), { target: { value: "4" } });
    fireEvent.click(within(panel()).getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(sent).toHaveLength(n + 1));
    expect((sent[n]?.total ?? 0) - (sent[n - 1]?.total ?? 0)).toBe(8);
    const momentum = () => within(screen.getByRole("group", { name: "Momentum counter" })).getByText((_t, e) => e?.className === "big-counter-value").textContent;
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));
    expect(momentum()).toMatch(/^5/);
    // The header's Undo takes back the change, then the roll.
    fireEvent.click(screen.getByRole("button", { name: /^Undo: .*\(changed\)/ }));
    expect(momentum()).toMatch(/^9/);
    fireEvent.click(screen.getByRole("button", { name: /^Undo: / }));
    expect(actionsLeft()).toBe("3 actions left");
  });

});

describe("the bonuses under Change this roll", () => {
  it.each(CLASSES)("%s: no two switches on one roll read the same", (who) => {
    for (const c of heroes(who)) {
      const sheet = derive(getContent(), c);
      for (const a of sheet.actions) {
        if (a.kind === "passive" || !a.roll) continue;
        const group = attackGroup(a);
        const views = optionsFor(sheet, a.roll.kind === "heal" ? "heal" : "attack", { group, action: a.id, tags: attackTags(a, group) }, {});
        const names = views.map((v) => switchName(v, views));
        expect(new Set(names).size, `${who} ${a.name}: ${names.join(" | ")}`).toBe(views.length);
      }
    }
  });
});

describe("the roll window's layout and thrown weapons (user request 2026-12-17)", () => {
  const thrower = (): Character => {
    for (const cls of CLASSES) {
      const c = hero(cls, 3);
      if (derive(getContent(), c).actions.some((a) => a.kind === "weapon" && a.roll && a.range?.includes("thrown"))) return c;
    }
    throw new Error("no hero carries a thrown weapon");
  };

  it("a weapon you can throw has Roll: Melee and Roll: Thrown; the window has no Thrown checkbox", async () => {
    const sent = await open(thrower());
    const melee = screen.getAllByRole("button", { name: /^Roll: Melee \(.+\)$/ })[0];
    const thrown = screen.getAllByRole("button", { name: /^Roll: Thrown \(.+\)$/ })[0];
    if (!melee || !thrown) throw new Error("no buttons");
    expect(melee.textContent).toBe("Roll: Melee");
    expect(thrown.textContent).toBe("Roll: Thrown");
    fireEvent.click(thrown);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.getAttribute("aria-label")).toMatch(/\(thrown\)$/);
    expect(within(dialog).queryByText(/counts as Ranged/)).toBeNull();
    // Thrown, it is a ranged attack: no melee-only bonus is offered in the window.
    expect(within(dialog).queryByText(/in melee/)).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(sent.length).toBe(1));
    expect(sent[0]?.label).toMatch(/\(thrown\)$/);
  });

  it("thrown, a weapon gets the bonuses for ranged attacks and not the melee ones", () => {
    const c = hero("class.hunter", 10);
    const sheet = derive(getContent(), c);
    const a = sheet.actions.find((x) => x.kind === "weapon" && x.range?.includes("thrown"));
    if (!a) throw new Error("the Hunter carries no thrown weapon");
    const labels = (g: string) => optionsFor(sheet, "attack", { group: g, action: a.id, tags: attackTags(a, g) }, c.play.uses, false).map((v) => v.option.label);
    expect(labels("ranged")).toContain("Keen Eye, Steady Hand");
    expect(labels("melee")).not.toContain("Keen Eye, Steady Hand");
  });

  it("bonuses sit under Class Abilities, the steppers and Extra under Roll Modifiers, and Show to beside Roll", async () => {
    await open(hero("class.hunter", 3));
    fireEvent.click(firstAttack());
    const dialog = await screen.findByRole("dialog");
    const abilities = within(dialog).getByRole("region", { name: "Class Abilities" });
    expect(within(abilities).getByText(/^Hunter’s Mark: advantage/)).toBeTruthy();
    const mods = within(dialog).getByRole("region", { name: "Roll Modifiers" });
    expect(within(mods).getByRole("button", { name: "More advantage" })).toBeTruthy();
    expect(within(mods).getByRole("button", { name: "Raise the Primary Die by 1 more" })).toBeTruthy();
    expect(within(mods).getByLabelText("Extra dice or bonus")).toBeTruthy();
    const foot = within(dialog).getByRole("button", { name: "Roll" }).parentElement;
    expect(foot && within(foot).getByRole("combobox", { name: "Show to" })).toBeTruthy();
    expect(foot && within(foot).getByRole("button", { name: "Cancel" })).toBeTruthy();
  });
});
