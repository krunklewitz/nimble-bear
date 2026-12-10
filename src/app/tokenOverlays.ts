// What linked monster tokens show everyone on the Owlbear map (user request, v0.8.4): an HP bar
// and the monster's conditions, each of which the GM can switch off per monster; Lab 2026-12-10: its name too. No React.
import type { Campaign } from "../rules/persistence/campaign";
import type { TokenOverlay } from "../platform/types";

/** Overlays for every monster in the running fight that's linked to a token. */
export function overlaysFor(campaign: Campaign): Record<string, TokenOverlay> {
  const out: Record<string, TokenOverlay> = {};
  if (!campaign.tracker.active) return out;
  for (const c of campaign.tracker.combatants) {
    if (c.kind !== "monster" || !c.tokenId) continue;
    const shows = c.tokenShows ?? { hp: true, conditions: true };
    // Minions have no HP (any damage kills them), and monsters without HP have nothing to fill.
    const hasHp = !c.minion && c.hp !== undefined && c.hpMax !== undefined && c.hpMax > 0;
    const hp = shows.hp && hasHp ? { current: c.defeated ? 0 : Math.max(0, c.hp ?? 0), max: c.hpMax ?? 0 } : undefined;
    const conditions = shows.conditions ? c.conditions.slice(0, 8) : [];
    const name = shows.name !== false ? c.name : undefined;
    if (!hp && !name && conditions.length === 0) continue;
    out[c.tokenId] = { ...(hp ? { hp } : {}), ...(name ? { name } : {}), conditions };
  }
  return out;
}

/** The same overlays always give the same key, to skip sending when nothing changed. */
export const overlaysKey = (o: Record<string, TokenOverlay>): string => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
