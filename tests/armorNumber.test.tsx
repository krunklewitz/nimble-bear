// Lab tracker v2, Phase A (DESIGN.md §12): armor is a number the GM can change in the encounter builder and the
// tracker. Monsters keep their printed armor; each attack loses the armor number ("12+7"), and crits or abilities
// that say "ignoring armor" skip it ("18!", Ignore armor). Core 3.2 PDF 8, printed 15. Made-up monsters only.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { CampaignSchema, newCampaign, type Campaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { addMonsters, armorOf, damageCombatant, entryArmor, hitsAfterArmor, parseHits, setArmor, setEntryArmor, startEncounter } from "../src/rules/tracker";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const knight: Monster = { id: "t.knight", name: "Test Knight", level: "3", minion: false, hp: 40, armor: "medium", abilities: [], source: "made up" };
const brute: Monster = { id: "t.brute", name: "Test Brute", level: "2", minion: false, hp: 30, armor: "none", abilities: [], source: "made up" };

function campaign(): Campaign {
  const c = newCampaign("camp", "2026-12-05T00:00:00Z");
  c.monsters = [knight, brute];
  c.encounters = [{ id: "e1", name: "Gate", heroLevels: [3, 3], monsters: [{ monsterId: knight.id, count: 1 }, { monsterId: brute.id, count: 1 }] }];
  return c;
}

describe("armor as a number (rules)", () => {
  it("reads one number per attack, with ! for one that ignores armor", () => {
    expect(parseHits("12")).toEqual([{ amount: 12, ignoreArmor: false }]);
    expect(parseHits(" 18! + 7 ")).toEqual([
      { amount: 18, ignoreArmor: true },
      { amount: 7, ignoreArmor: false },
    ]);
    for (const bad of ["", "-5", "12+", "a", "1.5", "12++3", "!12"]) expect(parseHits(bad)).toBeNull();
  });

  it("takes armor off each attack; ignoring armor skips it", () => {
    expect(hitsAfterArmor(parseHits("12+7") ?? [], 10, false)).toEqual([2, 0]);
    expect(hitsAfterArmor(parseHits("18!+20") ?? [], 14, false)).toEqual([18, 6]);
    expect(hitsAfterArmor(parseHits("18+20") ?? [], 14, true)).toEqual([18, 20]);
  });

  it("monsters keep the printed armor; the fight's number starts from it or from the encounter's", () => {
    const c = campaign();
    const enc = c.encounters[0];
    if (!enc) throw new Error("no encounter");
    expect(entryArmor(enc.monsters[0] ?? { monsterId: "", count: 1 }, knight)).toBe(10);
    setEntryArmor(enc, knight.id, 14, knight);
    setEntryArmor(enc, brute.id, 0, brute); // the printed value: nothing stored
    expect(enc.monsters).toEqual([{ monsterId: knight.id, count: 1, damageReduction: 14 }, { monsterId: brute.id, count: 1 }]);
    let n = 0;
    startEncounter(c, "e1", [], () => `c${++n}`);
    const [k, b] = c.tracker.combatants;
    expect(k).toMatchObject({ armor: "medium", damageReduction: 14 });
    expect(b?.damageReduction).toBeUndefined();
    expect(c.monsters[0]?.armor).toBe("medium");
    // Reinforcements use the encounter's number too.
    addMonsters(c, knight.id, 1, () => `c${++n}`);
    expect(c.tracker.combatants.at(-1)?.damageReduction).toBe(14);
  });

  it("changing the number in the fight, then damage per attack", () => {
    const c = campaign();
    let n = 0;
    startEncounter(c, "e1", [], () => `c${++n}`);
    const id = c.tracker.combatants[0]?.id ?? "";
    setArmor(c, id, 5);
    expect(armorOf(c.tracker.combatants[0] as Combatant)).toBe(5);
    expect(damageCombatant(c, id, parseHits("12+7!") ?? [], false)).toBe(7 + 7);
    expect(c.tracker.combatants[0]?.hp).toBe(40 - 14);
    setArmor(c, id, 500);
    expect(c.tracker.combatants[0]?.damageReduction).toBe(99);
  });

  it("campaign files from before still read the same (no armor numbers in them)", () => {
    const file = JSON.parse(readFileSync("tests/fixtures/saves/campaign/v1/sample-campaign.nimble-campaign.json", "utf8")) as { campaign: unknown };
    const parsed = CampaignSchema.parse(file.campaign);
    for (const c of parsed.tracker.combatants) expect(armorOf(c)).toBe({ none: 0, medium: 10, heavy: 20 }[c.armor]);
  });
});

describe("armor as a number (screens)", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  async function open(c: Campaign, tab: string) {
    const store = createMemoryStore();
    await store.putSetting("campaign", JSON.stringify(c));
    render(
      <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
        <LibraryProvider version="0.9.0" store={store}>
          <App version="0.9.0" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
    fireEvent.click(await screen.findByRole("tab", { name: tab }));
  }

  it("tracker: per-attack damage with a preview, Ignore armor, and the armor number changes", async () => {
    const c = campaign();
    c.tracker = { active: true, round: 1, combatants: [{ id: "k1", kind: "monster", name: "Test Knight", monsterId: knight.id, armor: "medium", minion: false, done: false, defeated: false, conditions: [], hp: 40, hpMax: 40 }] };
    await open(c, "Tracker");
    const box = screen.getByRole("textbox", { name: "Damage to Test Knight" });
    fireEvent.change(box, { target: { value: "18!+20" } });
    expect(screen.getByText(/18 \(ignores armor\)→18, 20→10 \(armor −10 each\): takes 28/)).toBeTruthy();
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(screen.getByLabelText(/^Test Knight: HP/).getAttribute("aria-label")).toBe("Test Knight: HP 12 of 40"));

    const armor = screen.getByRole("textbox", { name: "Test Knight armor" });
    fireEvent.change(armor, { target: { value: "3" } });
    fireEvent.keyDown(armor, { key: "Enter" });
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Test Knight armor" }) as HTMLInputElement).value).toBe("3"));
    expect(screen.queryByText(/Armor changed/)).toBeNull();
    fireEvent.change(box, { target: { value: "5" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(screen.getByLabelText(/^Test Knight: HP/).getAttribute("aria-label")).toBe("Test Knight: HP 10 of 40"));
  });

  it("encounter builder: each monster has an armor number from its printed armor, and it can be changed", async () => {
    await open(campaign(), "Encounters");
    fireEvent.click(await screen.findByText("Gate"));
    const input = (await screen.findByRole("textbox", { name: "Test Knight armor" })) as HTMLInputElement;
    expect(input.value).toBe("10");
    expect((screen.getByRole("textbox", { name: "Test Brute armor" }) as HTMLInputElement).value).toBe("0");
    // It can be emptied while typing, and saves on Enter (audit 2026-12-11), not on every keystroke.
    fireEvent.change(input, { target: { value: "" } });
    expect(input.value).toBe("");
    fireEvent.change(input, { target: { value: "14" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Test Knight armor" }) as HTMLInputElement).value).toBe("14"));
  });
});
