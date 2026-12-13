// The sheet's Rolls tab (Lab, user request 2026-12-11): simple dice rolls, shared with the table like any other roll,
// and the roll log, which players otherwise only had at the bottom of the Hero tab.
import { useState } from "react";
import { addDie, readSimpleDice, SIMPLE_DIE_SIZES, simpleRoll, simpleRollMessage } from "../../app/simpleRoll";
import type { RollMessage } from "../../platform/types";
import type { Character } from "../../rules/persistence/character";
import { announce, rollAnnouncement } from "../announce";
import { DiceRoll, shownDice, type ShownDie } from "../DiceRoll";
import { DiceTraySwitch, useDiceTray } from "../DiceTray";
import { useLibrary } from "../LibraryContext";
import { usePlatform } from "../PlatformContext";
import { RollLogView } from "../RollDialog";
import { useRollLog } from "../RollContext";
import { PlayGroup } from "./parts";

const PRIVACY_NOTE: Record<RollMessage["privacy"], string | null> = {
  public: null,
  gm: "Only you and the GM will see this roll.",
  self: "Only you will see this roll. The GM won't.",
};

export function RollsTab({ character }: { character: Character }) {
  const { platform } = usePlatform();
  const { library } = useLibrary();
  const log = useRollLog();
  const tray = useDiceTray();
  const [text, setText] = useState("1d20");
  // Every roll starts shown to everyone, as in the roll window (first session, v0.8.6).
  const [privacy, setPrivacy] = useState<RollMessage["privacy"]>("public");
  const [result, setResult] = useState<{ n: number; dice: ShownDie[]; total: number; summary: string } | null>(null);
  const read = readSimpleDice(text);

  const roll = async () => {
    if ("error" in read) return;
    const spec = read.spec;
    const r = await tray.roll((rng) => simpleRoll(spec, rng), privacy, text.trim());
    const m = simpleRollMessage(library.newId(), character.name, await platform.getPlayerName().catch(() => "Player"), r, privacy, new Date().toISOString());
    log.add(m);
    void platform.sendRoll(m).catch(() => void platform.notify("This roll couldn't be shared with the table.", "WARNING").catch(() => undefined));
    announce(rollAnnouncement(m));
    setResult((old) => ({ n: (old?.n ?? 0) + 1, dice: shownDice(r.dice), total: r.total, summary: r.summary }));
  };

  return (
    <>
      <PlayGroup title="Dice" note="tap dice to add them, or type them">
        <div className="row simple-dice" role="group" aria-label="Add a die">
          {SIMPLE_DIE_SIZES.map((s) => (
            <button key={s} type="button" onClick={() => setText((t) => addDie(t, s))}>
              d{s}
            </button>
          ))}
          <button type="button" onClick={() => setText("")}>
            Clear
          </button>
        </div>
        <div className="row">
          <label className="field simple-dice-text">
            Dice
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void roll();
              }}
              placeholder="2d6+3"
              aria-invalid={"error" in read}
            />
          </label>
          <label className="roll-show-to">
            <span className="field-label">Show to</span>
            <select value={privacy} onChange={(e) => setPrivacy(e.target.value as RollMessage["privacy"])} aria-label="Show to">
              <option value="public">Everyone</option>
              <option value="gm">GM only</option>
              <option value="self">Only me</option>
            </select>
          </label>
          <button type="button" className="primary" disabled={"error" in read} onClick={() => void roll()}>
            Roll {"error" in read ? "" : text.trim()}
          </button>
        </div>
        <DiceTraySwitch tray={tray} />
        {"error" in read && text.trim() !== "" && <p className="small warn">{read.error}</p>}
        {PRIVACY_NOTE[privacy] && <p className="small warn">{PRIVACY_NOTE[privacy]}</p>}
        {result && (
          <div className="roll-result" key={result.n}>
            <DiceRoll dice={result.dice} />
            <p className="total pop">{result.total}</p>
            <p className="small">{result.summary}</p>
          </div>
        )}
      </PlayGroup>
      <PlayGroup title="Roll log" note="your rolls and the rolls others share with you this session">
        <RollLogView />
      </PlayGroup>
    </>
  );
}
