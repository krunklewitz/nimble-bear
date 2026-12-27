import { useState } from "react";
import { canChange, describe, isClassOption, optionTitle, readExtra, toggleOption, type OptionView, type RollKind } from "../app/rolls";
import type { Character } from "../rules/persistence/character";
import type { Sheet, SheetAction } from "../rules/derive";
import { evalNumber } from "../rules/formula";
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
  /** A melee weapon thrown: it counts as Ranged (Core 3.2 PDF 18, p.34 "Thrown"). Chosen on the card ("Roll: Thrown"). */
  thrown?: boolean | undefined;
  creature?: string | undefined;
  /** Extra mana for upcasting. */
  manaCost?: number | undefined;
  /** Options ticked when the window opens (a reaction card that opens this roll: Opportunistic Snark). */
  preset?: string[] | undefined;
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

/** The roll window every hero roll goes through: advantage, bonuses, the Primary Die, what to spend, who sees it. */
export function RollDialog({ target, character, sheet, onClose }: { target: RollTarget; character: Character; sheet: Sheet; onClose: () => void }) {
  const thrown = target.thrown === true;
  const { options, check, ownAdvantage, spendAny, spendFrom, useOnly, primarySides } = rollSetup(sheet, character, target, thrown);
  const roller = useHeroRoller(character, sheet);
  const { tray } = roller;
  const [advantage, setAdvantage] = useState(ownAdvantage);
  const [toggles, setToggles] = useState<string[]>(() => (target.preset ?? []).filter((id) => options.some((v) => v.option.id === id)));
  // Every roll starts shown to everyone. "Show to" used to be remembered, so one hidden roll hid
  // all of a player's later rolls from the GM without them noticing (first session, v0.8.6).
  const [privacy, setPrivacy] = useState<RollMessage["privacy"]>("public");
  const [done, setDone] = useState<HeroRollDone | null>(null);
  // A check whose total is also damage (Stompy: LVL + the Influence check).
  const damagePlus = target.kind === "check" ? target.action?.opens?.damagePlus : undefined;
  const checkDamage = (() => {
    if (!done || damagePlus === undefined || done.out.kind !== "d20") return undefined;
    const plus = evalNumber(damagePlus, sheet.scope);
    const total = done.out.floorTo ?? done.out.result.total;
    return { plus, total, sum: Math.max(0, plus + total) };
  })();
  const [primaryValue, setPrimaryValue] = useState(primarySides ?? 1);
  const [primaryAdjust, setPrimaryAdjust] = useState(0);
  const [rolling, setRolling] = useState(false);
  const [units, setUnits] = useState<Record<string, number>>({});
  const [amount, setAmount] = useState(1);
  const [picked, setPicked] = useState<number[]>([]);
  const [extra, setExtra] = useState("");
  const [changing, setChanging] = useState(false);
  const [version, setVersion] = useState(0);
  const added = readExtra(extra);

  const listed = options.filter((v) => v.how !== "reminder" && !v.option.after && !v.option.withOptions?.some((id) => !toggles.includes(id)));
  const steppers = !spendAny && !target.action?.gainDice;
  const optionRow = (v: OptionView) => (
    <label key={v.option.id} className="option compact">
      {v.how === "toggle" ? <input type="checkbox" checked={toggles.includes(v.option.id)} onChange={() => toggle(v)} /> : <span className="badge pass">{v.onCrit ? "on crit" : "auto"}</span>}
      <strong>{optionTitle(v.option)}</strong>
      {v.max !== null && <UsesNote used={v.used} max={v.max} />}
      {v.spends && v.how === "toggle" && (
        <span className={`small${v.spends.left <= 0 ? " warn" : ""}`}>
          {v.spends.name}: {v.spends.left} left
        </span>
      )}
      {toggles.includes(v.option.id) && <UnitsInput v={v} units={units} onUnits={(id, n) => setUnits((u) => ({ ...u, [id]: n }))} />}
    </label>
  );
  const optionGroup = (title: string, list: OptionView[]) =>
    list.length > 0 && (
      <section className="roll-group" aria-label={title}>
        <h3 className="roll-group-head">{title}</h3>
        {list.map(optionRow)}
      </section>
    );

  const toggle = (v: OptionView) => setToggles((t) => toggleOption(t, v, options));
  const use = () => {
    roller.use(target);
    onClose();
  };
  const roll = async () => {
    setRolling(true);
    try {
      setDone(await roller.roll(target, { advantage, toggles, units, thrown, privacy, primaryValue, primaryAdjust, amount, picked, extra: added ?? undefined }));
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
            {(target.action?.limit?.used ?? 0) > 0 && (
              <button
                type="button"
                className="mini"
                onClick={() => {
                  roller.giveBack(target);
                  onClose();
                }}
              >
                Give back a use
              </button>
            )}
          </div>
        )}

        {/* An ability used by rolling a check (Stompy): the same warnings and give-back as a plain Use. */}
        {!done && !useOnly && target.kind === "check" && (target.action?.limit?.used ?? 0) > 0 && (
          <button
            type="button"
            className="mini"
            onClick={() => {
              roller.giveBack(target);
              onClose();
            }}
          >
            Give back a use
          </button>
        )}
        {!done && target.kind === "initiative" && sheet.hooks.filter((h) => h.on === "initiative").map((h) => (
          <p key={h.text} className="small note">
            {h.text}
          </p>
        ))}
        {!done && check.problems.length > 0 && (useOnly || target.kind === "check" || target.action?.needs || target.action?.gainDice) && <p className="small warn">{check.problems.join(" ")}</p>}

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
            {optionGroup("Class Abilities", listed.filter((v) => isClassOption(v.option)))}
            {optionGroup("Other Abilities", listed.filter((v) => !isClassOption(v.option)))}
            {(steppers || primarySides) && (
              <section className="roll-group" aria-label="Roll Modifiers">
                <h3 className="roll-group-head">Roll Modifiers</h3>
                <div className="roll-mods">
                  {steppers && (
                    <span className="roll-step">
                      <span>Advantage</span>
                      <button type="button" aria-label="Less advantage" onClick={() => setAdvantage((a) => a - 1)}>
                        −
                      </button>
                      <strong aria-live="polite">{advantage === 0 ? "none" : advantage > 0 ? `+${advantage}` : `${advantage}`}</strong>
                      <button type="button" aria-label="More advantage" onClick={() => setAdvantage((a) => a + 1)}>
                        +
                      </button>
                      {advantage < 0 && <span className="small">disadvantage</span>}
                    </span>
                  )}
                  {primarySides && (
                    <span className="roll-step">
                      <span>Primary Die</span>
                      <button type="button" aria-label="Lower the Primary Die by 1 more" onClick={() => setPrimaryAdjust((a) => a - 1)}>
                        −
                      </button>
                      <strong aria-live="polite">{primaryAdjust === 0 ? "+0" : signed(primaryAdjust)}</strong>
                      <button type="button" aria-label="Raise the Primary Die by 1 more" onClick={() => setPrimaryAdjust((a) => a + 1)}>
                        +
                      </button>
                    </span>
                  )}
                  {steppers && <ExtraInput value={extra} onChange={setExtra} />}
                </div>
                {primarySides && options.some((v) => v.option.change === "setPrimary" && !v.option.value && toggles.includes(v.option.id)) && (
                  <label className="row roll-set-primary">
                    <span>Set the Primary Die to</span>
                    <input type="number" min={1} max={primarySides} value={primaryValue} onChange={(e) => setPrimaryValue(Math.min(primarySides, Math.max(1, Number(e.target.value) || 1)))} aria-label="Set the Primary Die to" style={{ width: "4em" }} />
                  </label>
                )}
              </section>
            )}
            {/* Roll, Cancel and Show to on one line (user request 2026-12-17); Show to keeps its label (2026-12-11). */}
            <div className="row roll-foot">
              <button type="button" className="primary" disabled={rolling || added === null || (spendAny !== undefined && (spendFrom?.pool ? picked.length === 0 : amount <= 0))} onClick={() => void roll()}>
                {rolling ? "Rolling…" : spendAny ? "Spend" : "Roll"}
              </button>
              <button type="button" onClick={onClose}>
                Cancel
              </button>
              <DiceTraySwitch tray={tray} />
              <label className="roll-show-to">
                <span className="field-label">Show to</span>
                <select value={privacy} onChange={(e) => setPrivacy(e.target.value as RollMessage["privacy"])} aria-label="Show to">
                  <option value="public">Everyone</option>
                  <option value="gm">GM only</option>
                  <option value="self">Only me</option>
                </select>
              </label>
            </div>
            {PRIVACY_NOTE[privacy] && <p className="small warn">{PRIVACY_NOTE[privacy]}</p>}
          </>
        )}

        {done && (
          <>
            <RollOutcomeView key={version} done={done} />
            {checkDamage !== undefined && (
              <p className="total">
                Damage: {checkDamage.sum} <span className="small">({checkDamage.plus} + the check’s {checkDamage.total})</span>
              </p>
            )}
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
