// Simple dice rolls from the character sheet's Rolls tab (Lab, user request 2026-12-11: players need plain dice
// and the roll log on the sheet). Plain dice only: no crits, misses or sheet bonuses. No React.
import type { RollMessage } from "../platform/types";
import { rollPlain, type RolledDie, type Rng } from "../rules/dice";
import { diceText, toDice, type DiceSpec } from "../rules/formula";

export const MAX_SIMPLE_DICE = 50;
export const MAX_SIMPLE_SIDES = 100;
/** The quick dice buttons. */
export const SIMPLE_DIE_SIZES = [4, 6, 8, 10, 12, 20, 100] as const;

/** "2d6+3" → dice, or a plain-words error. */
export function readSimpleDice(text: string): { spec: DiceSpec } | { error: string } {
  const t = text.replace(/\s+/g, "").toLowerCase();
  if (!t) return { error: "Type dice like 2d6+3, or tap a die." };
  let spec: DiceSpec;
  try {
    spec = toDice(t, {});
  } catch {
    return { error: "Use dice and numbers only, like 2d6+3 or 1d20-1." };
  }
  if (!spec.groups.length) return { error: "Add at least one die, like 1d20." };
  if (spec.groups.reduce((s, g) => s + g.count, 0) > MAX_SIMPLE_DICE) return { error: `At most ${MAX_SIMPLE_DICE} dice at once.` };
  if (spec.groups.some((g) => g.sides < 2 || g.sides > MAX_SIMPLE_SIDES)) return { error: `Dice from d2 to d${MAX_SIMPLE_SIDES}.` };
  return { spec };
}

/** Tapping a die: one more of that die ("1d20" + d20 → "2d20"), or adds it ("2d6+3" + d8 → "2d6+1d8+3"). */
export function addDie(text: string, sides: number): string {
  const t = text.replace(/\s+/g, "").toLowerCase();
  const read = readSimpleDice(t);
  if ("error" in read) return `1d${sides}`;
  const spec = read.spec;
  const g = spec.groups.find((x) => x.sides === sides && !x.tens);
  const groups = g ? spec.groups.map((x) => (x === g ? { ...x, count: Math.min(MAX_SIMPLE_DICE, x.count + 1) } : x)) : [...spec.groups, { count: 1, sides, tens: false }];
  return diceText({ groups, flat: spec.flat });
}

/** Rolls the dice. */
export function simpleRoll(spec: DiceSpec, rng: Rng): { dice: RolledDie[]; total: number; summary: string; detail: string[] } {
  const r = rollPlain(spec, rng);
  const detail = [`Dice: ${r.dice.map((d) => d.value).join(", ")}`, ...(spec.flat ? [`Modifier: ${spec.flat > 0 ? "+" : ""}${spec.flat}`] : [])];
  return { dice: r.dice, total: r.total, summary: `${diceText(spec)} → ${r.total}`, detail };
}

/** The roll as the log and the table see it. */
export function simpleRollMessage(id: string, character: string, player: string, r: { total: number; summary: string; detail: string[] }, privacy: RollMessage["privacy"], at: string): RollMessage {
  return { v: 1, id, character, player, label: "Dice roll", summary: r.summary, total: r.total, detail: r.detail, crit: false, miss: false, privacy, at };
}
