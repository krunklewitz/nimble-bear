// Rough edges from the local test fights (v0.8.12): reprinted monsters shown once, Legendary turns
// after each hero, Bloodied damage dice on the roll buttons, reinforcements from the Monsters tab,
// the roll list kept through a reload, an "all monsters down" prompt, and the book's minion "*".
// Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RollLog } from "../src/app/rolls";
import { createMockPlatform } from "../src/platform/mock";
import { loadRollHistory, saveRollHistory } from "../src/platform/rollHistory";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { RollMessage } from "../src/platform/types";
import { bloodiedDice, findDice, withBloodied, withoutMinionMark } from "../src/rules/monsterRolls";
import { newCampaign, type Campaign, type Combatant, type Monster } from "../src/rules/persistence/campaign";
import { addMonsters, heroCombatant, legendaryTurn, nextRound } from "../src/rules/tracker";
import { App } from "../src/ui/App";
import { withoutReprints } from "../src/ui/gm/MonstersTab";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const brute: Monster = { id: "m-brute", name: "Test Brute", level: "2", minion: false, hp: 30, armor: "none", abilities: [{ name: "Smash", text: "2d6+2." }] };
const boss: Monster = {
  id: "m-boss",
  name: "Test Tyrant",
  level: "5",
  minion: false,
  armor: "none",
  legendary: "Legendary",
  hpPerHero: 20,
  abilities: [
    { name: "• Crush", text: "Move 6. 2d6, Grappled. Or:" },
    { name: "• Toss", text: "Both take 2d6." },
    { name: "BLOODIED", text: "Enraged. The Tyrant's damage increases to d8s." },
  ],
};

function campaignWith(list: Combatant[], monsters: Monster[] = [brute, boss]): Campaign {
  const c = newCampaign("camp", "2026-12-03T00:00:00Z");
  c.monsters = monsters;
  c.tracker = { active: true, round: 1, combatants: list };
  return c;
}
let n = 0;
const newId = () => `id${++n}`;

describe("reinforcements (rules)", () => {
  it("adds a book monster numbered after the ones already in, renaming a lone one", () => {
    const c = campaignWith([heroCombatant("Ari", "h1"), { ...heroCombatant("Bo", "h2") }]);
    addMonsters(c, "m-brute", 1, newId);
    expect(c.tracker.combatants.map((x) => x.name)).toEqual(["Ari", "Bo", "Test Brute"]);
    addMonsters(c, "m-brute", 2, newId);
    expect(c.tracker.combatants.map((x) => x.name).slice(2)).toEqual(["Test Brute 1", "Test Brute 2", "Test Brute 3"]);
    expect(c.tracker.combatants[4]).toMatchObject({ kind: "monster", monsterId: "m-brute", hp: 30, hpMax: 30 });
  });
  it("gives a Legendary monster HP for the heroes in the fight", () => {
    const c = campaignWith([heroCombatant("Ari", "h1"), heroCombatant("Bo", "h2"), heroCombatant("Cy", "h3")]);
    addMonsters(c, "m-boss", 1, newId);
    expect(c.tracker.combatants[3]).toMatchObject({ hp: 60, hpMax: 60, legendary: true });
  });
});

describe("Legendary turns (rules)", () => {
  it("counts a turn after each hero, is done after the last, and starts over", () => {
    const c = campaignWith([heroCombatant("Ari", "h1"), heroCombatant("Bo", "h2")]);
    addMonsters(c, "m-boss", 1, newId);
    const boss = () => c.tracker.combatants[2] as Combatant;
    legendaryTurn(c, boss().id);
    expect(boss()).toMatchObject({ turns: 1, done: false });
    legendaryTurn(c, boss().id);
    expect(boss()).toMatchObject({ turns: 2, done: true });
    nextRound(c);
    expect(boss().done).toBe(false);
    expect(boss().turns).toBeUndefined();
    legendaryTurn(c, boss().id);
    legendaryTurn(c, boss().id);
    legendaryTurn(c, boss().id); // pressed when done: starts over
    expect(boss()).toMatchObject({ done: false });
    expect(boss().turns).toBeUndefined();
  });
});

describe("Bloodied damage dice", () => {
  it("reads 'damage increases to d8s' and a whole new roll", () => {
    expect(bloodiedDice(boss.abilities)).toEqual({ sides: 8 });
    const whole = bloodiedDice([{ name: "BLOODIED", text: "At 45 HP, its damage increases to 2d8+2." }]);
    expect(whole && "text" in whole ? whole.text : "").toBe("2d8+2");
    expect(bloodiedDice([{ name: "BLOODIED", text: "Gain: Big Swing. 2d10 damage." }])).toBeUndefined();
    expect(bloodiedDice(brute.abilities)).toBeUndefined();
  });
  it("changes the dice of its other abilities", () => {
    const d = findDice("Move 6. 2d6+2, Grappled.")[0];
    if (!d) throw new Error("no dice");
    expect(withBloodied(d, { sides: 8 }).text).toBe("2d8+2");
    expect(withBloodied(d, { sides: 8 }).spec.groups[0]?.sides).toBe(8);
    const tens = findDice("Roll d66 on the table.")[0];
    if (!tens) throw new Error("no dice");
    expect(withBloodied(tens, { sides: 8 }).text).toBe(tens.text);
  });
});

