// The monster list keeps each book group together (user report 2026-11-30: a monster added to a
// group by hand, like the Shadow Dragon's Umbral Minion, was at the end of the list). Made-up monsters.
import { describe, expect, it } from "vitest";
import type { Monster } from "../src/rules/persistence/campaign";
import { groupTogether, searchMonsters } from "../src/ui/gm/MonstersTab";

const m = (id: string, group?: string, source = "M&M p.1"): Monster => ({ id, name: id, level: "1", minion: false, armor: "none", abilities: [], source, ...(group ? { group } : {}) });

describe("monster list order", () => {
  it("puts a late member of a group with the rest of its group", () => {
    const list = [m("dragon", "Shadow Dragon"), m("sand", "Shadow Dragon"), m("goblin", "Goblins"), m("own"), m("minion", "Shadow Dragon")];
    expect(groupTogether(list).map((x) => x.id)).toEqual(["dragon", "sand", "minion", "goblin", "own"]);
  });
  it("keeps groups from different books apart, and searching keeps the order", () => {
    const list = [m("a", "Kobolds", "GMG p.29"), m("b", "Kobolds", "M&M p.11"), m("c", "Kobolds", "GMG p.30")];
    expect(groupTogether(list).map((x) => x.id)).toEqual(["a", "c", "b"]);
    expect(searchMonsters([m("x", "Shadow Dragon"), m("y", "Other"), m("umbral minion", "Shadow Dragon")], "").map((x) => x.id)).toEqual(["x", "umbral minion", "y"]);
  });
});
