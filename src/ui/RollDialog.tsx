import { useMemo, useState } from "react";
import { describe, optionsFor, performRoll, toMessage, type RollKind, type RollOutcome, type RollRequest } from "../app/rolls";
import type { Character } from "../rules/persistence/character";
import type { Sheet, SheetAction } from "../rules/derive";
import { checkUse, isOffTurn, payUse, startCombat } from "../rules/play";
import { getContent } from "../data/content";
import type { RollMessage } from "../platform/types";
import { signed } from "./common";
import { useLibrary } from "./LibraryContext";
import { usePlatform } from "./PlatformContext";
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
}

const PRIVACY_KEY = "nimble-bear:roll-privacy";
const loadPrivacy = (): RollMessage["privacy"] => {
  try {
    const v = localStorage.getItem(PRIVACY_KEY);
    return v === "gm" || v === "self" ? v : "public";
  } catch {
    return "public";
  }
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
  const [advantage, setAdvantage] = useState(target.baseAdvantage ?? 0);
  const [toggles, setToggles] = useState<string[]>([]);
  const [privacy, setPrivacy] = useState<RollMessage["privacy"]>(loadPrivacy);
  const [outcome, setOutcome] = useState<RollOutcome | null>(null);
  const [request, setRequest] = useState<RollRequest | null>(null);
  const [confirming, setConfirming] = useState(false);
  const primarySides = target.kind === "attack" && target.action?.roll && !target.action.roll.dice.groups[0]?.tens ? target.action.roll.dice.groups[0]?.sides : undefined;
  const [primaryValue, setPrimaryValue] = useState(primarySides ?? 1);
  const [primaryAdjust, setPrimaryAdjust] = useState(0);
  const [adjacent, setAdjacent] = useState(false);
  const [rolling, setRolling] = useState(false);
  const tray = useDiceTray();
  const offTurn = isOffTurn(character);

  const options = useMemo(
    () => optionsFor(sheet, target.kind, { skill: target.skill, stat: target.stat, group: target.group, action: target.action?.id }, character.play.uses, offTurn),
    [sheet, target, character.play.uses, offTurn],
  );
  const costed = target.action && (target.action.actions !== undefined || target.manaCost !== undefined || target.action.manaCost !== undefined || target.action.resourceCost || target.action.limit);
  const check = target.action ? checkUse(character, sheet, target.action, { mana: target.manaCost, creature: target.creature }) : { ok: true, problems: [], rushed: 0 };
  const rushed = check.rushed;
  // Nothing to roll (Windstep, Twist the Blade…): just pay the cost.
  const useOnly = target.kind === "plain" && !target.action?.roll;
  const cost = target.action ? costText(sheet, target.action, target.manaCost) : "";

  const use = () => {
    if (!check.ok && !confirming) {
      setConfirming(true);
      return;
    }
    if (target.action && costed) library.update(character.id, (d) => payUse(d, sheet, target.action as SheetAction, { mana: target.manaCost, creature: target.creature }), target.label);
    onClose();
  };

  const share = async (req: RollRequest, out: RollOutcome) => {
    const m = toMessage(library.newId(), character.name, await platform.getPlayerName().catch(() => "Player"), req, out, privacy, new Date().toISOString());
    log.add(m);
    void platform.sendRoll(m);
  };

  const roll = async () => {
    if (!check.ok && !confirming) {
      setConfirming(true);
      return;
    }
    const req: RollRequest = { kind: target.kind, label: target.label, action: target.action, modifier: target.modifier, skill: target.skill, stat: target.stat, advantage: advantage - (adjacent ? 1 : 0), rushed, toggles, options, ...(primarySides ? { primaryValue, primaryAdjust } : {}) };
    setRolling(true);
    const out = await tray.roll((rng) => performRoll(sheet, req, rng), privacy).finally(() => setRolling(false));
    setRequest(req);
    setOutcome(out);
    try {
      localStorage.setItem(PRIVACY_KEY, privacy);
    } catch {
      /* per-device convenience only */
    }
    // Pay costs and mark limited options used, as one undoable change.
    const inCombat = character.play.combat.active;
    library.update(
      character.id,
      (d) => {
        if (target.action && costed) payUse(d, sheet, target.action, { mana: target.manaCost, creature: target.creature });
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

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={`Roll ${target.label}`} onClick={(e) => e.stopPropagation()}>
        <h2>{target.label}</h2>
        {target.action?.roll && <p className="small">{target.action.roll.formula}{target.action.roll.ignoresArmor ? " · ignores armor" : ""}{!target.action.roll.canCrit && target.action.roll.canMiss ? " · can't crit" : ""}</p>}
        {target.modifier !== undefined && <p className="small">d20 {signed(target.modifier)}</p>}
        {cost && !shown && <p className="small"><strong>Costs:</strong> {cost}</p>}
        {useOnly && target.action?.text && <p className="small">{target.action.text}</p>}

        {useOnly && (
          <>
            {confirming && (
              <ul className="problems">
                {check.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            <div className="row">
              <button type="button" className="primary" onClick={use}>
                {confirming ? "Use anyway" : "Use"}
              </button>
              <button type="button" onClick={onClose}>
                Cancel
              </button>
            </div>
          </>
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
            {rushed > 0 && <p className="small">Rushed Attack: disadvantage {rushed} (Core Rules p.14).</p>}
            {target.kind === "attack" && (target.group === "ranged" || !!target.action?.range) && (
              <label className="option compact">
                <input type="checkbox" checked={adjacent} onChange={(e) => setAdjacent(e.target.checked)} />
                <span>An enemy is adjacent to me (Range attacks have disadvantage, Core Rules p.10)</span>
              </label>
            )}
            {offTurn && <p className="small">On another creature's turn: 1/turn abilities can be used again (Core Rules p.13).</p>}
            {sheet.dying && target.kind === "attack" && <p className="banner error">While Dying, attacking causes 1 Wound unless you succeed on a DC 10 STR save (Core Rules p.9).</p>}
            {options.length > 0 && (
              <fieldset className="choice">
                <legend>Bonuses</legend>
                {options.map((v) => {
                  const spent = v.max !== null && v.used >= v.max;
                  const situation = typeof v.option.when === "object" ? v.option.when.situation : "";
                  return (
                    <label key={v.option.id} className="option compact">
                      {v.how === "toggle" ? (
                        <input type="checkbox" disabled={spent} checked={toggles.includes(v.option.id)} onChange={() => setToggles((t) => (t.includes(v.option.id) ? t.filter((x) => x !== v.option.id) : [...t, v.option.id]))} />
                      ) : (
                        <span className={`badge ${v.how === "auto" ? "pass" : "pending"}`}>{v.how === "auto" ? (v.onCrit ? "on crit" : "auto") : "by hand"}</span>
                      )}
                      <span>
                        <strong>{v.option.label}</strong> <span className="small">{situation}</span>
                        {v.max !== null && <span className="small"> ({v.used}/{v.max} used)</span>}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            )}
            {primarySides && options.some((v) => v.option.change === "setPrimary" && toggles.includes(v.option.id)) && (
              <label className="row">
                <span>Set the Primary Die to</span>
                <input type="number" min={1} max={primarySides} value={primaryValue} onChange={(e) => setPrimaryValue(Math.min(primarySides, Math.max(1, Number(e.target.value) || 1)))} aria-label="Set the Primary Die to" />
                <span className="small">{primaryValue === primarySides ? "(max: a crit)" : primaryValue === 1 ? "(1: a miss)" : `of ${primarySides}`}. Used only if the roll qualifies; otherwise the use isn't spent.</span>
              </label>
            )}
            {primarySides && (
              <div className="row">
                <span>Primary Die</span>
                <button type="button" aria-label="Lower the Primary Die by 1 more" onClick={() => setPrimaryAdjust((a) => a - 1)}>
                  −
                </button>
                <strong className="counter" aria-live="polite">{primaryAdjust === 0 ? "no change" : signed(primaryAdjust)}</strong>
                <button type="button" aria-label="Raise the Primary Die by 1 more" onClick={() => setPrimaryAdjust((a) => a + 1)}>
                  +
                </button>
                <span className="small">e.g. Sunder Armor +2, a Futuresight Die. Kept between 1 and max; 1 misses, max crits.</span>
              </div>
            )}
            <label className="field">
              Show to
              <select value={privacy} onChange={(e) => setPrivacy(e.target.value as RollMessage["privacy"])}>
                <option value="public">Everyone</option>
                <option value="gm">GM only</option>
                <option value="self">Only me</option>
              </select>
            </label>
            {privacy === "gm" && <p className="small">GM-only rolls are hidden by every player's sheet, but aren't secret from someone inspecting network traffic.</p>}
            <DiceTraySwitch tray={tray} crits={target.kind === "attack"} />
            {confirming && (
              <ul className="problems">
                {check.problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            <div className="row">
              <button type="button" className="primary" disabled={rolling} onClick={() => void roll()}>
                {rolling ? "Rolling…" : confirming ? "Roll anyway" : "Roll"}
              </button>
              <button type="button" onClick={onClose}>
                Cancel
              </button>
            </div>
          </>
        )}

        {shown && (
          <div className="roll-result" aria-live="polite">
            <p className={`total ${shown.crit ? "crit" : ""} ${shown.miss ? "miss" : ""}`}>
              {shown.total}
              {shown.miss ? " · miss" : shown.crit ? (outcome?.kind === "d20" ? " · natural 20" : " · crit!") : ""}
            </p>
            <ul className="small">
              {shown.detail.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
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
