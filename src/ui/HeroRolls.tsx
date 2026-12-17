// One-tap rolls for heroes (Lab, user request 2026-12-16): a Roll button rolls at once and the result slides up, then goes
// away by itself. What used to be ticked in the roll window is switched on beforehand in RollBar: advantage (back to 0 after
// each roll) and the hero's bonuses (off after the roll that used them, unless they last, like Hunter's Mark). RollModeButton
// switches between these and the roll window, until it's tapped again; with the window, RollBar is gone. Both sit in the
// sheet's sticky header. Abilities that need an answer first (how many points to spend) always open the window.
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { canBeThrown, describe, readExtra, rollSwitches, toggleOption, type OptionView, type RollArea } from "../app/rolls";
import type { Sheet } from "../rules/derive";
import type { Character } from "../rules/persistence/character";
import { isOffTurn } from "../rules/play";
import { AdvStepper } from "./AdvStepper";
import { ChangeRoll } from "./ChangeRoll";
import { changedLabel, rollSetup, useHeroRoller, type HeroRollDone } from "./heroRoller";
import { useLibrary } from "./LibraryContext";
import { rollMode, setRollMode, type RollMode } from "./prefs";
import { costText, RollDialog, RollOutcomeView, type RollTarget } from "./RollDialog";
import { ExtraInput, RollSwitches } from "./RollSwitches";
import { rollTargetFor } from "./sheet/rollTarget";
import { useAutoDismiss } from "./useAutoDismiss";

interface Prep {
  advantage: number;
  toggles: string[];
  units: Record<string, number>;
  /** The next weapon that can be thrown is. */
  thrown: boolean;
  /** Dice or a number the sheet doesn't know about, as typed. */
  extra: string;
}
const NONE: Prep = { advantage: 0, toggles: [], units: {}, thrown: false, extra: "" };

interface Ctx {
  prep: Prep;
  setPrep: (fn: (p: Prep) => Prep) => void;
  onRoll: (t: RollTarget) => void;
  mode: RollMode;
  setMode: (m: RollMode) => void;
  areas: RollArea[];
}
const PrepContext = createContext<Ctx | null>(null);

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

