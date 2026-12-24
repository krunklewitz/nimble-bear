import { useState } from "react";
import { getContent } from "../../data/content";
import { moveSkillPoint, skillMoveProblems, undoLastLevel } from "../../rules/build";
import { fieldRest, safeRest, spendHitDice } from "../../rules/play";
import { cryptoRng } from "../../platform/random";
import { scriptedRng } from "../../rules/dice";
import { useConfirm } from "../Confirm";
import { useDiceTray } from "../DiceTray";
import { useLibrary } from "../LibraryContext";
import type { TabProps } from "./shared";
import { PlayGroup } from "./parts";

const OVERRIDABLE: { path: string; label: string }[] = [
  { path: "defense", label: "Defense" },
  { path: "initiative", label: "Initiative" },
  { path: "maxHp", label: "Max HP" },
  { path: "speed", label: "Speed" },
  { path: "maxWounds", label: "Max Wounds" },
  { path: "maxHitDice", label: "Max Hit Dice" },
  { path: "saveDc", label: "Save DC" },
  { path: "inventorySlots", label: "Inventory slots" },
];

interface Props extends Omit<TabProps, "onRoll"> {
  canLevelUp: boolean;
  onLevelUp: () => void;
  onSnapshots: () => void;
  onCopy: () => Promise<void>;
  onDelete: () => void;
}

/** Hero: level, roll log, notes, table rules and backups (Lab sheet v2; Rest moved to the header). */
export function HeroTab({ sheet, character, update, canLevelUp, onLevelUp, onSnapshots, onCopy, onDelete }: Props) {
  const content = getContent();
  const ask = useConfirm();
  const { library } = useLibrary();
  return (
    <div className="hero-tab">
      <PlayGroup title="Level" note={`level ${sheet.level}`}>
        <div className="row">
          <button type="button" className="primary" disabled={!canLevelUp} onClick={onLevelUp}>
            {canLevelUp ? `Level up to ${sheet.level + 1}` : "Highest level reached"}
          </button>
          <button
            type="button"
            disabled={sheet.level <= 1}
            onClick={async () => {
              if (!(await ask(`Undo level ${sheet.level}? Its choices are removed. A snapshot is taken first, so you can get it back.`, { yes: `Undo level ${sheet.level}` }))) return;
              await library.snapshotBeforeUndoLevel(character.id);
              update(`Undo level ${sheet.level}`, (d) => void undoLastLevel(content, d));
            }}
          >
            Undo last level
          </button>
        </div>
      </PlayGroup>

      <PlayGroup title="Notes" note="saved as you type">
        <textarea rows={5} value={character.play.notes} onChange={(e) => update("Edit notes", (d) => void (d.play.notes = e.target.value))} aria-label="Notes" />
      </PlayGroup>

      <PlayGroup title="Table rules & adjustments" note="only if your GM says so">
        <label className="option compact">
          <input type="checkbox" checked={character.settings.deflect} onChange={() => update("Toggle Deflect!", (d) => void (d.settings.deflect = !d.settings.deflect))} />
          <span>
            <strong>Deflect!</strong> optional rule (Core Rules p.33)
          </span>
        </label>
        <p className="small">Override any number the sheet works out. Leave blank for automatic.</p>
        <div className="override-grid">
            {OVERRIDABLE.map(({ path, label }) => {
              const o = character.overrides[path];
              return (
                <label key={path} className={`override ${sheet.overridden.includes(path) ? "on" : ""}`}>
                  <span className="override-name">
                    {label}
                    {sheet.overridden.includes(path) && <span className="badge pending">overridden</span>}
                  </span>
                    <input
                      type="number"
                      className="small-input"
                      value={typeof o === "number" ? o : ""}
                      placeholder="auto"
                      aria-label={`Override ${label}`}
                      onChange={(e) =>
                        update(`Override ${label}`, (d) => {
                          if (e.target.value === "") d.overrides = Object.fromEntries(Object.entries(d.overrides).filter(([k]) => k !== path));
                          else d.overrides[path] = Number(e.target.value);
                        })
                      }
                    />
                </label>
              );
            })}
        </div>
      </PlayGroup>

      <PlayGroup title="Backups" note="Save file is at the top of the sheet">
        <ul className="backup-list">
          <li>
            <button type="button" onClick={onSnapshots}>
              Snapshots
            </button>
            <span className="small">Earlier copies kept in this browser, to look at or go back to.</span>
          </li>
          <li>
            <button type="button" onClick={() => void onCopy()}>
              Copy as text
            </button>
            <span className="small">Copies the character file to the clipboard. This doesn't replace saving a file.</span>
          </li>
          <li>
            <button type="button" className="danger" onClick={onDelete}>
              Remove from this computer
            </button>
            <span className="small">A snapshot is kept, and your saved files aren't touched.</span>
          </li>
        </ul>
      </PlayGroup>
    </div>
  );
}

