// One-tap rolls for heroes (Lab, user request 2026-12-16): a Roll button rolls at once and the result slides up, then goes
// away by itself. What used to be ticked in the roll window is switched on beforehand in RollBar: advantage (back to 0 after
// each roll) and the hero's bonuses (off after the roll that used them, unless they last, like Hunter's Mark). Options opens
// the full window for the next roll. Abilities that need an answer first (how many points to spend) always open it.
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { describe, rollSwitches, switchName, toggleOption, type OptionView, type RollArea } from "../app/rolls";
import type { Sheet } from "../rules/derive";
import type { Character } from "../rules/persistence/character";
import { isOffTurn } from "../rules/play";
import { AdvStepper } from "./AdvStepper";
import { UsesNote } from "./common";
import { rollSetup, useHeroRoller, type HeroRollDone } from "./heroRoller";
import { useLibrary } from "./LibraryContext";
import { costText, RollDialog, RollOutcomeView, type RollTarget } from "./RollDialog";
import { useAutoDismiss } from "./useAutoDismiss";

interface Prep {
  advantage: number;
  toggles: string[];
  units: Record<string, number>;
  /** The next roll opens the full window first. */
  ask: boolean;
}
const NONE: Prep = { advantage: 0, toggles: [], units: {}, ask: false };

const PrepContext = createContext<{ prep: Prep; setPrep: (fn: (p: Prep) => Prep) => void; onRoll: (t: RollTarget) => void } | null>(null);

interface Result {
  n: number;
  target: RollTarget;
  done: HeroRollDone | null;
  /** Nothing to roll: what was paid. */
  used?: string;
  changed: boolean;
  /** What the sheet thinks was missing (no mana left, already used): never blocked, only said. */
  problems: string[];
}

/** A second tap on the same button this soon is a double-click, not a second attack. */
const DOUBLE_TAP_MS = 350;

export function HeroRolls({ character, sheet, children }: { character: Character; sheet: Sheet; children: ReactNode }) {
  const { library } = useLibrary();
  const roller = useHeroRoller(character, sheet);
  const [prep, setPrep] = useState<Prep>(NONE);
  const [result, setResult] = useState<Result | null>(null);
  const [asking, setAsking] = useState<RollTarget | null>(null);
  const busy = useRef(false);
  const last = useRef({ label: "", at: 0 });
  const count = useRef(0);
  const ref = useRef<HTMLElement>(null);
  const close = () => setResult(null);
  useAutoDismiss(ref, result && (result.done || result.used !== undefined) ? result.n : null, close);

  /** After a roll: advantage back to 0, and the bonuses that were part of it off, except lasting ones. */
  const spendPrep = useCallback((options: OptionView[], usesAdvantage: boolean) => {
    const off = new Set(options.filter((v) => !v.option.stays).map((v) => v.option.id));
    setPrep((p) => ({ advantage: usesAdvantage ? 0 : p.advantage, toggles: p.toggles.filter((id) => !off.has(id)), units: Object.fromEntries(Object.entries(p.units).filter(([id]) => !off.has(id))), ask: false }));
  }, []);
  const usesAdvantage = (t: RollTarget) => !t.action?.spendAny && !t.action?.gainDice;

  const onRoll = (target: RollTarget) => {
    if (busy.current) return;
    const now = Date.now();
    if (last.current.label === target.label && now - last.current.at < DOUBLE_TAP_MS) return;
    const setup = rollSetup(sheet, character, target, false);
    const { check } = setup;
    // Rolling would replace set-aside dice, or something it needs is missing: ask first, as before.
    const unsure = check.problems.length > 0 && (target.action?.needs !== undefined || target.action?.gainDice !== undefined);
    if (prep.ask || setup.spendAny || unsure) {
      setResult(null);
      setAsking(target);
      return;
    }
    last.current = { label: target.label, at: now };
    const n = (count.current += 1);
    if (setup.useOnly) {
      const cost = target.action ? costText(sheet, { ...target.action, limit: undefined }, target.manaCost) : "";
      const changed = roller.use(target);
      setResult({ n, target, done: null, used: cost ? `Used: ${cost}` : "Used", changed, problems: check.problems });
      return;
    }
    busy.current = true;
    setResult({ n, target, done: null, changed: false, problems: check.problems });
    void roller
      .roll(target, { advantage: setup.ownAdvantage + (usesAdvantage(target) ? prep.advantage : 0), toggles: prep.toggles, units: prep.units, thrown: false, privacy: "public" })
      .then((done) => {
        setResult((r) => (r?.n === n ? { ...r, done, changed: done.changed } : r));
        spendPrep(setup.options, usesAdvantage(target));
      })
      .catch(() => setResult(null))
      .finally(() => (busy.current = false));
  };

  const shown = result?.done ? describe(result.done.out, result.done.req) : null;
  const canUndo = result?.changed === true && library.undoLabel(character.id) === result.target.label;
  return (
    <PrepContext.Provider value={{ prep, setPrep, onRoll }}>
      {children}
      {result &&
        createPortal(
          <section ref={ref} className="roll-sheet hero-roll-sheet" role="region" aria-label="Roll result">
            <div className="roll-sheet-head">
              <strong>{result.target.label}</strong>
              <span className="roll-sheet-buttons">
                {canUndo && (
                  <button
                    type="button"
                    className="mini"
                    title="Gives back what this spent. The table has already seen the roll."
                    onClick={() => {
                      library.undo(character.id);
                      close();
                    }}
                  >
                    ↶ Undo
                  </button>
                )}
                <button type="button" className="mini" aria-label="Close the roll" onClick={close}>
                  ✕
                </button>
              </span>
            </div>
            {result.problems.length > 0 && <p className="small warn">{result.problems.join(" ")}</p>}
            {result.done && shown ? <RollOutcomeView key={result.n} done={result.done} /> : <p className="small">{result.used ?? "Rolling…"}</p>}
          </section>,
          document.body,
        )}
      {asking && (
        <RollDialog
          target={asking}
          character={character}
          sheet={sheet}
          start={{ advantage: usesAdvantage(asking) ? prep.advantage : 0, toggles: prep.toggles, units: prep.units, thrown: false }}
          onRolled={() => spendPrep(rollSetup(sheet, character, asking, false).options, usesAdvantage(asking))}
          onClose={() => {
            setAsking(null);
            setPrep((p) => ({ ...p, ask: false }));
          }}
        />
      )}
    </PrepContext.Provider>
  );
}

