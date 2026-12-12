import { useMemo, useState } from "react";
import { describe, optionsFor, performRoll, toMessage, type RollKind, type RollOutcome, type RollRequest } from "../app/rolls";
import type { Character } from "../rules/persistence/character";
import type { Sheet, SheetAction } from "../rules/derive";
import { checkUse, isOffTurn, payUse, startCombat } from "../rules/play";
import { getContent } from "../data/content";
import type { RollMessage } from "../platform/types";
import { signed, UsesNote } from "./common";
import { useLibrary } from "./LibraryContext";
import { usePlatform } from "./PlatformContext";
import { announce, rollAnnouncement } from "./announce";
import { DiceRoll, shownDice } from "./DiceRoll";
import { DiceTraySwitch, useDiceTray } from "./DiceTray";
import { useRollLog } from "./RollContext";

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

export function RollDialog({ target, character, sheet, onClose }: { target: RollTarget; character: Character; sheet: Sheet; onClose: () => void }) {
  const { library } = useLibrary();
  const { platform } = usePlatform();
  const log = useRollLog();
  const offTurn = isOffTurn(character);
  const check = target.action ? checkUse(character, sheet, target.action, { mana: target.manaCost, creature: target.creature }) : { ok: true, problems: [], rushed: 0 };
  const [advantage, setAdvantage] = useState((target.baseAdvantage ?? 0) - check.rushed);
  const [toggles, setToggles] = useState<string[]>([]);
  // Every roll starts shown to everyone. "Show to" used to be remembered, so one hidden roll hid
  // all of a player's later rolls from the GM without them noticing (first session, v0.8.6).
  const [privacy, setPrivacy] = useState<RollMessage["privacy"]>("public");
  const [outcome, setOutcome] = useState<RollOutcome | null>(null);
  const [request, setRequest] = useState<RollRequest | null>(null);
  const primarySides = target.kind === "attack" && target.action?.roll && !target.action.roll.dice.groups[0]?.tens ? target.action.roll.dice.groups[0]?.sides : undefined;
  const [primaryValue, setPrimaryValue] = useState(primarySides ?? 1);
  const [primaryAdjust, setPrimaryAdjust] = useState(0);
  const [rolling, setRolling] = useState(false);
  const tray = useDiceTray();

  const options = useMemo(
    () => optionsFor(sheet, target.kind, { skill: target.skill, stat: target.stat, group: target.group, action: target.action?.id }, character.play.uses, offTurn),
    [sheet, target, character.play.uses, offTurn],
  );
  const costed = target.action && (target.action.actions !== undefined || target.manaCost !== undefined || target.action.manaCost !== undefined || target.action.resourceCost || target.action.limit);
  // Nothing to roll (Windstep, Twist the Blade…): just pay the cost.
  const useOnly = target.kind === "plain" && !target.action?.roll;

  const use = () => {
    if (target.action && costed) library.update(character.id, (d) => payUse(d, sheet, target.action as SheetAction, { mana: target.manaCost, creature: target.creature }), target.label);
    onClose();
  };

  const share = async (req: RollRequest, out: RollOutcome) => {
    const m = toMessage(library.newId(), character.name, await platform.getPlayerName().catch(() => "Player"), req, out, privacy, new Date().toISOString());
    log.add(m);
    void platform.sendRoll(m).catch(() => void platform.notify("This roll couldn't be shared with the table.", "WARNING").catch(() => undefined));
    announce(rollAnnouncement(m));
  };

  const roll = async () => {
    const req: RollRequest = { kind: target.kind, label: target.label, action: target.action, modifier: target.modifier, skill: target.skill, stat: target.stat, advantage, rushed: 0, toggles, options, ...(primarySides ? { primaryValue, primaryAdjust } : {}) };
    setRolling(true);
    const out = await tray.roll((rng) => performRoll(sheet, req, rng), privacy, `${character.name}: ${target.label}`).finally(() => setRolling(false));
    setRequest(req);
    setOutcome(out);
    // Pay costs and mark limited options used, as one undoable change.
    const inCombat = character.play.combat.active;
    library.update(
      character.id,
      (d) => {
        if (target.action && costed) payUse(d, sheet, target.action, { mana: target.manaCost, creature: target.creature });
        target.pay?.(d);
        for (const v of options) {
          // Only what actually applied is used up (a crit for Sneak Attack, a hit for Vicious Opportunist…).
          const used = out.appliedIds.includes(v.option.id);
          const freeOffTurn = offTurn && v.option.limit?.per === "turn";
          // Out of combat there are no turns, so 1/turn and 1/round limits don't apply.
          const noTurns = !inCombat && (v.option.limit?.per === "turn" || v.option.limit?.per === "round");
          if (used && !freeOffTurn && !noTurns && v.max !== null) d.play.uses[v.option.id] = (d.play.uses[v.option.id] ?? 0) + 1;
        }
        if (target.kind === "initiative" && out.kind === "d20") startCombat(d, sheet, getContent().core, out.floorTo ?? out.result.total, out.result.natural);
      },
      target.label,
    );
    await share(req, out);
  };

  const shown = outcome && request ? describe(outcome, request) : null;
  // Choices made after seeing the roll (rerolls), shown with the result instead of before it.
  const reminders = options.filter((v) => v.how === "reminder");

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

        {!shown && !useOnly && (
          <>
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
            {options.filter((v) => v.how !== "reminder").map((v) => {
              return (
                <label key={v.option.id} className="option compact">
                  {v.how === "toggle" ? (
                    <input type="checkbox" checked={toggles.includes(v.option.id)} onChange={() => setToggles((t) => (t.includes(v.option.id) ? t.filter((x) => x !== v.option.id) : [...t, v.option.id]))} />
                  ) : (
                    <span className="badge pass">{v.onCrit ? "on crit" : "auto"}</span>
                  )}
                  <strong>{v.option.label}</strong>
                  {v.max !== null && <UsesNote used={v.used} max={v.max} />}
                </label>
              );
            })}
            {primarySides && options.some((v) => v.option.change === "setPrimary" && toggles.includes(v.option.id)) && (
              <label className="row">
                <span>Set the Primary Die to</span>
                <input type="number" min={1} max={primarySides} value={primaryValue} onChange={(e) => setPrimaryValue(Math.min(primarySides, Math.max(1, Number(e.target.value) || 1)))} aria-label="Set the Primary Die to" style={{ width: "4em" }} />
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
            <div className="row">
              <button type="button" className="primary" disabled={rolling} onClick={() => void roll()}>
                {rolling ? "Rolling…" : "Roll"}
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

        {shown && (
          <div className="roll-result">
            {outcome && <DiceRoll dice={shownDice(outcome.kind === "plain" ? outcome.dice : outcome.result.dice)} />}
            <p className={`total pop ${shown.crit ? "crit" : ""} ${shown.miss ? "miss" : ""}`}>
              {shown.total}
              {shown.miss ? " · miss" : shown.crit ? (outcome?.kind === "d20" ? " · natural 20" : " · crit!") : ""}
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
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          </div>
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
