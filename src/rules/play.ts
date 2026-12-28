// Play-state rules. Each function edits a draft character (inside library.update) and
// returns what happened, for the UI and the roll log. Sources (Core Rules 3.2):
// HP/Dying/Wounds/temp HP/Hit Dice p.9; Initiative and actions p.12; 1/turn and 1/round p.13;
// actions, Rushed Attacks, reactions p.14–15; Field and Safe Rests p.16–17.
import type { CoreRulesDefT, ResourceDefT } from "../data/schema";
import { initiativeActions, rollPlain, type Rng } from "./dice";
import { keepHighest, varNumber, type ActiveFeature, type Sheet, type SheetAction } from "./derive";
import type { Character } from "./persistence/character";

type Trigger = ResourceDefT["recover"][number]["on"];

/** Flag set between the end of your turn and the start of your next one (Core p.13). */
export const OFF_TURN = "combat:offTurn";
export const isOffTurn = (c: Character): boolean => c.play.combat.active && c.play.flags[OFF_TURN] === true;

type Usable = Pick<SheetAction, "id" | "actions" | "manaCost" | "resourceCost" | "limit" | "kind" | "roll" | "consumes" | "hitDiceCost" | "gainDice" | "needs" | "countsAs" | "gives" | "wounds">;

/** Any ability or spell that can harm an enemy is an attack (Core p.14; Glossary p.56). */
export const isAttack = (a: Pick<SheetAction, "kind" | "roll">): boolean =>
  a.kind === "weapon" || a.kind === "attack" || a.roll?.kind === "damage" || a.roll?.kind === "aoe";

/** `times`: how many Wounds were gained, for rules that count each one. */
function recover(draft: Character, sheet: Sheet, on: Trigger, times = 1) {
  for (const r of sheet.resources) {
    for (const rule of r.def.recover) {
      // Set-aside dice are rolled from their buttons, never added here.
      if (rule.on !== on || r.pool) continue;
      const cur = draft.play.resources[r.def.id]?.current ?? r.max;
      const add = rule.amount === "all" ? r.max : Number(rule.amount) * (rule.each ? times : 1);
      const into = r.def.regainsInto ? sheet.resources.find((x) => x.def.id === r.def.regainsInto) : r.def.regainsIntoMana ? sheet.mana : undefined;
      if (r.def.regainsIntoMana || r.def.regainsInto) {
        // Into the mana pool (or the other resource), up to its max; this counter remembers how much of it that is (RQ-049).
        if (!into) continue;
        const manaNow = draft.play.resources[into.def.id]?.current ?? into.max;
        const gain = Math.max(0, Math.min(Number.isFinite(add) ? add : 0, into.max - manaNow));
        draft.play.resources[into.def.id] = { current: manaNow + gain };
        draft.play.resources[r.def.id] = { current: (draft.play.resources[r.def.id]?.current ?? 0) + gain };
        continue;
      }
      const gained = cur + (Number.isFinite(add) ? add : 0);
      // "all" refills to max; uncapped resources keep extra gains above it.
      draft.play.resources[r.def.id] = { current: r.def.uncapped ? (rule.amount === "all" ? Math.max(cur, r.max) : gained) : Math.min(r.max, gained) };
    }
  }
}

function lose(draft: Character, sheet: Sheet, on: Trigger) {
  for (const r of sheet.resources) {
    if (!r.def.lose?.includes(on)) continue;
    // Unspent mana regained this way leaves the pool with it (Elemental Surge, RQ-049).
    const into = r.def.regainsInto ? sheet.resources.find((x) => x.def.id === r.def.regainsInto) : r.def.regainsIntoMana ? sheet.mana : undefined;
    if (into) {
      const left = draft.play.resources[r.def.id]?.current ?? 0;
      const manaNow = draft.play.resources[into.def.id]?.current ?? into.max;
      draft.play.resources[into.def.id] = { current: Math.max(0, manaNow - left) };
    }
    draft.play.resources[r.def.id] = { current: 0 };
  }
}

