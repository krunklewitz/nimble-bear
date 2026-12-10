// Stat blocks in the tracker and on the Monsters tab (Lab, user request 2026-12-10): no doubled bullets or repeated
// Last Stand text, and the Bloodied and Last Stand abilities light up while in effect. Made-up monsters only.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { abilityLines } from "../src/rules/monsterRolls";
import type { Monster } from "../src/rules/persistence/campaign";
import { MonsterDetails } from "../src/ui/gm/MonstersTab";

const boss: Monster = {
  id: "m-boss",
  name: "Test Warlord",
  level: "3",
  minion: false,
  armor: "none",
  legendary: "Legendary",
  hpPerHero: 30,
  lastStandHp: 20,
  abilities: [
    { name: "ACTIONS", text: "After each hero's turn, choose one:" },
    { name: "• Bash", text: "Move 6. 2d6+2 damage. OR:" },
    { name: "• Throw", text: "Move 6. 2d6+2 damage." },
    { name: "BLOODIED", text: "At 45 HP, its damage increases to 2d8+2." },
    { name: "LAST STAND", text: "At 0 HP it is dying! 20 more damage kills it." },
  ],
};

describe("stat block lines", () => {
  afterEach(cleanup);

  it("book bullets become options, the Actions lead loses its name, and Last Stand isn't said twice", () => {
    const lines = abilityLines(boss);
    expect(lines.map((l) => [l.kind, l.name, l.phase ?? ""])).toEqual([
      ["lead", "", ""],
      ["option", "Bash", ""],
      ["option", "Throw", ""],
      ["ability", "BLOODIED", "bloodied"],
      ["ability", "LAST STAND", "last-stand"],
    ]);
  });

  it("adds the Last Stand note from the numbers only when no ability describes it", () => {
    const lines = abilityLines({ abilities: [{ name: "Swipe", text: "1d6." }], lastStandHp: 12 });
    expect(lines.at(-1)).toEqual({ name: "Last Stand", text: "At 0 HP it is dying, and dies after 12 more damage.", kind: "ability", phase: "last-stand" });
  });

  it("lights up Bloodied when Bloodied, and both in the Last Stand; nothing at full HP", () => {
    const active = () => [...document.querySelectorAll(".stat-block p.active strong")].map((e) => e.textContent?.trim());
    const { rerender } = render(<MonsterDetails m={boss} />);
    expect(active()).toEqual([]);
    expect(document.body.textContent).not.toMatch(/•\s*Bash/);
    expect(document.body.textContent).not.toMatch(/ACTIONS/);
    rerender(<MonsterDetails m={boss} phase="bloodied" />);
    expect(active()).toEqual(["BLOODIED."]);
    rerender(<MonsterDetails m={boss} phase="last-stand" />);
    expect(active()).toEqual(["BLOODIED.", "LAST STAND."]);
  });

  it("changed dice show the new dice with no (Bloodied) tag: the highlight says it", () => {
    render(<MonsterDetails m={boss} phase="bloodied" />);
    const bash = screen.getByRole("button", { name: /Roll 2d8\+2 for Bash/ });
    expect(bash.textContent).not.toMatch(/Bloodied/);
    expect(document.body.textContent).not.toMatch(/\(Bloodied\)/);
  });
});
