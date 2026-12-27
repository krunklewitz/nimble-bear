// The Play tab files each option under when you use it (Lab sheet v3, layout A, chosen by the user 2026-12-12):
// on your turn, as a reaction, always on, or out of combat. Decided only from the content data: an action's kind,
// a spell's printed restriction and casting time, and a feature's `combat: false` flag. No React.
import type { SpellDefT } from "../data/schema";
import { combatFeatures, isBookkeeping, isCounterOnly, type CombatFeature } from "./combat";
import type { ActiveFeature, Sheet, SheetAction } from "./derive";
import { combatReferences } from "./play";

export type PlayWhen = "turn" | "reaction" | "always" | "out";
export const PLAY_WHENS: { id: PlayWhen; label: string }[] = [
  { id: "turn", label: "My turn" },
  { id: "reaction", label: "Reactions" },
  { id: "always", label: "Always on" },
  { id: "out", label: "Out of combat" },
];

/**
 * Printed restrictions that make a spell something you cast on someone else's turn, as the spell lists word them
 * (src/data/content/spells): "Reaction: …", "Castable only while Defending…", "Castable when an ally is attacked.",
 * "Castable only when an ally drops to 0 HP."
 */
const REACTION_RESTRICTION = /^(Reaction:|Castable only while Defending|Castable when an ally is attacked|Castable only when an ally drops)/;

/**
 * When a spell is cast: as a reaction (its printed restriction), on your turn (it costs actions, or its casting
 * time is in actions: Dragonform's "5 Actions"), or out of combat (a casting time like "1 Minute" or "1 Day", or none).
 */
export function spellWhen(def: Pick<SpellDefT, "restriction" | "actions" | "castingTime">): PlayWhen {
  if (def.restriction && REACTION_RESTRICTION.test(def.restriction)) return "reaction";
  return def.actions !== undefined || /\bactions?\b/i.test(def.castingTime ?? "") ? "turn" : "out";
}

/** The buttons a combat feature gives: its one ability, or its actions; use counters alone don't count. */
const pressable = (x: CombatFeature): SheetAction[] => (x.single ? [x.single] : x.actions).filter((a) => a.kind !== "passive" && !isCounterOnly(a));

/**
 * Where a combat feature is listed. One with a reaction is under Reactions, one with other actions under My turn
 * (both, if it has both); one with nothing to press is Always on. A reaction that is only a use counter (The
 * Cheat's Pocket Sand: 1/encounter, no roll or cost) is still a reaction (audit 2026-12-13).
 */
export function featureWhens(x: CombatFeature): PlayWhen[] {
  const acts = pressable(x);
  const out: PlayWhen[] = [];
  const all = x.single ? [x.single] : x.actions;
  const reaction = all.some((a) => a.kind === "reaction");
  // A free ability beside a reaction (the companion's Keen Eyes) is for your turn, even if its button only counts uses.
  if (acts.some((a) => a.kind !== "reaction") || (reaction && all.some((a) => a.kind === "free"))) out.push("turn");
  if (reaction) out.push("reaction");
  // Nothing to press, but you choose it and pay for it while attacking (Hunter's shots, Zealot): that's on your turn.
  if (!out.length && x.options.some((o) => o.mode === "toggle" && (o.spend ?? o.extraActions) !== undefined)) return ["turn"];
  return out.length ? out : ["always"];
}

/** A feature that only gives attacks (Hex): the Play tab shows it as those attacks, with its notes on their cards. */
const attackOnly = (x: CombatFeature) => x.attacks.length > 0 && x.actions.length === 0 && x.resources.length === 0;

/**
 * The combat features the Play tab lists as cards of their own, each once. Left out: options listed on an attack's
 * card (Hexbinder Afflictions, on Hex) and features that only give attacks (listed under Attacks).
 */
export function playFeatures(sheet: Sheet): CombatFeature[] {
  const refs = combatReferences(sheet);
  const underAttack = new Set(refs.filter((r) => sheet.actions.some((a) => a.id === r.under)).map((r) => r.pool));
  return combatFeatures(sheet).filter((x) => !attackOnly(x) && !(x.feature.pool && underAttack.has(x.feature.pool)));
}

/** The attack-only feature that gives this attack, if any: its "how the sheet uses it" notes go on the attack's card. */
export function attackFeature(sheet: Sheet, a: SheetAction): CombatFeature | undefined {
  return combatFeatures(sheet).find((x) => attackOnly(x) && x.attacks.some((y) => y.id === a.id));
}

export interface OutOfCombatFeature {
  feature: ActiveFeature;
  /** Its abilities, with their Use buttons and counters (Consult the BONES). */
  actions: SheetAction[];
}

/**
 * Features the content marks `combat: false` (story, exploration, rest and skill-check features), with their
 * abilities. Stat increases, picks and spell access (what the leveler already did) are left out, as on the
 * Abilities tab.
 */
export function outOfCombatFeatures(sheet: Sheet): OutOfCombatFeature[] {
  return sheet.features
    .filter((f) => !f.replacedBy && f.def.combat === false && !((f.source === "class" || f.source === "subclass") && isBookkeeping(f.def)))
    .map((f) => ({ feature: f, actions: sheet.actions.filter((a) => a.sourceId === f.def.id && a.kind !== "passive") }));
}

/** The now-and-then stock an action spends (a pastry of Gran Gran's): its buttons only show while you hold some. */
export function stockSpent(sheet: Sheet, a: SheetAction) {
  const r = a.resourceCost ? sheet.resources.find((x) => x.def.id === a.resourceCost?.id) : undefined;
  return r?.def.onlyWhenHeld ? r : undefined;
}

/** How many options each group holds, for the Play tab's chips. Basic reactions count 4 (Core Rules p.13). */
export function playCounts(sheet: Sheet, attacks: number, basicReactions: number): Record<PlayWhen, number> {
  const n: Record<PlayWhen, number> = { turn: attacks, reaction: basicReactions, always: 0, out: outOfCombatFeatures(sheet).length };
  for (const x of playFeatures(sheet)) for (const w of featureWhens(x)) n[w]++;
  for (const s of sheet.spells.known) n[spellWhen(s.def)]++;
  return n;
}
