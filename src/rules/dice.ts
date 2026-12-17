// Dice engine. Rules: Core Rules 3.2 p.9 (Advantage & Disadvantage, PDF 5) and p.14
// (Attack, PDF 8), checked against the page image (RULES_QUESTIONS RQ-R1):
// - Advantage: roll 1 extra die of the same type per instance, remove the lowest; disadvantage
//   removes the highest. Ties are removed left to right. 1 advantage cancels 1 disadvantage.
// - The Primary Die is the leftmost remaining die. Primary 1 = miss. Primary at max = crit:
//   roll the Primary Die again and add it, repeating every time it rolls max.
// - Vicious: roll 1 additional die whenever you roll crit damage (RQ-007: one per crit roll).
// - Checks and saves: d20 + modifier; natural 1 always fails, natural 20 always succeeds.
// - AoE, minions and some others can't miss or crit; d44/d66/d88 have no Primary Die.
import type { DiceGroup, DiceSpec } from "./formula";

/** Returns an integer 1..sides. */
export type Rng = (sides: number) => number;

export type DieRole = "base" | "extra" | "explosion" | "vicious" | "bonus";

export interface RolledDie {
  sides: number;
  value: number;
  role: DieRole;
  /** False when removed by advantage/disadvantage. */
  kept: boolean;
  /** Label for bonus dice ("Sneak Attack"). */
  label?: string;
  primary?: boolean;
}

export interface FlatPart {
  label: string;
  value: number;
}

export interface BonusDice {
  label: string;
  spec: DiceSpec;
  /** Only added when the attack crits (e.g. Sneak Attack). */
  onCrit?: boolean;
  /** Only added when this set-the-Primary-Die ability was used (Tenacious Fighter's damage). */
  onlyIfSet?: string;
  /** Rolled with advantage: this many extra dice of the first kind, dropping the lowest (Relentless Assault, Iron Fists). */
  extra?: number;
  /** Every one of its dice shows its max (Doomed, Powerful Healer). */
  max?: boolean;
}

/**
 * "Change the Primary Die roll to whatever you like", chosen before rolling. `on` says when it
 * may be used: "hit" (Vicious Opportunist, Tenacious Fighter: when you HIT) or "miss" (Feinting
 * Attack: when you miss). The Cheat 3.0 PDF 3, 4 and 8 (sources in the class data).
 */
export interface PrimarySet {
  id: string;
  label: string;
  value: number;
  /** "any": hit or miss, the attack is a crit (Hunter's Final Takedown: "Crit your Bloodied Quarry"). */
  on: "hit" | "miss" | "any";
}

export interface AttackInput {
  dice: DiceSpec;
  /** Net advantage: positive = advantage count, negative = disadvantage count. */
  advantage: number;
  canMiss: boolean;
  canCrit: boolean;
  vicious: boolean;
  bonus?: BonusDice[];
  flat?: FlatPart[];
  /** Flat damage added only on a crit (Cunning Strike +2×INT; Hex's +LVL when not picked). */
  critFlat?: FlatPart[];
  /** On a crit, this is added instead of rolling any more dice (Berserker's Death Blow: Fury Dice damage again). */
  critInstead?: FlatPart;
  /** A Primary Die of 1 crits instead of missing (Deathbringer's Touch, Shepherd 3.0). */
  critOnOne?: boolean;
  /** Crits on this much less than the max (Sundered; Heads I Win, Tails You Lose). A crit die still needs its own max to crit again. */
  critEarlier?: number;
  /** ANY kept die showing its max crits, not just the Primary Die (Shatter vs a Hampered target, Core 3.2 PDF 24). */
  anyDieCrits?: boolean;
  /** Every crit die has this many sides, and Vicious adds none (Tempest's Fury: 1d20 instead; its max explodes, RQ-066). */
  critDie?: number;
  /** The first crit die has this many sides (Epic Criticals: "replace one die with a d20"). */
  firstCritDie?: number;
  /**
   * Added to the Primary Die after rolling, kept between 1 and its max; 1 still misses and max
   * still crits (Hexbinder 3.0 PDF 3, printed p.5, "Changing Dice"). E.g. a Futuresight Die
   * (same page), Sunder Armor +2 (The Cheat 3.0 PDF 4), Barrier of Wind −3 (Core 3.2 PDF 25).
   */
  primaryAdjust?: number;
  /** Set-the-Primary-Die abilities switched on; the first that can be used applies. */
  primarySet?: PrimarySet[];
}

