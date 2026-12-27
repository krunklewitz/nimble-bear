// Dice rolled and set aside (Berserker Fury Dice, Oathsworn Judgment Dice), at the top of the Play tab so they're in
// view on your turn and on others': their values, buttons that roll more, and spending or maxing the ones you tap.
import { useState } from "react";
import type { Sheet, SheetResource } from "../../rules/derive";
import { actionText } from "../../rules/currentText";
import { setPoolFaces } from "../../rules/play";
import { PlayGroup } from "./parts";
import { rollTargetFor } from "./rollTarget";
import type { TabProps } from "./shared";

export function DicePools({ sheet, update, onRoll }: Pick<TabProps, "sheet" | "update" | "onRoll">) {
  return (
    <>
      {sheet.resources
        .filter((r) => r.pool)
        .map((r) => (
          <DicePool key={r.def.id} r={r} sheet={sheet} update={update} onRoll={onRoll} />
        ))}
    </>
  );
}

function DicePool({ r, sheet, update, onRoll }: { r: SheetResource; sheet: Sheet } & Pick<TabProps, "update" | "onRoll">) {
  const faces = r.pool?.faces ?? [];
  const sides = r.pool?.sides ?? 6;
  const [picked, setPicked] = useState<number[]>([]);
  // Picks are positions, so they only hold while the dice are the same ones.
  const [seen, setSeen] = useState(faces.join());
  if (seen !== faces.join()) {
    setSeen(faces.join());
    setPicked([]);
  }
  const total = faces.reduce((a, b) => a + b, 0);
  const sum = picked.reduce((a, i) => a + (faces[i] ?? 0), 0);
  const change = (label: string, next: number[]) => update(label, (d) => setPoolFaces(d, sheet, r.def.id, next));
  const name = r.def.name;
  return (
    <div className="dice-pool-card">
      <PlayGroup title={name} note={`${faces.length}${r.def.uncapped ? "" : `/${r.max}`} · d${sides}${faces.length ? ` · total ${total}` : ""}`}>
        <div className="dice-pool-bar">
          <div className="set-dice" role="group" aria-label={`${name} set aside`}>
            {faces.length === 0 && <span className="small">None set aside.</span>}
            {faces.map((f, i) => (
              <button key={i} type="button" className={`set-die${picked.includes(i) ? " on" : ""}`} aria-pressed={picked.includes(i)} aria-label={`Die showing ${f}`} onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])}>
                {f}
              </button>
            ))}
          </div>
          <div className="set-dice dice-pool-actions">
            {sheet.actions
              .filter((a) => a.gainDice?.resource === r.def.id)
              .map((a) => (
                <button key={a.id} type="button" className="quick-btn" title={actionText(sheet, a)} onClick={() => onRoll(rollTargetFor(a))}>
                  {a.name}
                </button>
              ))}
          </div>
        </div>
        {faces.length > 0 && (
          <div className="set-dice dice-pool-spend">
            {picked.length === 0 ? (
              <>
                <span className="small">Tap dice to spend them.</span>
                <button type="button" className="mini" onClick={() => change(`Discard all ${name}`, [])}>
                  Discard all
                </button>
              </>
            ) : (
              <>
                <button type="button" className="mini" onClick={() => change(`Spend ${picked.length} ${name}`, faces.filter((_, i) => !picked.includes(i)))}>
                  Spend {picked.length} (total {sum})
                </button>
                <button type="button" className="mini" onClick={() => change(`Max ${picked.length} ${name}`, faces.map((f, i) => (picked.includes(i) ? Math.max(f, sides) : f)))}>
                  Change to {sides}
                </button>
              </>
            )}
          </div>
        )}
      </PlayGroup>
    </div>
  );
}