/** `areas`: what the open tab rolls. None (Gear, Reference): no strip there, so nothing set on it is used. */
export function HeroRolls({ character, sheet, areas, children }: { character: Character; sheet: Sheet; areas: RollArea[]; children: ReactNode }) {
  const { library } = useLibrary();
  const roller = useHeroRoller(character, sheet);
  const [kept, setPrep] = useState<Prep>(NONE);
  const [mode, setModeState] = useState<RollMode>(rollMode);
  const setMode = (m: RollMode) => {
    setModeState(m);
    setRollMode(m);
  };
  // Only what the strip shows is used: the window starts clean, and the switches are still there on the way back.
  const visible = mode === "one-click" && areas.length > 0;
  const prep = visible ? kept : NONE;
  const [result, setResult] = useState<Result | null>(null);
  const [asking, setAsking] = useState<RollTarget | null>(null);
  const [changing, setChanging] = useState(false);
  const busy = useRef(false);
  const last = useRef({ label: "", at: 0 });
  const count = useRef(0);
  const ref = useRef<HTMLElement>(null);
  const close = () => {
    setResult(null);
    setChanging(false);
  };
  useAutoDismiss(ref, result && !changing && (result.done || result.used !== undefined) ? result.n : null, close);

  /** After a roll: advantage back to 0, and the bonuses that were part of it off, except lasting ones. */
  const spendPrep = (options: OptionView[], usesAdvantage: boolean, threw: boolean) => {
    if (!visible) return;
    const off = new Set(options.filter((v) => !v.option.stays).map((v) => v.option.id));
    setPrep((p) => ({ advantage: usesAdvantage ? 0 : p.advantage, extra: usesAdvantage ? "" : p.extra, thrown: threw ? false : p.thrown, toggles: p.toggles.filter((id) => !off.has(id)), units: Object.fromEntries(Object.entries(p.units).filter(([id]) => !off.has(id))) }));
  };
  const usesAdvantage = (t: RollTarget) => !t.action?.spendAny && !t.action?.gainDice;

  const onRoll = (target: RollTarget) => {
    if (busy.current) return;
    const now = Date.now();
    if (last.current.label === target.label && now - last.current.at < DOUBLE_TAP_MS) return;
    const setup = rollSetup(sheet, character, target, prep.thrown);
    const { check } = setup;
    // Rolling would replace set-aside dice, or something it needs is missing: ask first, as before.
    const unsure = check.problems.length > 0 && (target.action?.needs !== undefined || target.action?.gainDice !== undefined);
    if (mode === "dialog" || setup.spendAny || unsure) {
      setResult(null);
      setAsking(target);
      return;
    }
    setChanging(false);
    last.current = { label: target.label, at: now };
    const n = (count.current += 1);
    if (setup.useOnly) {
      const cost = target.action ? costText(sheet, { ...target.action, limit: undefined }, target.manaCost) : "";
      const changed = roller.use(target);
      setResult({ n, target, done: null, used: cost ? `Used: ${cost}` : "Used", changed, problems: check.problems });
      return;
    }
    busy.current = true;
    const extra = usesAdvantage(target) ? readExtra(prep.extra) : undefined;
    setResult({ n, target, done: null, changed: false, problems: extra === null ? [...check.problems, `"${prep.extra}" isn't dice or a number, so it wasn't added.`] : check.problems });
    void roller
      .roll(target, { advantage: setup.ownAdvantage + (usesAdvantage(target) ? prep.advantage : 0), toggles: prep.toggles, units: prep.units, thrown: prep.thrown && setup.canThrow, privacy: "public", extra: extra ?? undefined })
      .then((done) => {
        setResult((r) => (r?.n === n ? { ...r, done, changed: done.changed } : r));
        spendPrep(setup.options, usesAdvantage(target), setup.canThrow);
      })
      .catch(() => setResult(null))
      .finally(() => (busy.current = false));
  };

  const shown = result?.done ? describe(result.done.out, result.done.req) : null;
  const undoable = library.undoLabel(character.id);
  const canUndo = result?.changed === true && (undoable === result.target.label || undoable === changedLabel(result.target.label));
  return (
    <PrepContext.Provider value={{ prep, setPrep, onRoll, mode, setMode, areas }}>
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
                      for (let i = 0; i < Math.max(1, result.done?.steps ?? 1); i++) library.undo(character.id);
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
            {result.done && (
              <ChangeRoll
                key={`change-${result.n}`}
                done={result.done}
                roller={roller}
                open={changing}
                onOpen={setChanging}
                onChanged={(done) => {
                  const n = (count.current += 1);
                  setResult((r) => (r ? { ...r, n, done, changed: done.changed, problems: [] } : r));
                }}
              />
            )}
          </section>,
          document.body,
        )}
      {asking && (
        <RollDialog
          target={asking}
          character={character}
          sheet={sheet}
          start={{ advantage: usesAdvantage(asking) ? prep.advantage : 0, toggles: prep.toggles, units: prep.units, thrown: prep.thrown, extra: usesAdvantage(asking) ? prep.extra : "" }}
          onRolled={() => spendPrep(rollSetup(sheet, character, asking, prep.thrown).options, usesAdvantage(asking), prep.thrown)}
          onClose={() => setAsking(null)}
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

/** Says how the roll buttons work now; a tap changes it, and it stays that way (user request 2026-12-16). */
export function RollModeButton() {
  const ctx = useContext(PrepContext);
  if (!ctx) return null;
  const oneClick = ctx.mode === "one-click";
  return (
    <button
      type="button"
      className={`head-btn roll-mode${oneClick ? " on" : ""}`}
      title={oneClick ? "Roll buttons roll at once. Tap to use the dialog box instead: the Primary Die, throwing a weapon, or hiding a roll." : "Roll buttons open the dialog box first. Tap to roll with one click instead."}
      onClick={() => ctx.setMode(oneClick ? "dialog" : "one-click")}
    >
      {oneClick ? "1-Click Rolls" : "Dialog Box Rolls"}
    </button>
  );
}

/** "Next roll": advantage and the hero's bonuses for what is rolled on this tab. Only with 1-Click Rolls. */
export function RollBar({ character, sheet }: { character: Character; sheet: Sheet }) {
  const ctx = useContext(PrepContext);
  if (!ctx || ctx.mode !== "one-click" || ctx.areas.length === 0) return null;
  const { prep, setPrep, areas } = ctx;
  const found = areas.flatMap((a) => rollSwitches(sheet, a, character.play.uses, isOffTurn(character)));
  const all = found.filter((v, i) => found.findIndex((x) => x.option.id === v.option.id) === i);
  const shown = all.filter((v) => !v.option.withOptions?.some((id) => !prep.toggles.includes(id)));
  const canThrow = areas.includes("attack") && sheet.actions.some((a) => canBeThrown(a) && rollSetup(sheet, character, rollTargetFor(a), false).canThrow);
  return (
    <div className="roll-bar" role="group" aria-label="Next roll">
      <span className="roll-bar-title">Next roll</span>
      <AdvStepper name="your" value={prep.advantage} onChange={(advantage) => setPrep((p) => ({ ...p, advantage }))} />
      {canThrow && (
        <button type="button" className={`roll-switch${prep.thrown ? " on" : ""}`} aria-pressed={prep.thrown} title="The next weapon that can be thrown is thrown: it counts as Ranged" onClick={() => setPrep((p) => ({ ...p, thrown: !p.thrown }))}>
          {prep.thrown ? "✓ " : ""}Thrown
        </button>
      )}
      <RollSwitches
        shown={shown}
        all={all}
        toggles={prep.toggles}
        units={prep.units}
        onToggle={(v) => setPrep((p) => ({ ...p, toggles: toggleOption(p.toggles, v, all) }))}
        onUnits={(id, n) => setPrep((p) => ({ ...p, units: { ...p.units, [id]: n } }))}
      />
      <ExtraInput value={prep.extra} onChange={(extra) => setPrep((p) => ({ ...p, extra }))} />
    </div>
  );
}
