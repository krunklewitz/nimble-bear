// "Change this roll" under a result (Lab, audit 2026-12-17): many abilities are decided after seeing the dice ("When you
// HIT…", "After you roll…", "reroll any die"). Pick dice to set or reroll, switch on what you use, or roll it all again. The dice
// already on the table stay; only what the change adds is rolled and paid. The table sees the new result.
import { useState } from "react";
import { canChange, diceOf, laterOptions, readExtra, toggleOption } from "../app/rolls";
import { AdvStepper } from "./AdvStepper";
import type { HeroRollDone, useHeroRoller } from "./heroRoller";
import { ExtraInput, RollSwitches } from "./RollSwitches";

export function ChangeRoll({ done, roller, open, onOpen, onChanged }: { done: HeroRollDone; roller: ReturnType<typeof useHeroRoller>; open: boolean; onOpen: (open: boolean) => void; onChanged: (d: HeroRollDone) => void }) {
  const { req, out } = done;
  const [picked, setPicked] = useState<number[]>([]);
  const [values, setValues] = useState<Record<number, number>>({});
  const [toggles, setToggles] = useState(req.toggles);
  const [units, setUnits] = useState<Record<string, number>>({});
  const [extra, setExtra] = useState("");
  const [advantage, setAdvantage] = useState(req.advantage);
  const [busy, setBusy] = useState(false);
  if (!canChange(req, out)) return null;
  if (!open)
    return (
      <button type="button" className="mini roll-change-open" onClick={() => onOpen(true)}>
        Change this roll
      </button>
    );
  const dice = diceOf(out);
  const all = laterOptions(req);
  // The Primary Die as it shows now, with any change made here.
  const primaryAt = dice.findIndex((d) => d.primary);
  const primary = primaryAt < 0 ? 0 : (values[primaryAt] ?? dice[primaryAt]?.value ?? 0);
  const shown = all.filter((v) => !v.option.withOptions?.some((id) => !toggles.includes(id)) && (v.option.primaryAtLeast === undefined || primary >= v.option.primaryAtLeast));
  const added = extra.trim() ? readExtra(extra) : undefined;
  const spec = added ? { groups: [...(req.extra?.groups ?? []), ...added.groups], flat: (req.extra?.flat ?? 0) + added.flat } : undefined;
  const with_ = { toggles, units, ...(spec ? { extra: spec } : {}) };
  const changedDice = Object.fromEntries(Object.entries(values).filter(([i, v]) => dice[Number(i)]?.value !== v));
  const nothing = Object.keys(changedDice).length === 0 && toggles.length === req.toggles.length && !spec;
  const valueOf = (i: number) => values[i] ?? dice[i]?.value ?? 1;
  const set = (to: (value: number, sides: number) => number) =>
    setValues((v) => ({ ...v, ...Object.fromEntries(picked.map((i) => [i, Math.min(dice[i]?.sides ?? 1, Math.max(1, to(valueOf(i), dice[i]?.sides ?? 1)))])) }));
  const run = async (p: Promise<HeroRollDone>) => {
    setBusy(true);
    try {
      onChanged(await p);
      onOpen(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="roll-change" role="group" aria-label="Change this roll">
      <div className="set-dice">
        {dice.map((d, i) =>
          d.kept ? (
            <button key={i} type="button" className={`set-die${picked.includes(i) ? " on" : ""}`} aria-pressed={picked.includes(i)} aria-label={`${d.primary ? "Primary Die" : (d.label ?? `d${d.sides}`)} showing ${valueOf(i)}`} title={`${d.label ? `${d.label}: ` : ""}d${d.sides}${d.primary ? ", the Primary Die" : ""}`} onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])}>
              {valueOf(i)}
              {d.primary ? "★" : ""}
            </button>
          ) : null,
        )}
        {picked.length === 0 ? (
          <span className="small">Tap dice to change or reroll them.</span>
        ) : (
          <>
            <button type="button" className="mini" aria-label="Lower the picked dice by 1" onClick={() => set((v) => v - 1)}>
              −1
            </button>
            <button type="button" className="mini" aria-label="Raise the picked dice by 1" onClick={() => set((v) => v + 1)}>
              +1
            </button>
            <button type="button" className="mini" onClick={() => set((_, sides) => sides)}>
              Max
            </button>
            <button type="button" className="mini" disabled={busy} onClick={() => void run(roller.change(done, { ...with_, dice: { ...changedDice, ...Object.fromEntries(picked.map((i) => [i, "reroll" as const])) } }))}>
              Reroll {picked.length === 1 ? "it" : "them"}
            </button>
          </>
        )}
      </div>
      <div className="set-dice">
        <RollSwitches shown={shown} all={all} toggles={toggles} units={units} onToggle={(v) => setToggles((t) => toggleOption(t, v, req.options))} onUnits={(id, n) => setUnits((u) => ({ ...u, [id]: n }))} />
        <ExtraInput value={extra} onChange={setExtra} />
      </div>
      <div className="set-dice">
        <button type="button" className="primary" disabled={busy || nothing || added === null} onClick={() => void run(roller.change(done, { ...with_, dice: changedDice }))}>
          Apply
        </button>
        <button type="button" onClick={() => onOpen(false)}>
          Cancel
        </button>
        <span className="roll-again">
          {out.kind !== "plain" && <AdvStepper name="the new" value={advantage} onChange={setAdvantage} />}
          <button type="button" className="mini" title="Rolls every die again, without paying for the roll again" disabled={busy || added === null} onClick={() => void run(roller.again(done, advantage, with_))}>
            Reroll all
          </button>
        </span>
      </div>
    </div>
  );
}