/** Rest, opened from the header's Rest button (Lab sheet v2): Field Rest and Safe Rest as before. */
export function RestPanel({ sheet, character, update, onClose }: Omit<TabProps, "onRoll"> & { onClose: () => void }) {
  const [hd, setHd] = useState(1);
  const [note, setNote] = useState("");
  const [move, setMove] = useState({ from: "", to: "" });
  const [moved, setMoved] = useState("");
  // One move for each Safe Rest taken in this window.
  const [canMoveNow, setCanMoveNow] = useState(false);
  const fieldNotes = sheet.hooks.filter((h) => h.on === "fieldRest");
  const safeNotes = sheet.hooks.filter((h) => h.on === "safeRest");
  const canMoveSkill = safeNotes.some((h) => h.handler === "moveSkillPoint");
  const moveProblems = move.from && move.to ? skillMoveProblems(sheet, move.from, move.to) : [];
  const tray = useDiceTray();
  const ask = useConfirm();
  const dead = character.play.wounds >= sheet.wounds.max;
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Rest" onClick={(e) => e.stopPropagation()}>
        <div className="row space">
          <h2>Rest</h2>
          <button type="button" className="link" onClick={onClose}>
            Close
          </button>
        </div>
        {/* Two labelled boxes (sheet v3, layout A): which rest, what it gives, its buttons. */}
        <section className="rest-box" aria-label="Field Rest">
        <h3>
          Field Rest <span className="section-note">Core Rules p.16</span>
        </h3>
        <p className="small">
          Spend Hit Dice to heal, adding STR to each. You have {sheet.hitDice.remaining}/{sheet.hitDice.max} ({sheet.hitDice.die}). <strong>Catch Breath</strong> rolls each die; <strong>Make Camp</strong> (8 hours with food and sleep) takes its max.
        </p>
        <div className="row">
          <label className="small">
            Hit Dice to spend{" "}
            <input type="number" className="small-input" min={0} max={sheet.hitDice.remaining} value={Math.min(hd, sheet.hitDice.remaining)} onChange={(e) => setHd(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <button
            type="button"
            onClick={async () => {
              const spend = Math.min(hd, sheet.hitDice.remaining);
              // Thrown in the 3D tray when it is on (only this player sees them), then applied.
              const faces = spend > 0 ? await tray.roll((rng) => spendHitDice(structuredClone(character), sheet, spend, "roll", rng).rolls, "self") : [];
              let text = "";
              update("Catch Breath", (d) => {
                const r = spendHitDice(d, sheet, spend, "roll", scriptedRng(faces));
                fieldRest(d, sheet);
                text = spend > 0 ? `Rolled ${r.rolls.join(", ")}: healed ${r.healed}.` : "Field Rest taken (no Hit Dice spent).";
              });
              setNote(text);
            }}
          >
            Catch Breath
          </button>
          <button
            type="button"
            onClick={() => {
              const spend = Math.min(hd, sheet.hitDice.remaining);
              let text = "";
              update("Make Camp", (d) => {
                const r = spendHitDice(d, sheet, spend, "max", cryptoRng);
                fieldRest(d, sheet);
                text = spend > 0 ? `Healed ${r.healed}.` : "Field Rest taken (no Hit Dice spent).";
              });
              setNote(text);
            }}
          >
            Make Camp
          </button>
        </div>
        {fieldNotes.map((h) => (
          <p key={h.text} className="small note">
            {h.text}
          </p>
        ))}
        </section>
        <section className="rest-box" aria-label="Safe Rest">
        <h3>
          Safe Rest <span className="section-note">Core Rules p.17</span>
        </h3>
        <p className="small">Full HP, Hit Dice, mana and class resources; heal 1 Wound; temp HP expire.</p>
        <button
          type="button"
          className="primary"
          disabled={dead}
          onClick={async () => {
            if (!(await ask("Take a Safe Rest?", { yes: "Take a Safe Rest" }))) return;
            let healed = false;
            update("Safe Rest", (d) => void (healed = safeRest(d, sheet).woundHealed));
            setNote(`Safe Rest taken${healed ? ", 1 Wound healed" : ""}.`);
            setCanMoveNow(true);
            setMoved("");
          }}
        >
          Safe Rest
        </button>
        {safeNotes.map((h) => (
          <p key={h.text} className="small note">
            {h.text}
          </p>
        ))}
        {canMoveSkill && (
          <div className="row" role="group" aria-label="Move a skill point">
            <select value={move.from} onChange={(e) => {
              setMove({ ...move, from: e.target.value });
              setMoved("");
            }} aria-label="Move from">
              <option value="">From…</option>
              {sheet.skills.filter((s) => s.total >= 0).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.total >= 0 ? "+" : ""}{s.total})
                </option>
              ))}
            </select>
            <select value={move.to} onChange={(e) => {
              setMove({ ...move, to: e.target.value });
              setMoved("");
            }} aria-label="Move to">
              <option value="">To…</option>
              {sheet.skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.total >= 0 ? "+" : ""}{s.total})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!canMoveNow || !move.from || !move.to || moveProblems.length > 0}
              title={canMoveNow ? undefined : "After a Safe Rest"}
              onClick={() => {
                const name = (id: string) => sheet.skills.find((s) => s.id === id)?.name ?? id;
                update(`Move a skill point: ${name(move.from)} to ${name(move.to)}`, (d) => moveSkillPoint(d, move.from, move.to));
                setMoved(`Moved 1 point from ${name(move.from)} to ${name(move.to)}.`);
                setMove({ from: "", to: "" });
                setCanMoveNow(false);
              }}
            >
              Move 1 point
            </button>
          </div>
        )}
        {moveProblems.map((p) => (
          <p key={p} className="small">
            {p}
          </p>
        ))}
        {moved && <p className="small" role="status">{moved}</p>}
        </section>
        {dead && <p className="small">At max Wounds your hero is dead (Core Rules p.9); resting won't bring them back. Lower Wounds by hand if your GM allows it.</p>}
        {note && <p className="small" role="status">{note}</p>}
      </div>
    </div>
  );
}
