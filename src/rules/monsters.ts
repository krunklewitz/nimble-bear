// The campaign's monster list: which book a monster is from, and clearing out older copies when
// a new monster file replaces a book's monsters (v0.8.13: the GMG file now leaves out monsters
// Monsters & More also prints, so the GMG copies already loaded are no longer wanted).
import type { Campaign, Monster } from "./persistence/campaign";

/** The book a monster came from, from its source note ("GMG p.28" → "GMG"). */
export function bookOf(m: Monster): string {
  const s = m.source?.trim();
  if (!s) return "Yours";
  return s.replace(/\s*p\.?\s*\d+.*$/i, "").trim() || "Yours";
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Monsters already in the campaign from the one book a monster file holds, that the file doesn't
 * have: older copies the new file left out. Nothing for files mixing books or with the GM's own.
 */
export function olderCopies(current: Monster[], file: Monster[]): Monster[] {
  const books = new Set(file.map(bookOf));
  const [book] = [...books];
  if (books.size !== 1 || book === undefined || book === "Yours") return [];
  const inFile = new Set(file.map((m) => m.id));
  return current.filter((m) => bookOf(m) === book && !inFile.has(m.id));
}

/**
 * Removes monsters from the campaign. Encounters and a running fight that use one switch to a
 * monster of the same name still in the list (the Monsters & More Goblin for the GMG one);
 * encounter entries with no such monster are dropped. Returns how many entries were switched
 * and dropped.
 */
export function removeMonsters(draft: Campaign, ids: Iterable<string>): { switched: number; dropped: number } {
  const gone = new Set(ids);
  const removed = new Map(draft.monsters.filter((m) => gone.has(m.id)).map((m) => [m.id, m]));
  draft.monsters = draft.monsters.filter((m) => !gone.has(m.id));
  const replacement = (id: string) => {
    const old = removed.get(id);
    return old ? draft.monsters.find((m) => sameName(m.name, old.name)) : undefined;
  };
  let switched = 0;
  let dropped = 0;
  for (const e of draft.encounters) {
    // In order, adding counts together when the switch lands on a monster already in the encounter.
    const counts = new Map<string, number>();
    for (const entry of e.monsters) {
      let id = entry.monsterId;
      if (removed.has(id)) {
        const to = replacement(id);
        if (!to) {
          dropped++;
          continue;
        }
        switched++;
        id = to.id;
      }
      counts.set(id, Math.min(99, (counts.get(id) ?? 0) + entry.count));
    }
    e.monsters = [...counts].map(([monsterId, count]) => ({ monsterId, count }));
  }
  for (const c of draft.tracker.combatants) {
    if (!c.monsterId || !removed.has(c.monsterId)) continue;
    const to = replacement(c.monsterId);
    if (to) c.monsterId = to.id;
  }
  return { switched, dropped };
}