/** Clears use counters of abilities whose limit resets at these periods. */
function resetUses(draft: Character, sheet: Sheet, periods: string[]) {
  for (const a of sheet.actions) if (a.limit && periods.includes(a.limit.per)) draft.play.uses[a.id] = 0;
  for (const o of sheet.rollOptions) if (o.limit && periods.includes(o.limit.per)) draft.play.uses[o.id] = 0;
  for (const k of sheet.spells.known) if (k.def.limit && periods.includes(k.def.limit.per)) draft.play.uses[k.def.id] = 0;
}

export interface DamageResult {
  tempAbsorbed: number;
  hpLost: number;
  woundsGained: number;
  droppedToZero: boolean;
  died: boolean;
}

/**
 * Applies damage (after the player's own Defense/armor reductions). Temp HP first.
 * Dropping to 0 HP: 1 Wound and Dying. Damage while Dying: 2 Wounds, a crit 3 (p.9).
 */
export function applyDamage(draft: Character, sheet: Sheet, amount: number, opts: { crit?: boolean } = {}): DamageResult {
  const dmg = Math.max(0, Math.floor(amount));
  const result: DamageResult = { tempAbsorbed: 0, hpLost: 0, woundsGained: 0, droppedToZero: false, died: false };
  if (dmg === 0) return result;
  const wasDying = draft.play.hp <= 0;
  const fromTemp = Math.min(draft.play.tempHp, dmg);
  draft.play.tempHp -= fromTemp;
  result.tempAbsorbed = fromTemp;
  const rest = dmg - fromTemp;
  if (wasDying) {
    // Berserker Unstoppable Force: 1 fewer.
    if (rest > 0) result.woundsGained = Math.max(0, (opts.crit ? 3 : 2) - varNumber(sheet, "fewerDyingWounds"));
  } else if (rest > 0) {
    const before = draft.play.hp;
    draft.play.hp = Math.max(0, before - rest);
    result.hpLost = before - draft.play.hp;
    if (draft.play.hp === 0) {
      result.droppedToZero = true;
      result.woundsGained = 1;
    }
  }
  draft.play.wounds = Math.min(sheet.wounds.max, draft.play.wounds + result.woundsGained);
  // Dying: "your actions are limited to 1" (p.9).
  if (draft.play.hp <= 0 && draft.play.combat.active) draft.play.combat.actions = Math.min(draft.play.combat.actions, sheet.actionsWhileDying);
  result.died = draft.play.wounds >= sheet.wounds.max;
  if (rest > 0) lose(draft, sheet, "damageTaken");
  if (result.droppedToZero) {
    lose(draft, sheet, "droppedToZero");
    runHookResets(draft, sheet, "droppedToZero");
  }
  if (result.woundsGained > 0) recover(draft, sheet, "woundGained", result.woundsGained);
  return result;
}

/**
 * Adjusts Wounds by hand (e.g. an ability that causes or heals Wounds). Gaining Wounds
 * still triggers "when you gain a Wound" effects. Clamped to 0..max Wounds.
 */
export function adjustWounds(draft: Character, sheet: Sheet, delta: number): { wounds: number; died: boolean } {
  const before = draft.play.wounds;
  draft.play.wounds = Math.max(0, Math.min(sheet.wounds.max, before + Math.trunc(delta)));
  if (draft.play.wounds > before) recover(draft, sheet, "woundGained", draft.play.wounds - before);
  return { wounds: draft.play.wounds, died: draft.play.wounds >= sheet.wounds.max };
}

export function heal(draft: Character, sheet: Sheet, amount: number): { healed: number; revived: boolean } {
  const before = draft.play.hp;
  draft.play.hp = Math.min(sheet.hp.max, Math.max(0, before) + Math.max(0, Math.floor(amount)));
  if (draft.play.hp >= sheet.hp.max) recover(draft, sheet, "healedToMax");
  return { healed: draft.play.hp - before, revived: before <= 0 && draft.play.hp > 0 };
}

