// Party summaries: the short version of a hero a player shares with the GM, and matching them
// to the heroes in the GM's tracker. No React.
import type { Content } from "../data/content";
import type { Sheet } from "../rules/derive";
import type { Character } from "../rules/persistence/character";
import type { Combatant } from "../rules/persistence/campaign";
import type { HeroSummary, PartyMember } from "../platform/types";
import { conditionLabel, isOffTurn } from "../rules/play";

export function heroSummary(content: Pick<Content, "conditions">, character: Character, sheet: Sheet, now: string): HeroSummary {
  return {
    v: 1,
    characterId: character.id,
    name: character.name,
    level: sheet.level,
    className: sheet.cls?.name ?? "",
    ancestry: sheet.ancestry?.name ?? "",
    hp: sheet.hp.current,
    hpMax: sheet.hp.max,
    tempHp: sheet.hp.temp,
    wounds: sheet.wounds.current,
    woundsMax: sheet.wounds.max,
    dying: sheet.dying,
    dead: sheet.dead,
    conditions: character.play.conditions.map((c) => conditionLabel(content.conditions.get(c.id)?.name ?? c.id, c.note)).slice(0, 30),
    ...(character.play.combat.active ? { combat: { round: character.play.combat.round, actions: character.play.combat.actions, offTurn: isOffTurn(character) } } : {}),
    updatedAt: now,
  };
}

/** Everything but the time it was made, to skip sending a summary that hasn't changed. */
export const summaryKey = (s: HeroSummary): string => JSON.stringify({ ...s, updatedAt: "" });

/** The heroes the party has shared, one per character (a player with two windows open counts once). */
export function partyHeroes(members: PartyMember[]): (HeroSummary & { playerName: string })[] {
  const byId = new Map<string, HeroSummary & { playerName: string }>();
  for (const m of members) {
    if (!m.hero) continue;
    const old = byId.get(m.hero.characterId);
    if (!old || old.updatedAt < m.hero.updatedAt) byId.set(m.hero.characterId, { ...m.hero, playerName: m.playerName });
  }
  return [...byId.values()];
}

/**
 * Heroes players have shared, for suggestions ("Use these heroes", "Add them"): the GM's own
 * shared hero (a GM trying out a character) is left out.
 */
export function playerHeroes(members: PartyMember[]): (HeroSummary & { playerName: string })[] {
  return partyHeroes(members.filter((m) => m.role !== "GM"));
}

/** The shared hero for a tracker hero: by character id, else by name. */
export function heroFor(c: Combatant, heroes: HeroSummary[]): HeroSummary | undefined {
  if (c.kind !== "hero") return undefined;
  const norm = (s: string) => s.trim().toLowerCase();
  return (c.characterId ? heroes.find((h) => h.characterId === c.characterId) : undefined) ?? heroes.find((h) => norm(h.name) === norm(c.name));
}

/** "◆◆◇ 2 actions" while the hero is in combat on their sheet, else "". */
export function heroActions(h: HeroSummary): string {
  if (!h.combat) return "";
  const n = h.combat.actions;
  return `${"◆".repeat(Math.min(n, 6))}${"◇".repeat(Math.max(0, 3 - n))} ${n} action${n === 1 ? "" : "s"}${h.combat.offTurn ? "" : " (their turn)"}`;
}

/** "12/20 HP (+3 temp) · Wounds 1/6 · Dying · Prone" */
export function heroStatus(h: HeroSummary): string {
  return [
    h.dead ? "Dead" : `${h.hp}/${h.hpMax} HP${h.tempHp ? ` (+${h.tempHp} temp)` : ""}`,
    `Wounds ${h.wounds}/${h.woundsMax}`,
    h.dying && !h.dead ? "Dying" : "",
    ...h.conditions,
  ]
    .filter(Boolean)
    .join(" · ");
}
