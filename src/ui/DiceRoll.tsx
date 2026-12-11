// Dice shown tumbling in the roll window for a moment, then landing on the numbers the app rolled (Lab, user request
// 2026-12-11: rolls stay in the extension window, quicker than a 3D tray, with the total shown). Only for show: the
// numbers come from the app's dice (Web Crypto) before anything moves.
import { useEffect, useState } from "react";
import type { RolledDie } from "../rules/dice";

export interface ShownDie {
  sides: number;
  value: number;
  /** Dropped by advantage or disadvantage: drawn faded. */
  dropped?: boolean;
}

/** The dice of a roll result, as drawn. */
export const shownDice = (dice: readonly RolledDie[]): ShownDie[] => dice.map((d) => ({ sides: d.sides, value: d.value, ...(d.kept ? {} : { dropped: true }) }));

/** How long the dice tumble before they land (ms); the total appears as they land. */
export const TUMBLE_MS = 450;
const MAX_SHOWN = 12;

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function DiceRoll({ dice }: { dice: ShownDie[] }) {
  const [tumbling, setTumbling] = useState(() => dice.length > 0 && !reducedMotion());
  const [faces, setFaces] = useState<number[]>(() => dice.map((d) => d.value));

  useEffect(() => {
    if (!tumbling) return;
    const spin = setInterval(() => setFaces(dice.map((d) => 1 + Math.floor(Math.random() * d.sides))), 60);
    const land = setTimeout(() => {
      clearInterval(spin);
      setFaces(dice.map((d) => d.value));
      setTumbling(false);
    }, TUMBLE_MS);
    return () => {
      clearInterval(spin);
      clearTimeout(land);
    };
    // Each roll mounts a new DiceRoll (keyed by the caller), so this runs once per roll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (dice.length === 0) return null;
  const shown = dice.slice(0, MAX_SHOWN);
  return (
    <div className={`dice-roll ${tumbling ? "tumbling" : "landed"}`} aria-hidden="true">
      {shown.map((d, i) => {
        const value = faces[i] ?? d.value;
        const max = !tumbling && !d.dropped && d.sides > 1 && d.value === d.sides;
        const one = !tumbling && !d.dropped && d.sides > 1 && d.value === 1;
        return (
          <span key={i} className={`die d${shapeOf(d.sides)} ${max ? "max" : ""} ${one ? "one" : ""} ${!tumbling && d.dropped ? "dropped" : ""}`} style={{ animationDelay: `${i * 30}ms` }} title={`d${d.sides}${d.dropped ? " (dropped)" : ""}`}>
            <span className="face">{value}</span>
          </span>
        );
      })}
      {dice.length > MAX_SHOWN && <span className="small">+{dice.length - MAX_SHOWN} more</span>}
    </div>
  );
}

/** The shape drawn for a die size (sizes without their own shape use the nearest). */
function shapeOf(sides: number): number {
  if (sides <= 4) return 4;
  if (sides <= 6) return 6;
  if (sides <= 8) return 8;
  if (sides <= 10) return 10;
  if (sides <= 12) return 12;
  return 20;
}
