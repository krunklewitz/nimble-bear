// The hero's bonuses as switches, under "Change this roll". And the box for a bonus the sheet
// doesn't know, like an ally's +1d12.
import { useState } from "react";
import { optionTitle, readExtra, switchName, type OptionView } from "../app/rolls";
import { UsesNote } from "./common";

export function RollSwitches({ shown, all, toggles, units, onToggle, onUnits }: { shown: OptionView[]; all: OptionView[]; toggles: string[]; units: Record<string, number>; onToggle: (v: OptionView) => void; onUnits: (id: string, n: number) => void }) {
  return (
    <>
      {shown.map((v) => {
        const on = toggles.includes(v.option.id);
        const situation = typeof v.option.when === "object" ? v.option.when.situation : undefined;
        const empty = (v.max !== null && v.used >= v.max) || (v.spends !== undefined && v.spends.left < (v.unitCost ?? 1));
        return (
          <span key={v.option.id} className="roll-switch-wrap">
            <button
              type="button"
              className={`roll-switch${on ? " on" : ""}${empty ? " empty" : ""}`}
              aria-pressed={on}
              aria-label={v.option.label}
              title={[optionTitle(v.option), situation, v.spends ? `${v.spends.name}: ${v.spends.left} left` : "", v.option.stays ? "Stays on until you turn it off" : ""].filter(Boolean).join(". ")}
              onClick={() => onToggle(v)}
            >
              {on ? "✓ " : ""}
              {switchName(v, all)}
              {v.spends && <small> · spends {v.spends.name} ({v.spends.left} left)</small>}
              {v.max !== null && <UsesNote used={v.used} max={v.max} />}
            </button>
            {on && <UnitsInput v={v} units={units} onUnits={onUnits} />}
          </span>
        );
      })}
    </>
  );
}

/** How many times, for an option paid for or counted more than once (Momentum, size categories). */
export function UnitsInput({ v, units, onUnits }: { v: OptionView; units: Record<string, number>; onUnits: (id: string, n: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const max = v.maxUnits;
  if (max === undefined) return null;
  const n = units[v.option.id] ?? 1;
  const cost = v.unitCost;
  // Paid for in twos: the box is what's spent, and what that buys is said beside it. An odd number counts as the one below.
  if (cost)
    return (
      <span className="units-cost">
        <input
          type="number"
          className="small-input"
          min={cost}
          max={max * cost}
          step={cost}
          value={typed ?? n * cost}
          aria-label={`${v.option.label}: how much to spend`}
          onChange={(e) => {
            setTyped(e.target.value);
            onUnits(v.option.id, Math.min(max, Math.max(1, Math.floor(Number(e.target.value) / cost) || 1)));
          }}
          onBlur={() => setTyped(null)}
        />{" "}
        <span className="small">
          {v.spends?.name} → {v.option.change === "advantage" ? `${n} advantage` : `×${n}`}
        </span>
      </span>
    );
  return (
    <input
      type="number"
      className="small-input"
      min={1}
      max={max}
      value={n}
      aria-label={`${v.option.label}: how ${v.spends ? "much to spend" : "many"}`}
      onChange={(e) => onUnits(v.option.id, Math.min(max, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
    />
  );
}

/** "1d12" or "5", for anything the sheet doesn't know about. */
export function ExtraInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="roll-extra" title="Anything else to add: dice or a number, like 1d12 from an ally's spell, or 5">
      <span>Extra</span>
      <input type="text" value={value} placeholder="1d6, 5…" aria-label="Extra dice or bonus" aria-invalid={readExtra(value) === null} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
