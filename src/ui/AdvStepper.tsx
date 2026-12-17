// Adv/Dis: −2 … 0 … +2, set before tapping a roll (Core p.13: it stacks). Used by the tracker, the Monsters tab and Change this roll.
import type { MouseEvent } from "react";

const MAX_ADVANTAGE = 6;
const advantageLabel = (a: number) => (a === 0 ? "Normal" : a > 0 ? `Adv ${a}` : `Dis ${-a}`);
/** The stepper's number (Lab, user request 2026-12-10): 0, +2 for Advantage 2, −1 for Disadvantage 1. */
const advantageNumber = (a: number) => (a === 0 ? "0" : a > 0 ? `+${a}` : `−${-a}`);

export function AdvStepper({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  // It can sit on a section's heading: a tap here changes advantage without folding the section.
  const step = (e: MouseEvent, by: number) => {
    e.preventDefault();
    e.stopPropagation();
    onChange(Math.max(-MAX_ADVANTAGE, Math.min(MAX_ADVANTAGE, value + by)));
  };
  return (
    <span className={`adv-stepper ${value > 0 ? "adv" : value < 0 ? "dis" : ""}`}>
      <span className="adv-label" aria-hidden="true">
        Adv/Dis
      </span>
      <button type="button" className="mini" aria-label={`Less advantage for ${name}`} disabled={value <= -MAX_ADVANTAGE} onClick={(e) => step(e, -1)}>
        −
      </button>
      <strong aria-live="polite" aria-label={`${name} rolls: ${advantageLabel(value)}`}>{advantageNumber(value)}</strong>
      <button type="button" className="mini" aria-label={`More advantage for ${name}`} disabled={value >= MAX_ADVANTAGE} onClick={(e) => step(e, 1)}>
        +
      </button>
    </span>
  );
}