export interface AttackResult {
  dice: RolledDie[];
  flat: FlatPart[];
  total: number;
  miss: boolean;
  crit: boolean;
  /** Times the Primary Die exploded. */
  explosions: number;
  /** Value of the Primary Die after any change (undefined when there is none). */
  primary: number | undefined;
  /** The Primary Die as rolled, before changes. */
  primaryRolled?: number | undefined;
  /** Which set-the-Primary-Die ability was used, if any. */
  primarySetBy?: PrimarySet | undefined;
}

/** Index of each die to drop for `n` advantage (drop lowest) or disadvantage (drop highest); ties left to right. */
export function dropIndexes(values: number[], n: number, mode: "lowest" | "highest"): Set<number> {
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => (mode === "lowest" ? a.v - b.v : b.v - a.v) || a.i - b.i);
  return new Set(order.slice(0, n).map((x) => x.i));
}

function expand(groups: DiceGroup[]): { sides: number; tens: boolean }[] {
  const out: { sides: number; tens: boolean }[] = [];
  for (const g of groups) {
    if (g.tens) out.push({ sides: g.sides, tens: true }, { sides: g.sides, tens: true });
    else for (let i = 0; i < g.count; i++) out.push({ sides: g.sides, tens: false });
  }
  return out;
}

/** Rolls the base dice (with advantage extras) without resolving. Changing a die and re-resolving keeps these. */
export function rollAttackDice(input: AttackInput, rng: Rng): RolledDie[] {
  const base = expand(input.dice.groups);
  const first = base[0];
  if (!first) return [];
  const dice: RolledDie[] = base.map((d) => ({ sides: d.sides, value: rng(d.sides), role: "base", kept: true }));
  const extras = Math.abs(input.advantage);
  // Extra dice are "of the same type" as the Primary Die (Core p.9). They go right after the
  // first group so the leftmost kept die is still that type, and only those dice are compared.
  const groupEnd = first.tens ? 2 : (input.dice.groups[0]?.count ?? 1);
  const extraDice: RolledDie[] = [];
  for (let i = 0; i < extras; i++) extraDice.push({ sides: first.sides, value: rng(first.sides), role: "extra", kept: true });
  dice.splice(groupEnd, 0, ...extraDice);
  if (extras > 0) {
    const pool = dice.slice(0, groupEnd + extras);
    const drop = dropIndexes(pool.map((d) => d.value), extras, input.advantage > 0 ? "lowest" : "highest");
    pool.forEach((d, i) => {
      if (drop.has(i)) d.kept = false;
    });
  }
  return dice;
}

/** A bonus's own dice, with the lowest of any extra ones dropped. */
export function rollBonus(b: BonusDice, rng: Rng): RolledDie[] {
  const groups = b.extra && b.spec.groups[0] ? [{ ...b.spec.groups[0], count: b.spec.groups[0].count + b.extra }, ...b.spec.groups.slice(1)] : b.spec.groups;
  const dice = expand(groups).map((d): RolledDie => ({ sides: d.sides, value: b.max ? d.sides : rng(d.sides), role: "bonus", kept: true, label: b.label }));
  if (b.extra) for (const i of dropIndexes(dice.slice(0, groups[0]?.count ?? 0).map((d) => d.value), b.extra, "lowest")) (dice[i] as RolledDie).kept = false;
  return dice;
}

/**
 * Resolves rolled dice into a result. `primaryOverride` changes the Primary Die's value
 * ("change the Primary Die roll to whatever you like"). Explosions, Vicious and bonus dice
 * are rolled here.
 */
