import { useState } from "react";
import { getContent } from "../data/content";
import { applyLevelUp, levelChoices, levelUpPlan, rollLevelUpHp, validateLevelUp, type LevelUpInput } from "../rules/build";
import { derive } from "../rules/derive";
import { downloadTextFile } from "../platform/files";
import { ChoicePicker, FeatureCard, signed, type ChoiceOption } from "./common";
import { useDiceTray } from "./DiceTray";
import { useLibrary } from "./LibraryContext";
import { PlayGroup } from "./sheet/parts";

/** Guided level-up (Core Rules p.21). Takes a snapshot first; offers to save a file after. */
export function LevelUpWizard({ id, onDone }: { id: string; onDone: () => void }) {
  const content = getContent();
  const { library } = useLibrary();
  const entry = library.get(id);
  const character = entry?.status === "ok" ? entry.character : null;
  const [hp, setHp] = useState<LevelUpInput["hp"] | null>(null);
  const [rolled, setRolled] = useState<number[] | null>(null);
  const [addSkill, setAddSkill] = useState("");
  const [moveOn, setMoveOn] = useState(false);
  const [move, setMove] = useState<{ from: string; to: string }>({ from: "", to: "" });
  const [choices, setChoices] = useState<Record<string, string[]>>({});
  const [done, setDone] = useState<number | null>(null);
  const tray = useDiceTray();
  if (!character) return <p className="screen">Character not found.</p>;

  // Before the plan: at level 20 there is no next level to plan, and the save reminder must still show.
  if (done !== null) {
    return (
      <section className="screen">
        <h1>Level {done}!</h1>
        <p>Save your character file now, so this level is safe on any computer.</p>
        <div className="row">
          <button
            type="button"
            className="primary"
            onClick={() =>
              void library.saveToFile(id).then(({ fileName, text }) => {
                downloadTextFile(fileName, text);
                onDone();
              })
            }
          >
            Save character file
          </button>
          <button type="button" onClick={onDone}>
            Later
          </button>
        </div>
      </section>
    );
  }

  const sheet = derive(content, character);
  const plan = levelUpPlan(content, character, sheet);
  if (!plan)
    return (
      <section className="screen">
        <p>This hero can't level up further yet.</p>
        <button type="button" onClick={onDone}>
          Back to the sheet
        </button>
      </section>
    );

  const average = plan.average;
  const open = levelChoices(content, character, plan, choices);
  const input: LevelUpInput = { hp: hp ?? { method: "average", value: average ?? 0 }, addSkill, move: moveOn ? move : undefined, choices };
  const problems = hp ? validateLevelUp(content, character, plan, input, sheet) : ["Choose how to raise your max HP."];

  // Options for each choice, worked out against the hero as they'll be with the choices so far.
  const optionsFor = (choiceId: string): ChoiceOption[] => {
    const trial = structuredClone(character);
    trial.build.levels.push({ level: plan.level, classId: trial.build.levels[0]?.classId ?? "", hp: { method: "average", value: average ?? 0 }, skillPoints: {}, choices });
    const pc = derive(content, trial).choices.find((c) => c.choice.id === choiceId);
    const sub = (oid: string) => content.subclasses.get(oid);
    const subGives = (oid: string) =>
      (sub(oid)?.levels[String(plan.level)] ?? [])
        .map((fid) => sub(oid)?.features.find((f) => f.id === fid))
        .map((f) => (f ? ` ${f.name}: ${f.text}` : ""))
        .join("");
    return (pc?.options ?? []).map((o) => ({
      id: o.id,
      label: o.label,
      // A subclass shows what it gives at this level, so nothing it takes away is a surprise (Herald of Legends).
      detail: sub(o.id) ? `${sub(o.id)?.tagline ?? ""}${sub(o.id)?.storyBased ? " (story-based)" : ""}${subGives(o.id)}` : (o.detail ?? content.spells.get(o.id)?.text),
    }));
  };

  const rollHp = async () => {
    const r = await tray.roll((rng) => rollLevelUpHp(plan.hitDie, rng), "self");
    setRolled(r.rolls);
    setHp({ method: "roll", value: r.kept });
  };

  const confirm = async () => {
    await library.snapshotBeforeLevelUp(id);
    library.update(id, (d) => applyLevelUp(content, d, plan, input), `Level up to ${plan.level}`);
    setDone(plan.level);
  };

  return (
    <section className="screen wizard" aria-labelledby="lvl-title">
      <div className="bar-row head-buttons">
        <button type="button" className="head-btn back" aria-label="Cancel and go back to the sheet" onClick={onDone}>
          ← Cancel
        </button>
      </div>
      <h1 id="lvl-title">
        Level up: {character.name} → level {plan.level}
      </h1>
      <p className="small">The GM may let you level up while Safe Resting (Core Rules p.21). You gain:</p>

      <PlayGroup title="New features" note={`${plan.features.length} at level ${plan.level}`}>
        {plan.features.length === 0 && <p className="small">No new class features this level.</p>}
        {plan.features.map((f) => (
          <FeatureCard key={f.id} feature={f} />
        ))}
        {plan.replaced.map((r) => (
          <p key={r.name} className="small">
            Not gained: {r.name} (replaced by {r.by}).
          </p>
        ))}
      </PlayGroup>

      <PlayGroup title="More HP" note={hp ? "chosen" : "choose one"}>
        <p className="small">
          Roll your Hit Die ({plan.hitDie}) with advantage{average !== null ? `, or take the average (+${average})` : ""} (Core Rules p.21).
        </p>
        <div className="row">
          <button type="button" onClick={() => void rollHp()} disabled={hp?.method === "roll"}>
            Roll {plan.hitDie} with advantage
          </button>
          {average !== null && (
            <button type="button" onClick={() => setHp({ method: "average", value: average })} disabled={hp?.method === "roll"}>
              Take +{average}
            </button>
          )}
        </div>
        {rolled && <p className="small">Rolled {rolled.join(" and ")}: keep {hp?.value}.</p>}
        {hp && (
          <p>
            Max HP {sheet.hp.max} → <strong>{sheet.hp.max + hp.value}</strong>. Max Hit Dice {sheet.hitDice.max} → {sheet.hitDice.max + 1}.
          </p>
        )}
      </PlayGroup>

      <PlayGroup title="Skill point" note={addSkill ? "chosen" : "choose a skill"}>
        <label className="field">
          Add 1 point to
          <select value={addSkill} onChange={(e) => setAddSkill(e.target.value)}>
            <option value="">Choose a skill…</option>
            {sheet.skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({signed(s.total)})
              </option>
            ))}
          </select>
        </label>
        <label className="option compact">
          <input type="checkbox" checked={moveOn} onChange={(e) => setMoveOn(e.target.checked)} />
          <span>Also move 1 point from one skill to another (not from a negative skill)</span>
        </label>
        {moveOn && (
          <div className="row">
            <select value={move.from} onChange={(e) => setMove({ ...move, from: e.target.value })} aria-label="Move from">
              <option value="">From…</option>
              {sheet.skills.filter((s) => s.total >= 0).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({signed(s.total)})
                </option>
              ))}
            </select>
            <select value={move.to} onChange={(e) => setMove({ ...move, to: e.target.value })} aria-label="Move to">
              <option value="">To…</option>
              {sheet.skills.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </PlayGroup>

      {open.length > 0 && (
        <PlayGroup title="Choices" note={open.every((c) => (choices[c.choice.id] ?? []).length >= Math.min(c.choice.count, Math.max(c.options.length, c.choice.from.kind === "text" ? 1 : 0))) ? "chosen" : `${open.length} to make`}>
          {open.map(({ choice }) => (
            <ChoicePicker key={choice.id} choice={choice} options={optionsFor(choice.id)} value={choices[choice.id] ?? []} onChange={(v) => setChoices({ ...choices, [choice.id]: v })} />
          ))}
        </PlayGroup>
      )}

      {problems.length > 0 && (
        <ul className="problems">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="row wizard-nav">
        <button type="button" onClick={onDone}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={problems.length > 0} onClick={() => void confirm()}>
          Confirm level {plan.level}
        </button>
      </div>
    </section>
  );
}

