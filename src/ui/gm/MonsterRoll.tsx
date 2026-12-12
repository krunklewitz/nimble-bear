// Roll buttons for dice in monster ability text, and the dialog that rolls them.
// Lab Phase D (2026-12-10, DESIGN.md §12): in the tracker one tap rolls at once (one attack, the monster's
// advantage stepper, the remembered "Show to"), and the result slides up from the bottom (RollSheetHost);
// Options opens the dialog. The Monsters tab (planning) keeps the dialog.
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { describeMinionRoll, describeMonsterRoll, rollMinions, rollMonster, splitDice, withBloodied, type BloodiedDice, type DiceMention, type MonsterRollInput, type MonsterRollOne } from "../../rules/monsterRolls";
import type { RollMessage } from "../../platform/types";
import { useLibrary } from "../LibraryContext";
import { usePlatform } from "../PlatformContext";
import { announce, rollAnnouncement } from "../announce";
import { UNKNOWN_CREATURE } from "../../app/reveals";
import { DiceRoll, shownDice, type ShownDie } from "../DiceRoll";
import { DiceTraySwitch, MONSTER_DICE_KEY, useDiceTray } from "../DiceTray";
import { monsterPrivacy } from "../prefs";
import { useRollLog } from "../RollContext";

/** Monster rolls start as GM only every time (Lab, user request 2026-12-10); no longer remembered. */

interface Target {
  who: string;
  /** The name players know it by; rolls shown to everyone use it (unset: "Unknown creature"). */
  shownAs?: string;
  ability: string;
  dice: DiceMention;
  minion: boolean;
  /** The monster's own miss/crit rules ("Your attacks miss on 8"), shown as a reminder. */
  rules: string[];
  /** The dice as printed, when Bloodied changed them: Options can roll these instead (Lab Phase E, DESIGN.md §12). */
  printed?: DiceMention;
}

type Shown = { summary: string; detail: string[]; total: number; crit: boolean; miss: boolean; count: number; dice: ShownDie[] };

/** What a roll uses besides its dice: set in the dialog, or from the text and stepper for one tap. */
interface RollSettings {
  times: number;
  attack: boolean;
  canMiss: boolean;
  canCrit: boolean;
  vicious: boolean;
  advantage: number;
}

/** The text's own settings: an attack can miss and crit unless it says otherwise. */
const settingsFor = (d: DiceMention, times: number, advantage: number): RollSettings => ({ times, attack: d.attack, canCrit: d.attack ? d.canCrit : true, canMiss: d.attack ? d.canMiss : true, vicious: d.vicious, advantage });

const isTens = (d: DiceMention) => d.spec.groups[0]?.tens === true;
// Minions roll one die each, ignoring 1s, and several on one target roll together (GMG p.6).
// Not their area or on-death damage (Elemental Fireling's Explode): that's plain dice.
const isMinionRoll = (t: Target) => t.minion && !isTens(t.dice) && t.dice.attack;
const labelOf = (t: Target) => `${t.ability ? `${t.ability.replace(/^[•\s]+/, "")} ` : ""}${t.dice.text}`;