/** Temp HP don't combine: the player picks which amount to keep (p.9). */
export function setTempHp(draft: Character, value: number) {
  draft.play.tempHp = Math.max(0, Math.floor(value));
}

/**
 * Catch Breath / Make Camp (p.16): spend Hit Dice one at a time; each heals its roll
 * (or max value when making camp) + STR. Negative STR lowers each die (min 0).
 */
export function spendHitDice(draft: Character, sheet: Sheet, count: number, mode: "roll" | "max", rng: Rng): { spent: number; rolls: number[]; healed: number } {
  const spend = Math.max(0, Math.min(count, sheet.hitDice.remaining));
  const sides = Number(sheet.hitDice.die.slice(1));
  const rolls: number[] = [];
  let total = 0;
  for (let i = 0; i < spend; i++) {
    const face = mode === "max" ? sides : rollPlain({ groups: [{ count: 1, sides, tens: false }], flat: 0 }, rng).total;
    rolls.push(face);
    total += Math.max(0, face + sheet.stats.STR);
  }
  draft.play.hitDiceSpent += spend;
  const { healed } = heal(draft, sheet, total);
  return { spent: spend, rolls, healed };
}

export function fieldRest(draft: Character, sheet: Sheet) {
  recover(draft, sheet, "fieldRest");
  resetUses(draft, sheet, ["fieldRest", "encounter", "turn", "round", "minute"]);
  clearHookFlags(draft);
}

/**
 * Safe Rest (p.17): full HP, Hit Dice, mana and class resources; heal 1 Wound; temp HP expire.
 * A dead hero (max Wounds, p.9) doesn't come back by resting.
 */
export function safeRest(draft: Character, sheet: Sheet): { woundHealed: boolean; dead: boolean } {
  if (draft.play.wounds >= sheet.wounds.max) return { woundHealed: false, dead: true };
  draft.play.hp = sheet.hp.max;
  draft.play.hitDiceSpent = 0;
  draft.play.tempHp = 0;
  const woundHealed = draft.play.wounds > 0;
  draft.play.wounds = Math.max(0, draft.play.wounds - 1);
  // A Safe Rest ends any fight, so combat-only resources (Momentum, Combat Dice, Surge mana) go first (audit
  // 2026-12-11); then the pools refill.
  lose(draft, sheet, "combatEnd");
  recover(draft, sheet, "safeRest");
  recover(draft, sheet, "fieldRest");
  resetUses(draft, sheet, ["safeRest", "fieldRest", "encounter", "turn", "round", "day", "minute"]);
  clearHookFlags(draft);
  clearAssessed(draft);
  draft.play.combat = { active: false, round: 0, actions: sheet.actionsPerTurn, attacks: {}, reactionsUsed: [] };
  return { woundHealed, dead: false };
}

/** Starts combat from an Initiative roll (p.12). */
export function startCombat(draft: Character, sheet: Sheet, core: CoreRulesDefT, total: number, natural: number): { actions: number } {
  const actions = initiativeActions(total, natural, core.initiativeActions);
  const withExtra = actions + (sheet.actionsPerTurn - 3);
  clearAssessed(draft);
  // Things that don't last into a fight (Gran Gran's pastries).
  lose(draft, sheet, "initiative");
  draft.play.combat = { active: true, round: 1, actions: sheet.dying ? Math.min(sheet.actionsWhileDying, withExtra) : withExtra, attacks: {}, reactionsUsed: [] };
  draft.play.flags[OFF_TURN] = false;
  resetUses(draft, sheet, ["encounter", "turn", "round"]);
  clearHookFlags(draft);
  recover(draft, sheet, "initiative");
  runHookResets(draft, sheet, "initiative");
  return { actions };
}

