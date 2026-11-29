// Monster reveals: the player-safe view of the fight, built only from what the GM ticked.
// Nothing else about a monster (HP numbers, hidden abilities, notes) leaves the GM's device.
// No React.
import type { RevealBoard } from "../platform/types";
import type { Campaign } from "../rules/persistence/campaign";
import { statusWord } from "../rules/tracker";

/** Owlbear room metadata is shared by every extension and must stay under 16 kB in total. */
export const REVEAL_BUDGET_BYTES = 6000;

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

/** An ability's name as shown: without the bullet some stat blocks start it with. */
export const abilityLabel = (name: string): string => name.replace(/^[•\s]+/, "");

export function buildReveals(campaign: Campaign, now: string): RevealBoard | null {
  const t = campaign.tracker;
  if (!t.active) return null;
  let unknown = 0;
  const creatures: RevealBoard["creatures"] = [];
  for (const c of t.combatants) {
    const r = c.reveal;
    if (c.kind !== "monster" || !r) continue;
    const monster = c.monsterId ? campaign.monsters.find((m) => m.id === c.monsterId) : undefined;
    const abilities = (monster?.abilities ?? []).filter((a) => r.abilities.includes(a.name)).map((a) => ({ name: abilityLabel(a.name), text: a.text }));
    creatures.push({
      id: c.id,
      name: r.name ? c.name : `Unknown creature ${++unknown}`,
      ...(r.status ? { status: statusWord(c) } : {}),
      ...(r.conditions ? { conditions: c.conditions } : {}),
      ...(abilities.length ? { abilities } : {}),
    });
  }
  if (!creatures.length) return null;
  return fitReveals({ v: 1, round: t.round, creatures, updatedAt: now });
}

/**
 * Makes the board fit the budget, always. In order: shorten ability text; drop abilities from the
 * last creatures first; shorten condition lists; shorten long names; then leave creatures off the
 * end of the list (counted in `hidden`). Anything cut sets `trimmed`.
 */
export function fitReveals(board: RevealBoard, budget = REVEAL_BUDGET_BYTES): RevealBoard {
  if (bytes(board) <= budget) return board;
  for (const max of [600, 300, 150, 60, 0]) {
    const cut: RevealBoard = {
      ...board,
      trimmed: true,
      creatures: board.creatures.map((c) => (c.abilities ? { ...c, abilities: c.abilities.map((a) => ({ name: a.name, text: a.text.length > max ? `${a.text.slice(0, max).trimEnd()}…` : a.text })) } : c)),
    };
    if (bytes(cut) <= budget) return cut;
  }
  // Still too big (a very long list): drop abilities from the last creatures first.
  const out: RevealBoard = { ...board, trimmed: true, creatures: board.creatures.map((c) => ({ ...c, ...(c.abilities ? { abilities: c.abilities.map((a) => ({ name: a.name, text: "" })) } : {}) })) };
  const fits = () => bytes(out) <= budget;
  for (let i = out.creatures.length - 1; i >= 0 && !fits(); i--) {
    const c = out.creatures[i];
    if (c) delete c.abilities;
  }
  // Conditions: at most 3 each, then none (from the end).
  for (const keep of [3, 0]) {
    for (let i = out.creatures.length - 1; i >= 0 && !fits(); i--) {
      const c = out.creatures[i];
      if (c?.conditions && c.conditions.length > keep) c.conditions = keep ? [...c.conditions.slice(0, keep), "…"] : [];
    }
  }
  for (let i = out.creatures.length - 1; i >= 0 && !fits(); i--) {
    const c = out.creatures[i];
    if (c && c.name.length > 30) c.name = `${c.name.slice(0, 29).trimEnd()}…`;
  }
  // Last resort: leave creatures off the end of the list.
  let hidden = 0;
  while (out.creatures.length > 0 && !fits()) {
    out.creatures.pop();
    hidden += 1;
    out.hidden = hidden;
  }
  return out;
}

/** Everything but the time, to skip sending a board that hasn't changed. */
export const boardKey = (b: RevealBoard | null): string => (b ? JSON.stringify({ ...b, updatedAt: "" }) : "none");
