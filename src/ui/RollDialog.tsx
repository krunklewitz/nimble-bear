import { useState } from "react";
import { canChange, describe, readExtra, toggleOption, type OptionView, type RollKind } from "../app/rolls";
import type { Character } from "../rules/persistence/character";
import type { Sheet, SheetAction } from "../rules/derive";
import type { RollMessage } from "../platform/types";
import { signed, UsesNote } from "./common";
import { DiceRoll, shownDice } from "./DiceRoll";
import { DiceTraySwitch } from "./DiceTray";
import { rollSetup, useHeroRoller, type HeroRollDone } from "./heroRoller";
import { ChangeRoll } from "./ChangeRoll";
import { useRollLog } from "./RollContext";
import { ExtraInput, UnitsInput } from "./RollSwitches";

export interface RollTarget {
  kind: RollKind;
  label: string;
  action?: SheetAction | undefined;
  modifier?: number | undefined;
  /** Advantage the rules give (▲ save, Lithe Initiative). */
  baseAdvantage?: number | undefined;
  skill?: string | undefined;
  stat?: string | undefined;
  group?: string | undefined;
  creature?: string | undefined;
  /** Extra mana for upcasting. */
  manaCost?: number | undefined;
  /** What the roll costs (an action for Assess or Grapple), paid only when it is rolled, in the same undoable change. */
  pay?: ((d: Character) => void) | undefined;
}

/** Who a roll is not shown to, said plainly when it isn't everyone. */
const PRIVACY_NOTE: Record<RollMessage["privacy"], string | null> = {
  public: null,
  gm: "Only you and the GM will see this roll.",
  self: "Only you will see this roll. The GM won't.",
};

/** What using this costs, in words: "1 action · 2 mana · 1 Burst of Speed · 1 of 2 uses left". */
export function costText(sheet: Sheet, a: SheetAction, mana?: number): string {
  const parts: string[] = [];
  if (a.actions) parts.push(`${a.actions} action${a.actions === 1 ? "" : "s"}`);
  const m = mana ?? a.manaCost;
  if (m) parts.push(`${m} mana`);
  if (a.resourceCost) {
    const r = sheet.resources.find((x) => x.def.id === a.resourceCost?.id);
    parts.push(`${r?.def.name ?? a.resourceCost.id}: ${a.resourceCost.amount}${r ? ` (${r.current} left)` : ""}`);
  }
  if (a.limit) parts.push(`${Math.max(0, a.limit.max - a.limit.used)} of ${a.limit.max} uses left (per ${a.limit.per})`);
  return parts.join(" · ");
}

