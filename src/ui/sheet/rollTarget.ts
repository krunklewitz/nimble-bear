import type { SheetAction } from "../../rules/derive";
import type { RollTarget } from "../RollDialog";

/** The roll window's input for one of the hero's actions. */
export function rollTargetFor(a: SheetAction): RollTarget {
  return {
    // Damage and area rolls are attacks; table rolls like Low Blow's 1d4 are plain dice.
    kind: a.roll?.kind === "heal" ? "heal" : a.roll && (a.roll.kind === "damage" || a.roll.kind === "aoe") ? "attack" : "plain",
    label: a.name,
    action: a,
    group: a.kind === "weapon" ? (a.range && !a.range.includes("thrown") ? "ranged" : "melee") : undefined,
    creature: a.creature ?? "hero",
  };
}
