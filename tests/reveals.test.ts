// Monster reveals: players get only what the GM ticked (made-up monsters, no book data).
import { describe, expect, it } from "vitest";
import { buildReveals, fitReveals } from "../src/app/reveals";
import { newCampaign } from "../src/rules/persistence/campaign";
import { damageCombatant, setReveal, startEncounter } from "../src/rules/tracker";

function fight() {
  const c = newCampaign("camp", "2026-11-29T00:00:00Z");
  c.monsters.push({ id: "m.beast", name: "Test Beast", level: "2", minion: false, hp: 20, armor: "none", abilities: [{ name: "Bite", text: "2d6." }, { name: "Secret Trick", text: "Hidden." }] });
  c.encounters.push({ id: "e1", name: "E", heroLevels: [2], monsters: [{ monsterId: "m.beast", count: 2 }] });
  let n = 0;
  startEncounter(c, "e1", ["Hero"], () => `id${++n}`);
  return c;
}
const ids = (c: ReturnType<typeof fight>) => c.tracker.combatants.filter((x) => x.kind === "monster").map((x) => x.id);

describe("monster reveals", () => {
  it("shows nothing until the GM ticks something", () => {
    expect(buildReveals(fight(), "now")).toBeNull();
  });

  it("shows only the ticked parts, never HP numbers or other abilities", () => {
    const c = fight();
    const [a, b] = ids(c);
    setReveal(c, a ?? "", { name: true, status: true, conditions: false, abilities: ["Bite"] });
    setReveal(c, b ?? "", { name: false, status: false, conditions: true, abilities: [] });
    damageCombatant(c, a ?? "", 5, false);
    const board = buildReveals(c, "now");
    expect(board?.creatures).toEqual([
      { id: a, name: "Test Beast 1", status: "Hurt", abilities: [{ name: "Bite", text: "2d6." }] },
      { id: b, name: "Unknown creature 1", conditions: [] },
    ]);
    expect(JSON.stringify(board)).not.toMatch(/Secret|"hp"|15/);
  });

  it("ticking nothing removes it; ending the fight clears the board", () => {
    const c = fight();
    const [a] = ids(c);
    setReveal(c, a ?? "", { name: true, status: false, conditions: false, abilities: [] });
    setReveal(c, a ?? "", { name: false, status: false, conditions: false, abilities: [] });
    expect(c.tracker.combatants.find((x) => x.id === a)?.reveal).toBeUndefined();
    setReveal(c, a ?? "", { name: true, status: false, conditions: false, abilities: [] });
    c.tracker.active = false;
    expect(buildReveals(c, "now")).toBeNull();
  });

  it("shortens long ability text to fit Owlbear's room storage", () => {
    const big = { v: 1 as const, round: 1, updatedAt: "now", creatures: Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, abilities: [{ name: "Long", text: "x".repeat(1500) }] })) };
    const fitted = fitReveals(big, 6000);
    expect(fitted.trimmed).toBe(true);
    expect(new TextEncoder().encode(JSON.stringify(fitted)).length).toBeLessThanOrEqual(6000);
    expect(fitted.creatures[0]?.abilities?.[0]?.name).toBe("Long");
  });
});
