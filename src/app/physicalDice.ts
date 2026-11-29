// Rolls with dice thrown in a 3D dice tray instead of the app's random numbers.
// The rules code asks for dice one at a time through an Rng. To throw them all at once, a first
// pass finds which dice a roll needs (with a stand-in value that doesn't crit), those are thrown
// together, and the roll is then worked out from the thrown values. If it needs more dice than
// were thrown (a crit's die, Vicious, Sneak Attack…), the same stand-in trick finds all of them
// and they're thrown together as one more throw; the roll is then worked out again from the start
// with the same values. Only another crit on a crit die needs a further throw.
// The rules functions must use only the Rng for chance (they do: rules/dice.ts).
import type { Rng } from "../rules/dice";

export interface DiceGroup {
  sides: number;
  count: number;
}

/** Throws dice and resolves with each group's values, in order. */
export type ThrowDice = (groups: DiceGroup[]) => Promise<number[][]>;

class NeedDie extends Error {
  constructor(readonly sides: number) {
    super(`Needs a d${sides}`);
  }
}

/** Dice sizes in the order asked for → groups by size, in order of first appearance. */
export function groupDice(sizes: number[]): DiceGroup[] {
  const groups: DiceGroup[] = [];
  for (const sides of sizes) {
    const g = groups.find((x) => x.sides === sides);
    if (g) g.count++;
    else groups.push({ sides, count: 1 });
  }
  return groups;
}

const MAX_PROBE = 60;

/**
 * Works out `roll` with dice from `throwDice`. `maxThrows` caps the follow-up throws (a long
 * chain of exploding crits); past it, `fallback` (the app's own random numbers) rolls the rest.
 * Returns the result and how many throws were made.
 */
export async function rollWithThrownDice<T>(roll: (rng: Rng) => T, throwDice: ThrowDice, fallback: Rng, maxThrows = 8): Promise<{ result: T; throws: number; error?: string }> {
  const asked: number[] = [];
  try {
    roll((sides) => {
      if (asked.length >= MAX_PROBE) throw new NeedDie(sides);
      asked.push(sides);
      // A low value that isn't a miss on most dice and never a crit.
      return sides >= 3 ? 2 : 1;
    });
  } catch (e) {
    if (!(e instanceof NeedDie)) throw e;
  }

  const thrown = new Map<number, number[]>();
  let throws = 0;
  const throwSome = async (sizes: number[]) => {
    const groups = groupDice(sizes);
    if (!groups.length) return;
    throws++;
    const values = await throwDice(groups);
    groups.forEach((g, i) => {
      const vals = values[i] ?? [];
      if (vals.length !== g.count || vals.some((v) => !Number.isInteger(v) || v < 1 || v > g.sides)) throw new Error(`The dice tray returned the wrong dice for ${g.count}d${g.sides}`);
      thrown.set(g.sides, [...(thrown.get(g.sides) ?? []), ...vals]);
    });
  };
  await throwSome(asked);

  // After the first throw everyone has seen those dice: if a later throw fails, keep them and
  // roll only the rest in the app.
  let error: string | undefined;
  for (;;) {
    const used = new Map<number, number>();
    const missing: number[] = [];
    const outOfThrows = throws > maxThrows || error !== undefined;
    const result = roll((sides) => {
      const have = thrown.get(sides) ?? [];
      const i = used.get(sides) ?? 0;
      if (i < have.length) {
        used.set(sides, i + 1);
        return have[i] as number;
      }
      if (outOfThrows || missing.length >= MAX_PROBE) return fallback(sides);
      missing.push(sides);
      return sides >= 3 ? 2 : 1;
    });
    if (!missing.length) return error === undefined ? { result, throws } : { result, throws, error };
    try {
      await throwSome(missing);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }
}