/** What a roll came to: the dice, the total, what was added, and the rerolls the player may still make. */
export function RollOutcomeView({ done }: { done: HeroRollDone }) {
  const { out, req } = done;
  const shown = describe(out, req);
  // Choices made after seeing the roll (rerolls), shown with the result instead of before it.
  // They are under "Change this roll" where there is one.
  const reminders = canChange(req, out) ? [] : req.options.filter((v) => v.how === "reminder" && !req.toggles.includes(v.option.id));
  return (
    <div className="roll-result">
      <DiceRoll dice={shownDice(out.kind === "plain" ? out.dice : out.result.dice)} />
      <p className={`total pop ${shown.crit ? "crit" : ""} ${shown.miss ? "miss" : ""}`}>
        {shown.total}
        {shown.miss ? " · miss" : shown.crit ? (out.kind === "d20" ? " · natural 20" : " · crit!") : ""}
      </p>
      <ul className="small">
        {shown.detail.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
      {reminders.length > 0 && (
        <p className="small">
          Not included in this roll:{" "}
          {reminders.map((v, i) => (
            <span key={v.option.id}>
              {i > 0 && ", "}
              {v.option.label}
              {v.max !== null && <UsesNote used={v.used} max={v.max} />}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/** Choices already made on the sheet, carried into the window. */
export interface RollStart {
  advantage: number;
  toggles: string[];
  units: Record<string, number>;
  thrown: boolean;
  extra?: string;
}

/** The full roll window, for what the one-tap roll doesn't ask: the Primary Die, who sees it, what to spend. */
export function RollDialog({ target, character, sheet, start, onRolled, onClose }: { target: RollTarget; character: Character; sheet: Sheet; start?: RollStart | undefined; onRolled?: (() => void) | undefined; onClose: () => void }) {
  const [thrown, setThrown] = useState(start?.thrown ?? false);
  const { options, canThrow, check, ownAdvantage, spendAny, spendFrom, useOnly, primarySides } = rollSetup(sheet, character, target, thrown);
  const roller = useHeroRoller(character, sheet);
  const { tray } = roller;
  const [advantage, setAdvantage] = useState(ownAdvantage + (start?.advantage ?? 0));
  const [toggles, setToggles] = useState<string[]>(start?.toggles ?? []);
  // Every roll starts shown to everyone. "Show to" used to be remembered, so one hidden roll hid
  // all of a player's later rolls from the GM without them noticing (first session, v0.8.6).
  const [privacy, setPrivacy] = useState<RollMessage["privacy"]>("public");
  const [done, setDone] = useState<HeroRollDone | null>(null);
  const [primaryValue, setPrimaryValue] = useState(primarySides ?? 1);
  const [primaryAdjust, setPrimaryAdjust] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [units, setUnits] = useState<Record<string, number>>(start?.units ?? {});
  const [amount, setAmount] = useState(1);
  const [picked, setPicked] = useState<number[]>([]);
  const [extra, setExtra] = useState(start?.extra ?? "");
  const [changing, setChanging] = useState(false);
  const [version, setVersion] = useState(0);
  const added = readExtra(extra);

  const toggle = (v: OptionView) => setToggles((t) => toggleOption(t, v, options));
  const use = () => {
    roller.use(target);
    onClose();
  };
  const roll = async () => {
    setRolling(true);
    try {
      setDone(await roller.roll(target, { advantage, toggles, units, thrown, privacy, primaryValue, primaryAdjust, amount, picked, extra: added ?? undefined }));
      onRolled?.();
    } finally {
      setRolling(false);
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={`Roll ${target.label}`} onClick={(e) => e.stopPropagation()}>
        <h2>
          {target.label}
          {target.action?.limit && <UsesNote used={target.action.limit.used} max={target.action.limit.max} />}
        </h2>

        {useOnly && (
          <div className="row">
            <button type="button" className="primary" onClick={use}>
              Use
            </button>
            <button type="button" onClick={onClose}>
              Cancel
            </button>
          </div>
        )}

        {!done && check.problems.length > 0 && (target.action?.needs || target.action?.gainDice) && <p className="small warn">{check.problems.join(" ")}</p>}

        {!done && spendAny && spendFrom && (
          <>
            {spendFrom.pool ? (
              <div className="row set-dice" role="group" aria-label={`${spendFrom.def.name} to spend`}>
                <span>Spend</span>
                {spendFrom.pool.faces.length === 0 && <span className="small">You have no {spendFrom.def.name}.</span>}
                {spendFrom.pool.faces.map((f, i) => (
                  <button key={i} type="button" className={`set-die${picked.includes(i) ? " on" : ""}`} aria-pressed={picked.includes(i)} aria-label={`Die showing ${f}`} onClick={() => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))}>
                    {f}
                  </button>
                ))}
              </div>
            ) : (
              <label className="row">
                <span>Points to spend ({spendFrom.current} left)</span>
                <input type="number" min={1} max={spendFrom.current} value={amount} onChange={(e) => setAmount(Math.max(0, Math.floor(Number(e.target.value)) || 0))} aria-label="Points to spend" style={{ width: "5em" }} />
              </label>
            )}
            {!spendFrom.pool && amount > spendFrom.current && <p className="small warn">You only have {spendFrom.current} left.</p>}
          </>
        )}

        {!done && !useOnly && (
          <>
            {!spendAny && !target.action?.gainDice && (
            <div className="row">
              <span>Advantage</span>
              <button type="button" aria-label="Less advantage" onClick={() => setAdvantage((a) => a - 1)}>
                −
              </button>
              <strong className="counter" aria-live="polite">{advantage === 0 ? "none" : advantage > 0 ? `+${advantage}` : `${advantage} (disadvantage)`}</strong>
              <button type="button" aria-label="More advantage" onClick={() => setAdvantage((a) => a + 1)}>
                +
              </button>
            </div>
            )}
            {options.filter((v) => v.how !== "reminder" && !v.option.after && !v.option.withOptions?.some((id) => !toggles.includes(id))).map((v) => {
              return (
                <label key={v.option.id} className="option compact">
                  {v.how === "toggle" ? (
                    <input type="checkbox" checked={toggles.includes(v.option.id)} onChange={() => toggle(v)} />
                  ) : (
                    <span className="badge pass">{v.onCrit ? "on crit" : "auto"}</span>
                  )}
                  <strong>{v.option.label}</strong>
                  {v.max !== null && <UsesNote used={v.used} max={v.max} />}
                  {v.spends && v.how === "toggle" && (
                    <span className={`small${v.spends.left <= 0 ? " warn" : ""}`}>
                      {v.spends.name}: {v.spends.left} left
                    </span>
                  )}
                  {toggles.includes(v.option.id) && <UnitsInput v={v} units={units} onUnits={(id, n) => setUnits((u) => ({ ...u, [id]: n }))} />}
                </label>
              );
            })}
            {primarySides && options.some((v) => v.option.change === "setPrimary" && !v.option.value && toggles.includes(v.option.id)) && (
              <label className="row">
                <span>Set the Primary Die to</span>
                <input type="number" min={1} max={primarySides} value={primaryValue} onChange={(e) => setPrimaryValue(Math.min(primarySides, Math.max(1, Number(e.target.value) || 1)))} aria-label="Set the Primary Die to" style={{ width: "4em" }} />
              </label>
            )}
            {canThrow && (
              <label className="row option">
                <input type="checkbox" checked={thrown} onChange={() => setThrown((t) => !t)} />
                <strong>Thrown: counts as Ranged</strong>
              </label>
            )}
            {primarySides && (
              <div className="row">
                <span>Primary Die</span>
                <button type="button" aria-label="Lower the Primary Die by 1 more" onClick={() => setPrimaryAdjust((a) => a - 1)}>
                  −
                </button>
                <strong className="counter" aria-live="polite">{primaryAdjust === 0 ? "+0" : signed(primaryAdjust)}</strong>
                <button type="button" aria-label="Raise the Primary Die by 1 more" onClick={() => setPrimaryAdjust((a) => a + 1)}>
                  +
                </button>
              </div>
            )}
            {!spendAny && !target.action?.gainDice && (
              <div className="row">
                <ExtraInput value={extra} onChange={setExtra} />
              </div>
            )}
            <div className="row">
              <button type="button" className="primary" disabled={rolling || added === null || (spendAny !== undefined && (spendFrom?.pool ? picked.length === 0 : amount <= 0))} onClick={() => void roll()}>
                {rolling ? "Rolling…" : spendAny ? "Spend" : "Roll"}
              </button>
              <button type="button" onClick={onClose}>
                Cancel
              </button>
              <DiceTraySwitch tray={tray} />
            </div>
            {/* Labelled on its own row (user request 2026-12-11: players can send a roll to the GM only). */}
            <label className="roll-show-to">
              <span className="field-label">Show to</span>
              <select value={privacy} onChange={(e) => setPrivacy(e.target.value as RollMessage["privacy"])} aria-label="Show to">
                <option value="public">Everyone</option>
                <option value="gm">GM only</option>
                <option value="self">Only me</option>
              </select>
            </label>
            {PRIVACY_NOTE[privacy] && <p className="small warn">{PRIVACY_NOTE[privacy]}</p>}
          </>
        )}

        {done && (
          <>
            <RollOutcomeView key={version} done={done} />
            <ChangeRoll
              key={`change-${version}`}
              done={done}
              roller={roller}
              open={changing}
              onOpen={setChanging}
              onChanged={(d) => {
                setDone(d);
                setVersion((n) => n + 1);
              }}
            />
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function RollLogView() {
  const log = useRollLog();
  const entries = log.list();
  if (entries.length === 0) return <p className="small">No rolls yet this session.</p>;
  return (
    <ul className="roll-log">
      {entries.map((m) => (
        <li key={m.id} className={m.crit ? "crit" : m.miss ? "miss" : ""}>
          <div>
            <strong>{m.character}</strong>: {m.label} <strong>{m.total}</strong>
            {m.privacy !== "public" && <span className="badge pending">{m.privacy === "gm" ? "GM only" : "Only me"}</span>}
          </div>
          <details>
            <summary className="small">{m.summary}</summary>
            <ul className="small">
              {m.detail.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  );
}