/** End of your turn: all 3 actions come back (max 1 while Dying); 1/turn and 1/round reset (p.13–14). */
export function endTurn(draft: Character, sheet: Sheet) {
  const debt = draft.play.uses["debt:actions"] ?? 0;
  draft.play.combat.actions = Math.max(0, (sheet.dying ? sheet.actionsWhileDying : sheet.actionsPerTurn) - debt);
  delete draft.play.uses["debt:actions"];
  draft.play.combat.attacks = {};
  draft.play.combat.reactionsUsed = [];
  draft.play.flags[OFF_TURN] = true;
  resetUses(draft, sheet, ["turn", "round"]);
  recover(draft, sheet, "turnEnd");
}

/** Start of your next turn (heroes act whenever they're ready, p.12). */
export function startTurn(draft: Character, sheet: Sheet) {
  draft.play.flags[OFF_TURN] = false;
  draft.play.combat.round += 1;
  draft.play.combat.attacks = {};
  resetUses(draft, sheet, ["turn"]);
  recover(draft, sheet, "turnStart");
}

export const REACTIONS = ["Defend", "Interpose", "Opportunity Attack", "Help"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Reactions cost 1 action, each 1/round (p.15); Defending in armor you aren't proficient with costs 1 more (p.32). */
export function reactionCost(sheet: Sheet, name: Reaction): number {
  // Oathsworn "My Life, for My Friends": Interpose for free. Bulwark "Shield Expert": Defend for free with a shield.
  if (name === "Interpose" && varNumber(sheet, "freeInterpose") > 0) return 0;
  if (name === "Defend" && varNumber(sheet, "freeDefend") > 0) return 0;
  return name === "Defend" && !sheet.defense.armorProficient ? 2 : 1;
}

export function checkReaction(draft: Character, sheet: Sheet, name: Reaction): string[] {
  const c = draft.play.combat;
  const problems: string[] = [];
  if (c.reactionsUsed.includes(name)) problems.push(name + " is 1/round: already used since your last turn ended.");
  const cost = reactionCost(sheet, name);
  if (c.active && cost > c.actions) problems.push("Needs " + cost + " action" + (cost === 1 ? "" : "s") + ", you have " + c.actions + ".");
  return problems;
}

/** play.uses key for the actions a reaction actually took (fewer than its cost when the hero had fewer left). */
const reactionSpentKey = (name: Reaction) => `reaction-spent:${name}`;

export function spendReaction(draft: Character, sheet: Sheet, name: Reaction) {
  const c = draft.play.combat;
  if (c.active) {
    const spent = Math.min(c.actions, reactionCost(sheet, name));
    c.actions -= spent;
    draft.play.uses[reactionSpentKey(name)] = spent;
  }
  if (!c.reactionsUsed.includes(name)) c.reactionsUsed.push(name);
}

/** Takes back a reaction tapped by mistake: it is unused again and its actions come back (in combat). */
export function unspendReaction(draft: Character, sheet: Sheet, name: Reaction) {
  const c = draft.play.combat;
  if (!c.reactionsUsed.includes(name)) return;
  c.reactionsUsed = c.reactionsUsed.filter((r) => r !== name);
  // Only what it took comes back (audit 2026-12-11: a reaction tapped at 0 actions gave free actions when taken back).
  const spent = draft.play.uses[reactionSpentKey(name)] ?? reactionCost(sheet, name);
  draft.play.uses = Object.fromEntries(Object.entries(draft.play.uses).filter(([k]) => k !== reactionSpentKey(name)));
  if (c.active) c.actions += spent;
}

/**
 * The sheet's quick actions (Lab sheet v2, approved 2026-12-10). Heroic Actions, Core Rules 3.2 PDF 8, printed 14:
 * Move (spaces up to your Speed; Difficult Terrain costs double) and Assess (choose one, then a DC 10 skill check; a
 * skill can't be used to Assess more than once an encounter). Grappling, PDF 6, printed 10: an action and a DC 10 Might
 * or Finesse check on a creature your size or smaller; escaping takes an action and a STR or DEX save.
 */
export const ASSESS_CHOICES = [
  { id: "question", name: "Ask a Question", text: "About a weakness, ability or immediate plans of enemies, the environment or the story. The GM answers honestly." },
  { id: "opening", name: "Create an Opening", text: "The next Primary Die rolled against a target this round is 1 face higher: it can't miss, and crits more easily." },
  { id: "danger", name: "Anticipate Danger", text: "All Primary Dice rolled against you this round are 1 face lower: you can't be crit, and attacks miss you on 1 or 2." },
] as const;
export const QUICK_DC = 10;

const ASSESSED = "assess:";

/** Skills already used to Assess this encounter. */
export function assessedSkills(c: Character): string[] {
  return Object.keys(c.play.uses)
    .filter((k) => k.startsWith(ASSESSED) && (c.play.uses[k] ?? 0) > 0)
    .map((k) => k.slice(ASSESSED.length));
}

function clearAssessed(draft: Character) {
  draft.play.uses = Object.fromEntries(Object.entries(draft.play.uses).filter(([k]) => !k.startsWith(ASSESSED)));
}

/** Spends actions in combat (never below 0); out of combat nothing is counted. */
export function spendActions(draft: Character, n = 1) {
  const c = draft.play.combat;
  if (c.active) c.actions = Math.max(0, c.actions - n);
}

/** Assess with a skill: 1 action, and the skill is used up for this encounter. */
export function takeAssess(draft: Character, skill: string) {
  spendActions(draft, 1);
  draft.play.uses[ASSESSED + skill] = 1;
}

export function endCombat(draft: Character, sheet: Sheet) {
  clearAssessed(draft);
  draft.play.combat = { active: false, round: 0, actions: sheet.actionsPerTurn, attacks: {}, reactionsUsed: [] };
  draft.play.flags[OFF_TURN] = false;
  lose(draft, sheet, "combatEnd");
  recover(draft, sheet, "combatEnd");
  resetUses(draft, sheet, ["encounter", "turn", "round"]);
  clearHookFlags(draft);
}

export interface UseCheck {
  ok: boolean;
  /** Reasons it isn't affordable; the player may still go ahead. */
  problems: string[];
  /** Disadvantage from Rushed Attacks (p.14): one per earlier attack this turn by the same creature. */
  rushed: number;
}

/** Checks whether an action can be paid for: actions (in combat), mana, resource, limited uses. */
export function checkUse(draft: Character, sheet: Sheet, action: Usable, opts: { mana?: number | undefined; creature?: string | undefined } = {}): UseCheck {
  const problems: string[] = [];
  const c = draft.play.combat;
  if (c.active && (action.actions ?? 0) > c.actions) problems.push(`Needs ${action.actions} action${action.actions === 1 ? "" : "s"}, you have ${c.actions}.`);
  const mana = opts.mana ?? action.manaCost ?? 0;
  if (mana > 0) {
    const have = sheet.mana ? (draft.play.resources[sheet.mana.def.id]?.current ?? sheet.mana.max) : 0;
    if (mana > have) problems.push(`Needs ${mana} mana, you have ${have}.`);
  }
  if (action.resourceCost) {
    const res = sheet.resources.find((r) => r.def.id === action.resourceCost?.id);
    const have = res ? (draft.play.resources[res.def.id]?.current ?? (res.def.startsEmpty ? 0 : res.max)) : 0;
    if (action.resourceCost.amount > have) problems.push(`Needs ${action.resourceCost.amount} ${res?.def.name ?? action.resourceCost.id}, you have ${have}.`);
  }
  if (action.needs) {
    const res = sheet.resources.find((r) => r.def.id === action.needs?.resource);
    if (action.needs.amount > (res?.current ?? 0)) problems.push(`Needs ${action.needs.amount} ${res?.def.name ?? action.needs.resource}, you have ${res?.current ?? 0}.`);
  }
  if (action.gainDice?.ifEmpty) {
    const res = sheet.resources.find((r) => r.def.id === action.gainDice?.resource);
    if (res && res.current > 0) problems.push(`Only when you have no ${res.def.name}: rolling replaces the ones you have.`);
  }
  if (action.hitDiceCost && sheet.hitDice.remaining < action.hitDiceCost) problems.push(`Needs ${action.hitDiceCost} Hit Die, you have ${sheet.hitDice.remaining}.`);
  if (action.consumes && !draft.play.inventory.some((i) => i.itemId === action.consumes && i.qty > 0)) problems.push("You don't have one left.");
  const offTurn = isOffTurn(draft);
  // 1/turn abilities can be used again on another creature's turn (p.13).
  // Out of combat there are no turns or rounds to have used it in.
  const limited = action.limit && !(offTurn && action.limit.per === "turn") && !(!c.active && (action.limit.per === "turn" || action.limit.per === "round"));
  if (limited && action.limit && action.limit.used >= action.limit.max) problems.push("Already used " + action.limit.max + "× this " + (action.limit.per === "safeRest" ? "Safe Rest" : action.limit.per) + ".");
  // Rushed Attacks: additional attacks on your own turn (p.14).
  const rushed = isAttack(action) && c.active && !offTurn ? (c.attacks[opts.creature ?? "hero"] ?? 0) : 0;
  return { ok: problems.length === 0, problems, rushed };
}

/** Pays for an action. Spending more than you have floors at 0; the player was warned. */
export function payUse(draft: Character, sheet: Sheet, action: Usable, opts: { mana?: number | undefined; creature?: string | undefined } = {}) {
  const c = draft.play.combat;
  if (c.active) c.actions = Math.max(0, c.actions - (action.actions ?? 0));
  const mana = opts.mana ?? action.manaCost ?? 0;
  if (mana > 0 && sheet.mana) {
    const cur = draft.play.resources[sheet.mana.def.id]?.current ?? sheet.mana.max;
    draft.play.resources[sheet.mana.def.id] = { current: Math.max(0, cur - mana) };
    // Mana regained by Elemental Surge is spent first, so less of it is lost when combat ends (RQ-049).
    let left = Math.min(cur, mana);
    for (const r of sheet.resources) {
      if (left <= 0 || !r.def.regainsIntoMana) continue;
      const have = draft.play.resources[r.def.id]?.current ?? 0;
      const take = Math.min(have, left);
      draft.play.resources[r.def.id] = { current: have - take };
      left -= take;
    }
  }
  if (action.resourceCost) {
    spendResource(draft, sheet, action.resourceCost.id, action.resourceCost.amount);
  }
  if (action.wounds) adjustWounds(draft, sheet, action.wounds);
  if (action.gives) gainResource(draft, sheet, action.gives.resource, action.gives.amount);
  if (action.hitDiceCost) draft.play.hitDiceSpent = Math.min(sheet.hitDice.max, draft.play.hitDiceSpent + action.hitDiceCost);
  if (action.consumes) {
    const i = draft.play.inventory.findIndex((x) => x.itemId === action.consumes && x.qty > 0);
    const item = draft.play.inventory[i];
    if (item) {
      item.qty -= 1;
      if (item.qty <= 0) draft.play.inventory.splice(i, 1);
    }
  }
  const offTurn = isOffTurn(draft);
  if (action.limit && !(offTurn && action.limit.per === "turn")) {
    const counted = action.countsAs ?? action.id;
    draft.play.uses[counted] = (draft.play.uses[counted] ?? 0) + 1;
  }
  if (isAttack(action) && c.active && !offTurn) {
    const who = opts.creature ?? "hero";
    c.attacks[who] = (c.attacks[who] ?? 0) + 1;
  }
}

/** Sets the Hit Dice left by hand (0 to the max), for abilities that spend or return them outside a rest. */
export function setHitDiceRemaining(draft: Character, sheet: Sheet, remaining: number) {
  const left = Math.max(0, Math.min(sheet.hitDice.max, Math.floor(remaining)));
  draft.play.hitDiceSpent = sheet.hitDice.max - left;
}

/** Set-aside dice: replaces the dice in the pool (the highest are kept when there are more than its max). */
export function setPoolFaces(draft: Character, sheet: Sheet, id: string, faces: number[]) {
  const r = sheet.resources.find((x) => x.def.id === id);
  if (!r?.pool) return;
  const kept = keepHighest(faces, r.max);
  draft.play.resources[id] = { current: kept.length, faces: kept };
}

/** Spends a resource, never below 0. From a dice pool the lowest dice go first. */
export function spendResource(draft: Character, sheet: Sheet, id: string, amount: number | "all") {
  const r = sheet.resources.find((x) => x.def.id === id);
  if (!r) return;
  if (r.pool) {
    const faces = draft.play.resources[id]?.faces ?? [];
    setPoolFaces(draft, sheet, id, amount === "all" ? [] : keepHighest(faces, faces.length - amount));
    return;
  }
  const have = draft.play.resources[id]?.current ?? (r.def.startsEmpty ? 0 : r.max);
  draft.play.resources[id] = { current: amount === "all" ? 0 : Math.max(0, have - amount) };
  // Charges regained for this combat only are spent first, so fewer expire when it ends (Quick Wit).
  let left = amount === "all" ? have : Math.min(have, amount);
  for (const t of sheet.resources) {
    if (left <= 0 || t.def.regainsInto !== id) continue;
    const held = draft.play.resources[t.def.id]?.current ?? 0;
    const take = Math.min(held, left);
    draft.play.resources[t.def.id] = { current: held - take };
    left -= take;
  }
}

/** Gains a counted resource (a Thrill of the Hunt charge), up to its max. */
export function gainResource(draft: Character, sheet: Sheet, id: string, amount: number) {
  // The hero's own pools (Gran Gran's pastries: "recovers one mana, Hit Die, or Wound").
  if (id === "mana") {
    if (!sheet.mana) return;
    const mid = sheet.mana.def.id;
    draft.play.resources[mid] = { current: Math.min(sheet.mana.max, (draft.play.resources[mid]?.current ?? sheet.mana.max) + amount) };
    return;
  }
  if (id === "hit-dice") {
    draft.play.hitDiceSpent = Math.max(0, draft.play.hitDiceSpent - amount);
    return;
  }
  if (id === "wounds") {
    adjustWounds(draft, sheet, -amount);
    return;
  }
  const r = sheet.resources.find((x) => x.def.id === id);
  if (!r || r.pool) return;
  setResource(draft, sheet, id, (draft.play.resources[id]?.current ?? (r.def.startsEmpty ? 0 : r.max)) + amount);
}

/** What a roll option costs (its amount below 0 comes back): a resource, or your own Hit Dice. */
export function payResource(draft: Character, sheet: Sheet, id: string, amount: number | "all") {
  if (id === "hit-dice") draft.play.hitDiceSpent = Math.max(0, Math.min(sheet.hitDice.max, draft.play.hitDiceSpent + (amount === "all" ? sheet.hitDice.max : amount)));
  else if (amount === "all" || amount > 0) spendResource(draft, sheet, id, amount);
  else gainResource(draft, sheet, id, -amount);
}

/** Sets a resource's current value (manual control), clamped to 0..max. */
export function setResource(draft: Character, sheet: Sheet, id: string, value: number) {
  const r = sheet.resources.find((x) => x.def.id === id);
  if (!r) return;
  if (r.pool) {
    // Dice can be taken away by number, but only a roll adds one.
    setPoolFaces(draft, sheet, id, keepHighest(draft.play.resources[id]?.faces ?? [], Math.max(0, Math.floor(value))));
    return;
  }
  const before = draft.play.resources[id]?.current ?? (r.def.startsEmpty ? 0 : r.max);
  const now = Math.max(0, r.def.uncapped ? Math.floor(value) : Math.min(r.max, Math.floor(value)));
  draft.play.resources[id] = { current: now };
  // Taken off with the − button: charges held for this combat only go first, as when spent (Quick Wit).
  let left = before - now;
  for (const t of sheet.resources) {
    if (left <= 0 || t.def.regainsInto !== id) continue;
    const held = draft.play.resources[t.def.id]?.current ?? 0;
    const take = Math.min(held, left);
    draft.play.resources[t.def.id] = { current: held - take };
    left -= take;
  }
}

/** True for a condition with a number in it: "Empowered X", "Weakened X" (Core Rules 3.2 PDF 29, printed 56). */
export const conditionTakesX = (name: string): boolean => /\bX\b/.test(name);

/** A condition's name with its number filled in: "Empowered X" + "2" → "Empowered 2". */
export function conditionLabel(name: string, note?: string): string {
  if (note && conditionTakesX(name)) return name.replace(/\bX\b/, note);
  return note ? `${name} (${note})` : name;
}

/**
 * Options a hero uses so often in a fight that the Combat tab lists them (user request 2026-12-10: Hexbinder
 * Afflictions). `rule`: a short paraphrase of the rule printed above the list.
 */
const COMBAT_REFERENCE_POOLS: { pool: string; title: string; under: string; rule: (sheet: Sheet) => string; source: { file: string; version: string; pdfPage: number; printedPage: number; status: "verified" } }[] = [
  {
    pool: "hexbinder.afflictions",
    title: "Afflictions",
    // Shown with the attack that applies them: Hex's text is "On hit: +LVL damage, OR apply an Affliction."
    under: "action.hexbinder.hex",
    // Hexbinder3.0.pdf PDF 4, printed 6: max 1 Afflicted creature at a time, max INT different Afflictions,
    // they last while you keep Concentration (DC 10 STR save when crit).
    rule: (sheet) =>
      `Afflict 1 creature at a time, with up to INT (${sheet.stats.INT >= 0 ? "+" : ""}${sheet.stats.INT}) different Afflictions. They last while you keep Concentration (DC 10 STR save when crit).`,
    source: { file: "Hexbinder3.0.pdf", version: "3.0", pdfPage: 4, printedPage: 6, status: "verified" },
  },
];

export interface CombatReference {
  pool: string;
  title: string;
  /** The action these options are used with (the Play tab lists them on its card). */
  under: string;
  rule: string;
  source: (typeof COMBAT_REFERENCE_POOLS)[number]["source"];
  features: ActiveFeature[];
}

/** The hero's known options from the pools above, for the Combat tab. Empty when they have none. */
export function combatReferences(sheet: Sheet): CombatReference[] {
  return COMBAT_REFERENCE_POOLS.flatMap((r) => {
    const features = sheet.features.filter((f) => f.pool === r.pool && !f.replacedBy).sort((a, b) => a.def.name.localeCompare(b.def.name));
    return features.length ? [{ pool: r.pool, title: r.title, under: r.under, rule: r.rule(sheet), source: r.source, features }] : [];
  });
}

const HOOK_PREFIX = "hook:";

/** Fires hook-based use refreshes (Arena: Superior Striker on Initiative, Pushed to the Brink on first Dying). */
function runHookResets(draft: Character, sheet: Sheet, trigger: string) {
  const drop = new Set<string>();
  for (const h of sheet.hooks) {
    if (h.on !== trigger || !h.resetUse) continue;
    if (h.oncePerEncounter) {
      const key = `${HOOK_PREFIX}${h.sourceId}`;
      if (draft.play.uses[key]) continue;
      draft.play.uses[key] = 1;
    }
    drop.add(h.resetUse);
  }
  if (drop.size > 0) draft.play.uses = Object.fromEntries(Object.entries(draft.play.uses).filter(([k]) => !drop.has(k)));
}

/** Clears per-encounter hook trigger tracking at combat start/end and Safe Rest. */
function clearHookFlags(draft: Character) {
  draft.play.uses = Object.fromEntries(Object.entries(draft.play.uses).filter(([k]) => !k.startsWith(HOOK_PREFIX)));
}
