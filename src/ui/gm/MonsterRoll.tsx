// Roll buttons for dice in monster ability text, and the dialog that rolls them.
import { useState } from "react";
import { createPortal } from "react-dom";
import { describeMinionRoll, describeMonsterRoll, rollMinions, rollMonster, splitDice, withBloodied, type BloodiedDice, type DiceMention, type MonsterRollInput, type MonsterRollOne } from "../../rules/monsterRolls";
import type { RollMessage } from "../../platform/types";
import { useLibrary } from "../LibraryContext";
import { usePlatform } from "../PlatformContext";
import { DiceTraySwitch, useDiceTray } from "../DiceTray";
import { useRollLog } from "../RollContext";

const PRIVACY_KEY = "nimble-bear-lab:gm-roll-privacy";
const loadPrivacy = (): RollMessage["privacy"] => {
  try {
    const v = localStorage.getItem(PRIVACY_KEY);
    return v === "public" || v === "self" ? v : "gm";
  } catch {
    return "gm";
  }
};

interface Target {
  who: string;
  ability: string;
  dice: DiceMention;
  minion: boolean;
  /** The monster's own miss/crit rules ("Your attacks miss on 8"), shown as a reminder. */
  rules: string[];
}

type Shown = { summary: string; detail: string[]; total: number; crit: boolean; miss: boolean; count: number };

/**
 * Ability text with a roll button on each dice expression ("2d6+2"). The text stays as printed.
 * `rules`: the monster's own miss/crit rules (ownRollRules), shown in the dialog as a reminder.
 * `bloodied`: a Bloodied change to its damage dice (bloodiedDice): the buttons roll the new dice.
 */
export function AbilityText({ text, who, ability, minion = false, rules = [], bloodied }: { text: string; who: string; ability: string; minion?: boolean; rules?: string[]; bloodied?: BloodiedDice | undefined }) {
  const [target, setTarget] = useState<Target | null>(null);
  return (
    <>
      {splitDice(text, ability).map((p, i) =>
        typeof p === "string" ? (
          <span key={i}>{p}</span>
        ) : (
          (() => {
            const d = bloodied ? withBloodied(p, bloodied) : p;
            const changed = d.text !== p.text;
            return (
              <button key={i} type="button" className={`dice-roll ${changed ? "bloodied" : ""}`} title={`Roll ${d.repeat > 1 ? `${d.repeat}× ` : ""}${d.text}${changed ? ` (Bloodied; printed ${p.text})` : ""}`} aria-label={`Roll ${d.text} for ${ability || who}`} onClick={() => setTarget({ who, ability, dice: d, minion, rules })}>
                🎲 {d.text}
                {changed && <span className="small"> (Bloodied)</span>}
              </button>
            );
          })()
        ),
      )}
      {/* On <body>: the text sits in a paragraph inside a collapsible card. */}
      {target && createPortal(<MonsterRollDialog target={target} onClose={() => setTarget(null)} />, document.body)}
    </>
  );
}

function MonsterRollDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const { library } = useLibrary();
  const { platform } = usePlatform();
  const log = useRollLog();
  const d = target.dice;
  const [times, setTimes] = useState(d.repeat);
  const [attack, setAttack] = useState(d.attack);
  const [canCrit, setCanCrit] = useState(d.attack ? d.canCrit : true);
  const [canMiss, setCanMiss] = useState(d.attack ? d.canMiss : true);
  const [vicious, setVicious] = useState(d.vicious);
  const [advantage, setAdvantage] = useState(0);
  const [privacy, setPrivacy] = useState<RollMessage["privacy"]>(loadPrivacy);
  const [shown, setShown] = useState<Shown | null>(null);
  const [rolling, setRolling] = useState(false);
  const tray = useDiceTray();
  const tens = d.spec.groups[0]?.tens === true;
  // Minions roll one die each, ignoring 1s, and several on one target roll together (GMG p.6).
  // Not their area or on-death damage (Elemental Fireling's Explode): that's plain dice.
  const minion = target.minion && !tens && d.attack;
  const label = `${target.ability ? `${target.ability.replace(/^[•\s]+/, "")} ` : ""}${d.text}`;

  const roll = async () => {
    let result: Shown;
    setRolling(true);
    try {
      if (minion) {
        const r = await tray.roll((rng) => rollMinions(d.spec, times, rng), privacy, label);
        result = { ...describeMinionRoll(d.spec, r), count: 1 };
      } else {
        // Advantage only changes attack rolls (an extra die, drop the lowest; Core p.9), and
        // d44/d66/d88 (roll 1 extra, drop the lowest; GMG PDF 14, printed 26).
        const input: MonsterRollInput = { spec: d.spec, times, attack: attack && !tens, canMiss, canCrit, vicious, advantage: attack || tens ? advantage : 0 };
        const rolls: MonsterRollOne[] = await tray.roll((rng) => rollMonster(input, rng), privacy, label);
        result = { ...describeMonsterRoll(input, rolls), count: rolls.length };
      }
    } finally {
      setRolling(false);
    }
    setShown(result);
    try {
      localStorage.setItem(PRIVACY_KEY, privacy);
    } catch {
      /* per-device convenience only */
    }
    const m: RollMessage = {
      v: 1,
      id: library.newId(),
      character: target.who,
      player: await platform.getPlayerName().catch(() => "GM"),
      label,
      summary: result.summary,
      total: result.total,
      detail: result.detail,
      crit: result.crit,
      miss: result.miss,
      privacy,
      at: new Date().toISOString(),
    };
    log.add(m);
    void platform.sendRoll(m);
  };

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={`Roll ${label}`} onClick={(e) => e.stopPropagation()}>
        <h2>
          {target.who}: {label}
        </h2>
        {!shown && (
          <>
            {minion && <p className="small">Minions: one die each, can't crit, a 1 misses, no advantage. Minions attacking the same target roll together and add up their dice (GMG p.6).</p>}
            <div className="row">
              <label className="field compact">
                {minion ? "Minions attacking this target" : "Times"}
                <input type="number" min={1} max={10} value={times} onChange={(e) => setTimes(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} />
              </label>
              {d.repeat > 1 && <span className="small">The text says {d.repeat}×.</span>}
            </div>
            {!tens && !minion && (
              <label className="option compact">
                <input type="checkbox" checked={attack} onChange={(e) => setAttack(e.target.checked)} />
                <span>Attack roll: a 1 on the first die misses, its max is a crit (Core Rules p.14). Off for area attacks, saves and other plain damage.</span>
              </label>
            )}
            {tens && <p className="small">d{d.spec.groups[0]?.sides}{d.spec.groups[0]?.sides}: tens and ones, no miss or crit. Advantage rolls 1 extra die and drops the lowest (GMG p.26).</p>}
            {target.rules.length > 0 && (
              <div className="small">
                <strong>Reminder, not applied to the roll:</strong>
                <ul>
                  {target.rules.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {attack && !tens && !minion && (
              <div className="row">
                <label className="option compact">
                  <input type="checkbox" checked={!canMiss} onChange={(e) => setCanMiss(!e.target.checked)} />
                  <span>Can't miss</span>
                </label>
                <label className="option compact">
                  <input type="checkbox" checked={!canCrit} onChange={(e) => setCanCrit(!e.target.checked)} />
                  <span>Can't crit</span>
                </label>
                <label className="option compact">
                  <input type="checkbox" checked={vicious} onChange={(e) => setVicious(e.target.checked)} />
                  <span>Vicious</span>
                </label>
              </div>
            )}
            {(attack || tens) && !minion && (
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
            <label className="field">
              Show to
              <select value={privacy} onChange={(e) => setPrivacy(e.target.value as RollMessage["privacy"])}>
                <option value="gm">GM only</option>
                <option value="public">Everyone</option>
                <option value="self">Only me</option>
              </select>
            </label>
            <DiceTraySwitch tray={tray} />
            <div className="row">
              <button type="button" className="primary" disabled={rolling} onClick={() => void roll()}>
                {rolling ? "Rolling…" : "Roll"}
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
              {shown.count === 1 && (shown.miss ? " · miss" : shown.crit ? " · crit!" : "")}
            </p>
            <ul className="small">
              {shown.detail.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="row">
              <button type="button" className="primary" onClick={onClose}>
                Done
              </button>
              <button type="button" onClick={() => setShown(null)}>
                Roll again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