describe("the book's minion marker", () => {
  it("drops a trailing * from a minion's text only", () => {
    expect(withoutMinionMark("1d6.*", true)).toBe("1d6.");
    expect(withoutMinionMark("1d6 (or Spit, Range 8).*", true)).toBe("1d6 (or Spit, Range 8).");
    expect(withoutMinionMark("1d6.*", false)).toBe("1d6.*");
    expect(withoutMinionMark("*Hissing* 1d6.", true)).toBe("*Hissing* 1d6.");
  });
});

describe("reprinted monsters", () => {
  const scene: Monster = { ...brute, id: "a", source: "TB p.7", group: "A Scene" };
  const bestiary: Monster = { ...brute, id: "b", source: "TB p.30", group: "Brutes" };
  const cousin: Monster = { ...brute, id: "c", name: "Brute Boss", source: "TB p.30", group: "Brutes" };
  const other: Monster = { ...brute, id: "d", hp: 40, source: "TB p.50", group: "Brutes" }; // a different stat block
  it("shows a stat block once, from its bestiary family, with the other pages", () => {
    const all = [scene, bestiary, cousin, other];
    const out = withoutReprints(all, all);
    expect(out.map((x) => x.monster.id)).toEqual(["b", "c", "d"]);
    expect(out[0]?.alsoOn).toEqual(["p.7"]);
  });
  it("keeps the same name from different books apart", () => {
    const fromOther: Monster = { ...bestiary, id: "e", source: "OB p.3" };
    expect(withoutReprints([bestiary, fromOther], [bestiary, fromOther])).toHaveLength(2);
  });
});

describe("roll list kept through a reload", () => {
  beforeEach(() => sessionStorage.clear());
  const roll = (id: string): RollMessage => ({ v: 1, id, character: "Ari", player: "P", label: "Attack", summary: "1d6 → 4", total: 4, detail: [], crit: false, miss: false, privacy: "public", at: "2026-12-03T00:00:00Z" });
  it("saves and loads, skipping anything malformed", () => {
    saveRollHistory([roll("r1"), roll("r2")]);
    expect(loadRollHistory().map((m) => m.id)).toEqual(["r1", "r2"]);
    sessionStorage.setItem("nimble-bear-lab:rolls", JSON.stringify([roll("r3"), { v: 1, id: 5 }, "junk"]));
    expect(loadRollHistory().map((m) => m.id)).toEqual(["r3"]);
    sessionStorage.setItem("nimble-bear-lab:rolls", "{not json");
    expect(loadRollHistory()).toEqual([]);
  });
  it("a new roll log starts with them", () => {
    const log = new RollLog(100, [roll("r1")]);
    log.add(roll("r2"));
    expect(log.list().map((m) => m.id)).toEqual(["r2", "r1"]);
  });
});

describe("tracker screen", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  async function open(c: Campaign) {
    const store = createMemoryStore();
    await store.putSetting("campaign", JSON.stringify(c));
    render(
      <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
        <LibraryProvider version="0.8.12" store={store}>
          <App version="0.8.12" />
        </LibraryProvider>
      </PlatformProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
    fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
  }

  it("a Legendary monster counts its turns; Bloodied dice show on its buttons", async () => {
    const c = campaignWith([heroCombatant("Ari", "h1"), heroCombatant("Bo", "h2")]);
    addMonsters(c, "m-boss", 1, newId);
    const b = c.tracker.combatants[2] as Combatant;
    b.hp = 15; // of 40: Bloodied
    await open(c);
    const turn = await screen.findByRole("button", { name: /Test Tyrant: turns taken this round, 0 of 2/ });
    expect(turn.textContent).toBe("Turn 0/2");
    fireEvent.click(turn);
    await screen.findByRole("button", { name: /turns taken this round, 1 of 2/ });
    expect(screen.queryByRole("button", { name: /Test Tyrant has acted/ })).toBeNull();
    expect(screen.getAllByRole("button", { name: /Roll 2d8 for/ })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Roll 2d6 for/ })).toBeNull();
  });

  it("not Bloodied: the printed dice", async () => {
    const c = campaignWith([heroCombatant("Ari", "h1")]);
    addMonsters(c, "m-boss", 1, newId);
    await open(c);
    expect(await screen.findAllByRole("button", { name: /Roll 2d6 for/ })).toHaveLength(2);
  });

  it("adds a book monster to a running fight", async () => {
    await open(campaignWith([heroCombatant("Ari", "h1")]));
    fireEvent.click(await screen.findByText("Add someone to the fight"));
    fireEvent.change(screen.getByRole("textbox", { name: "Find a monster to add to the fight" }), { target: { value: "brute" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Test Brute" }));
    await screen.findByText("1 monster standing");
    expect(screen.getByRole("textbox", { name: "Damage to Test Brute" })).toBeTruthy();
  });

  it("offers to end the fight when every monster is down", async () => {
    await open(campaignWith([heroCombatant("Ari", "h1"), { id: "x", kind: "monster", name: "Test Brute", monsterId: "m-brute", armor: "none", minion: false, done: false, defeated: true, conditions: [], hp: 0, hpMax: 30 }]));
    expect(await screen.findByText(/All the monsters are down/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "End the fight" }));
    fireEvent.click(await screen.findByRole("button", { name: "End fight" }));
    await waitFor(() => expect(screen.getByText("No fight running.")).toBeTruthy());
  });
});