const NO_ROLL = () => undefined;
/** Hands the sheet's tabs the function that rolls. */
export function WithRoll({ children }: { children: (onRoll: (t: RollTarget) => void) => ReactNode }) {
  return <>{children(useContext(PrepContext)?.onRoll ?? NO_ROLL)}</>;
}

/** "Next roll": advantage, the hero's bonuses for what is rolled on this tab, and Options. Absent in the GM's read-only view. */
export function RollBar({ character, sheet, areas }: { character: Character; sheet: Sheet; areas: RollArea[] }) {
  const ctx = useContext(PrepContext);
  if (!ctx) return null;
  const { prep, setPrep } = ctx;
  const found = areas.flatMap((a) => rollSwitches(sheet, a, character.play.uses, isOffTurn(character)));
  const all = found.filter((v, i) => found.findIndex((x) => x.option.id === v.option.id) === i);
  const shown = all.filter((v) => !v.option.withOptions?.some((id) => !prep.toggles.includes(id)));
  return (
    <div className="roll-bar" role="group" aria-label="Next roll">
      <span className="roll-bar-title">Next roll</span>
      <AdvStepper name="your" value={prep.advantage} onChange={(advantage) => setPrep((p) => ({ ...p, advantage }))} />
      {shown.map((v) => {
        const on = prep.toggles.includes(v.option.id);
        const situation = typeof v.option.when === "object" ? v.option.when.situation : undefined;
        const empty = (v.max !== null && v.used >= v.max) || (v.spends !== undefined && v.spends.left <= 0);
        return (
          <span key={v.option.id} className="roll-switch-wrap">
            <button
              type="button"
              className={`roll-switch${on ? " on" : ""}${empty ? " empty" : ""}`}
              aria-pressed={on}
              aria-label={v.option.label}
              title={[v.option.label, situation, v.spends ? `${v.spends.name}: ${v.spends.left} left` : "", v.option.stays ? "Stays on until you turn it off" : ""].filter(Boolean).join(". ")}
              onClick={() => setPrep((p) => ({ ...p, toggles: toggleOption(p.toggles, v, all) }))}
            >
              {on ? "✓ " : ""}
              {switchName(v, all)}
              {v.max !== null && <UsesNote used={v.used} max={v.max} />}
            </button>
            {on && v.maxUnits !== undefined && (
              <input
                type="number"
                className="small-input"
                min={1}
                max={v.maxUnits}
                value={prep.units[v.option.id] ?? 1}
                aria-label={`${v.option.label}: how much to spend`}
                onChange={(e) => {
                  const n = Math.min(v.maxUnits ?? 1, Math.max(1, Math.floor(Number(e.target.value)) || 1));
                  setPrep((p) => ({ ...p, units: { ...p.units, [v.option.id]: n } }));
                }}
              />
            )}
          </span>
        );
      })}
      <button type="button" className={`roll-switch options${prep.ask ? " on" : ""}`} aria-pressed={prep.ask} title="Opens the full window for your next roll: the Primary Die, throwing a weapon, or hiding the roll" onClick={() => setPrep((p) => ({ ...p, ask: !p.ask }))}>
        {prep.ask ? "Options: now tap a roll" : "Options…"}
      </button>
    </div>
  );
}