export function resolveAttack(rolled: RolledDie[], input: AttackInput, rng: Rng, primaryOverride?: number, earlier: readonly RolledDie[] = []): AttackResult {
  // `earlier`: crit and bonus dice already on the table when a roll is changed afterwards. They keep their values; only dice
  // that weren't there before are rolled.
  const table = earlier.filter((d) => d.role !== "base" && d.role !== "extra");
  const throwDie = (sides: number, role: DieRole, label?: string): number => {
    const i = table.findIndex((d) => d.role === role && d.sides === sides && d.label === label);
    return i >= 0 ? (table.splice(i, 1)[0] as RolledDie).value : rng(sides);
  };
  const dice: RolledDie[] = rolled.map((d) => ({ ...d, primary: false }));
  // The formula's own modifier ("1d6+2") comes first, then any extra named bonuses.
  const flat = [...(input.dice.flat !== 0 ? [{ label: "Modifier", value: input.dice.flat }] : []), ...(input.flat ?? [])];
  const tens = input.dice.groups[0]?.tens === true;
  const kept = dice.filter((d) => d.kept);
  const primaryDie = tens ? undefined : kept[0];
  const primaryRolled = primaryDie?.value;
  let primarySetBy: PrimarySet | undefined;
  if (primaryDie) {
    primaryDie.primary = true;
    const clamp = (v: number) => Math.min(primaryDie.sides, Math.max(1, Math.round(v)));
    if (primaryOverride !== undefined) primaryDie.value = clamp(primaryOverride);
    else {
      if (input.primaryAdjust) primaryDie.value = clamp(primaryDie.value + input.primaryAdjust);
      // Hit or miss is decided by the die after any +/−; then a set-the-die ability may apply.
      const missed = input.canMiss && primaryDie.value === 1;
      primarySetBy = (input.primarySet ?? []).find((p) => {
        if (p.on !== "any" && (p.on === "miss") !== missed) return false;
        // Nothing to change (a natural crit): the use is kept, unless the ability also adds damage.
        return clamp(p.value) !== primaryDie.value || missed || input.bonus?.some((b) => b.onlyIfSet === p.id) === true;
      });
      if (primarySetBy) primaryDie.value = clamp(primarySetBy.value);
    }
  }
  const changes = { primaryRolled, primarySetBy };

  const critOnOne = input.critOnOne === true && input.canCrit && primaryDie?.value === 1;
  const miss = !critOnOne && input.canMiss && primaryDie !== undefined && primaryDie.value === 1;
  if (miss) return { dice, flat, total: 0, miss: true, crit: false, explosions: 0, primary: primaryDie.value, ...changes };

  const crits = (d: RolledDie, less = 0) => d.value >= Math.max(2, d.sides - less);
  const crit = critOnOne || (input.canCrit && primaryDie !== undefined && (crits(primaryDie, input.critEarlier) || (input.anyDieCrits === true && kept.some((d) => crits(d)))));
  let explosions = 0;
  if (crit && primaryDie && !input.critInstead) {
    let explodes: boolean;
    let sides = input.critDie ?? input.firstCritDie ?? primaryDie.sides;
    do {
      const again = throwDie(sides, "explosion");
      dice.push({ sides, value: again, role: "explosion", kept: true });
      if (input.vicious && !input.critDie) dice.push({ sides: primaryDie.sides, value: throwDie(primaryDie.sides, "vicious"), role: "vicious", kept: true });
      explosions++;
      explodes = again === sides;
      sides = input.critDie ?? primaryDie.sides;
    } while (explodes);
  }

  for (const b of input.bonus ?? []) {
    if (b.onCrit && !crit) continue;
    if (b.onlyIfSet && primarySetBy?.id !== b.onlyIfSet) continue;
    dice.push(...rollBonus(b, (sides) => throwDie(sides, "bonus", b.label)));
    if (b.spec.flat) flat.push({ label: b.label, value: b.spec.flat });
  }
  if (crit) flat.push(...(input.critFlat ?? []), ...(input.critInstead ? [input.critInstead] : []));

  let diceTotal: number;
  if (tens) {
    // Leftmost kept die is the tens place, the next is the ones (Core p.51, Unspeakable Word).
    const [t, o] = kept;
    diceTotal = (t?.value ?? 0) * 10 + (o?.value ?? 0) + dice.filter((d) => d.role !== "base" && d.role !== "extra").reduce((s, d) => s + d.value, 0);
  } else {
    diceTotal = dice.filter((d) => d.kept).reduce((s, d) => s + d.value, 0);
  }
  const total = diceTotal + flat.reduce((s, f) => s + f.value, 0);
  return { dice, flat, total: Math.max(0, total), miss: false, crit, explosions, primary: primaryDie?.value, ...changes };
}