/** Rolls a monster's dice (thrown in the 3D tray when it's on), logs it and sends it to the room. */
function useMonsterRoller() {
  const { library } = useLibrary();
  const { platform } = usePlatform();
  const log = useRollLog();
  // No 3D dice for monsters unless turned on in the Options dialog (its own switch, Lab 2026-12-10).
  // The default comes from Settings; Options changes it for this roll only.
  const tray = useDiceTray(MONSTER_DICE_KEY, false, false);
  const roll = async (target: Target, s: RollSettings, privacy: RollMessage["privacy"]): Promise<Shown> => {
    const d = target.dice;
    const tens = isTens(d);
    const label = labelOf(target);
    let result: Shown;
    if (isMinionRoll(target)) {
      const r = await tray.roll((rng) => rollMinions(d.spec, s.times, rng), privacy, label);
      result = { ...describeMinionRoll(d.spec, r), count: 1, dice: shownDice(r.dice) };
    } else {
      // Advantage only changes attack rolls (an extra die, drop the lowest; Core p.9), and
      // d44/d66/d88 (roll 1 extra, drop the lowest; GMG PDF 14, printed 26).
      const input: MonsterRollInput = { spec: d.spec, times: s.times, attack: s.attack && !tens, canMiss: s.canMiss, canCrit: s.canCrit, vicious: s.vicious, advantage: s.attack || tens ? s.advantage : 0 };
      const rolls: MonsterRollOne[] = await tray.roll((rng) => rollMonster(input, rng), privacy, label);
      result = { ...describeMonsterRoll(input, rolls), count: rolls.length, dice: shownDice(rolls.flatMap((x) => x.dice)) };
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
    // Players see the name they know it by: a monster whose name isn't revealed is "Unknown creature" (user
    // request 2026-12-11). The GM's own log keeps the real name.
    void platform.sendRoll(privacy === "public" ? { ...m, character: target.shownAs ?? UNKNOWN_CREATURE } : m).catch(() => void platform.notify("This roll couldn't be shared with the table.", "WARNING").catch(() => undefined));
    announce(rollAnnouncement(m));
    return result;
  };
  return { roll, tray };
}

/** In the tracker: one tap rolls (RollSheetHost). Absent (the Monsters tab): a tap opens the dialog. */
const RollSheetContext = createContext<((target: Target, advantage: number) => void) | null>(null);
/** The open monster's advantage stepper: + advantage, − disadvantage (Core p.13, cumulative). */
export const FightAdvantageContext = createContext(0);

interface Sheet {
  target: Target;
  advantage: number;
  shown: Shown | null;
  /** Counts rolls, so a Roll again with the same total still reads as new. */
  n: number;
}

/** Holds the roll result sheet for the tracker; dice buttons inside it roll with one tap. */
export function RollSheetHost({ children }: { children: ReactNode }) {
  const { roll } = useMonsterRoller();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [privacy, setPrivacy] = useState<RollMessage["privacy"]>(monsterPrivacy);
  const [options, setOptions] = useState<{ target: Target; advantage: number } | null>(null);
  const run = useCallback(
    (target: Target, advantage: number) => {
      // One tap is one attack, even for "Slice (3×)": each can miss or crit on its own (decided 2026-12-09).
      setSheet((old) => ({ target, advantage, shown: null, n: (old?.n ?? 0) + 1 }));
      void roll(target, settingsFor(target.dice, 1, advantage), privacy).then(
        (shown) => setSheet((cur) => (cur && cur.target === target ? { ...cur, shown } : cur)),
        () => setSheet(null),
      );
    },
    // roll reads only contexts that don't change during a fight; privacy is what matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [privacy],
  );
  return (
    <RollSheetContext.Provider value={run}>
      {children}
      {sheet &&
        createPortal(
          <section className="roll-sheet" role="region" aria-label="Roll result">
            <div className="roll-sheet-head">
              <strong>
                {sheet.target.who}: {labelOf(sheet.target)}
              </strong>
              <button
                type="button"
                className="mini"
                aria-label="Close the roll"
                onClick={() => {
                  setSheet(null);
                  setPrivacy(monsterPrivacy());
                }}
              >
                ✕
              </button>
            </div>
            {sheet.shown ? (
              <div className="roll-result" key={sheet.n}>
                <DiceRoll dice={sheet.shown.dice} />
                <p className={`total pop ${sheet.shown.crit ? "crit" : ""} ${sheet.shown.miss ? "miss" : ""}`}>
                  {sheet.shown.total}
                  {sheet.shown.count === 1 && (sheet.shown.miss ? " · miss" : sheet.shown.crit ? " · crit!" : "")}
                </p>
                <ul className="small">
                  {sheet.shown.detail.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                  {sheet.target.dice.repeat > 1 && <li>One of {sheet.target.dice.repeat} attacks: tap again for the next.</li>}
                </ul>
                {sheet.target.rules.length > 0 && (
                  <p className="small">
                    <strong>Not applied:</strong> {sheet.target.rules.join("; ")}
                  </p>
                )}
              </div>
            ) : (
              <p className="small">Rolling…</p>
            )}
            <div className="row">
              <button type="button" className="primary" disabled={!sheet.shown} onClick={() => run(sheet.target, sheet.advantage)}>
                Roll again
              </button>
              <button
                type="button"
                onClick={() => {
                  setOptions({ target: sheet.target, advantage: sheet.advantage });
                  setSheet(null);
                  // Closing the sheet puts Show to back to the default, as ✕ does (audit 2026-12-11): otherwise the
                  // next one-tap roll would go out with the old choice while the dialog showed the default.
                  setPrivacy(monsterPrivacy());
                }}
              >
                Options
              </button>
              <label className="roll-sheet-privacy">
                <span className="field-label">Show to</span>
                <select aria-label="Show to" value={privacy} onChange={(e) => setPrivacy(e.target.value as RollMessage["privacy"])}>
                  <option value="gm">GM only</option>
                  <option value="public">Everyone</option>
                  <option value="self">Only me</option>
                </select>
              </label>
            </div>
          </section>,
          document.body,
        )}
      {options && createPortal(<MonsterRollDialog target={options.target} initial={settingsFor(options.target.dice, 1, options.advantage)} onClose={() => setOptions(null)} />, document.body)}
    </RollSheetContext.Provider>
  );
}

/**
 * Ability text with a roll button on each dice expression ("2d6+2"). The text stays as printed.
 * `rules`: the monster's own miss/crit rules (ownRollRules), shown in the dialog as a reminder.
 * `bloodied`: a Bloodied change to its damage dice (bloodiedDice): the buttons roll the new dice.
 */
export function AbilityText({ text, who, shownAs, ability, minion = false, rules = [], bloodied }: { text: string; who: string; shownAs?: string; ability: string; minion?: boolean; rules?: string[]; bloodied?: BloodiedDice | undefined }) {
  const [target, setTarget] = useState<Target | null>(null);
  const rollNow = useContext(RollSheetContext);
  const advantage = useContext(FightAdvantageContext);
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
              <button key={i} type="button" className={`dice-roll ${changed ? "bloodied" : ""}`} title={`Roll ${d.repeat > 1 ? `${d.repeat}× ` : ""}${d.text}${changed ? ` (Bloodied; printed ${p.text})` : ""}`} aria-label={`Roll ${d.text} for ${ability || who}`} onClick={() => {
                const t: Target = { who, ...(shownAs ? { shownAs } : {}), ability, dice: d, minion, rules, ...(changed ? { printed: p } : {}) };
                if (rollNow) rollNow(t, advantage);
                else setTarget(t);
              }}>
                🎲 {d.text}
                {/* One tap is one attack; the button reminds how many the text gives (decided 2026-12-09). */}
                {rollNow && d.repeat > 1 && <span className="repeat"> ×{d.repeat}</span>}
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

function MonsterRollDialog({ target, initial, onClose }: { target: Target; initial?: RollSettings; onClose: () => void }) {
  const { roll: rollDice, tray } = useMonsterRoller();
  const d = target.dice;
  const start = initial ?? settingsFor(d, d.repeat, 0);
  const [times, setTimes] = useState(start.times);
  const [attack, setAttack] = useState(start.attack);
  const [canCrit, setCanCrit] = useState(start.canCrit);
  const [canMiss, setCanMiss] = useState(start.canMiss);
  const [vicious, setVicious] = useState(start.vicious);
  const [advantage, setAdvantage] = useState(start.advantage);
  const [privacy, setPrivacy] = useState<RollMessage["privacy"]>(monsterPrivacy);
  const [shown, setShown] = useState<Shown | null>(null);
  const [rolling, setRolling] = useState(false);
  const [printed, setPrinted] = useState(false);
  const tens = isTens(d);
  const minion = isMinionRoll(target);
  const label = labelOf(target);

  const roll = async () => {
    setRolling(true);
    try {
      setShown(await rollDice(printed && target.printed ? { ...target, dice: target.printed } : target, { times, attack, canMiss, canCrit, vicious, advantage }, privacy));
    } finally {
      setRolling(false);
    }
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
            {target.printed && (
              <label className="option compact">
                <input type="checkbox" checked={printed} onChange={(e) => setPrinted(e.target.checked)} />
                <span>
                  Printed dice: {target.printed.text} instead of the Bloodied {d.text}
                </span>
              </label>
            )}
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
          <div className="roll-result">
            <DiceRoll dice={shown.dice} />
            <p className={`total pop ${shown.crit ? "crit" : ""} ${shown.miss ? "miss" : ""}`}>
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