export interface D20Input {
  modifier: number;
  advantage: number;
  parts?: FlatPart[];
}

export interface D20Result {
  dice: RolledDie[];
  natural: number;
  total: number;
  /** Natural 20: always succeeds. */
  autoSuccess: boolean;
  /** Natural 1: always fails. */
  autoFail: boolean;
  parts: FlatPart[];
}

/** Skill checks, saves and Initiative: d20 + modifier, with advantage/disadvantage. */
export function rollD20(input: D20Input, rng: Rng): D20Result {
  const n = 1 + Math.abs(input.advantage);
  const dice: RolledDie[] = Array.from({ length: n }, (_, i) => ({ sides: 20, value: rng(20), role: i === 0 ? "base" : "extra", kept: true }));
  if (n > 1) {
    const drop = dropIndexes(dice.map((d) => d.value), n - 1, input.advantage > 0 ? "lowest" : "highest");
    dice.forEach((d, i) => {
      if (drop.has(i)) d.kept = false;
    });
  }
  return resolveD20(dice, input);
}

/** A check or save from dice already on the table: the one kept stays kept when its value is changed. */
export function resolveD20(dice: RolledDie[], input: D20Input): D20Result {
  const natural = dice.find((d) => d.kept)?.value ?? 0;
  return {
    dice,
    natural,
    total: natural + input.modifier,
    autoSuccess: natural === 20,
    autoFail: natural === 1,
    parts: input.parts ?? [{ label: "Modifier", value: input.modifier }],
  };
}

/** Plain dice total (healing, Hit Dice, flat effects): no miss or crit. */
export function rollPlain(spec: DiceSpec, rng: Rng): { dice: RolledDie[]; total: number } {
  const expanded = expand(spec.groups);
  const dice = expanded.map((d) => ({ sides: d.sides, value: rng(d.sides), role: "base" as const, kept: true }));
  return { dice, total: plainTotal(spec, dice) };
}

/** The total of plain dice already on the table. */
export function plainTotal(spec: DiceSpec, dice: RolledDie[]): number {
  const expanded = expand(spec.groups);
  // d44/d66/d88: the first die is the tens place, the second the ones (Core p.51).
  let total = 0;
  for (let i = 0; i < dice.length; i++) {
    const d = dice[i] as RolledDie;
    if (expanded[i]?.tens && expanded[i + 1]?.tens) {
      total += d.value * 10 + (dice[i + 1] as RolledDie).value;
      i++;
    } else total += d.value;
  }
  return total + spec.flat;
}

/** Starting actions from an Initiative total (Core p.12, PDF 7). A natural 20 always gives 3. */
export function initiativeActions(total: number, natural: number, table: { minTotal: number | null; maxTotal: number | null; actions: number }[]): number {
  if (natural === 20) return 3;
  for (const row of table) {
    if ((row.minTotal === null || total >= row.minTotal) && (row.maxTotal === null || total <= row.maxTotal)) return row.actions;
  }
  return 1;
}

/** Scripted dice for tests: returns the given values in order. */
export function scriptedRng(values: number[]): Rng {
  let i = 0;
  return (sides) => {
    const v = values[i++];
    if (v === undefined) throw new Error("scriptedRng ran out of values");
    if (v < 1 || v > sides) throw new Error(`scripted value ${v} doesn't fit d${sides}`);
    return v;
  };
}
