import { useState } from "react";
import { varNumber } from "../../rules/derive";
import { applyDamage, heal, setTempHp } from "../../rules/play";
import { useConfirm } from "../Confirm";
import type { TabProps } from "./shared";

/** Opened by tapping HP: an amount, quick-add buttons, and Damage / Heal / Set temp HP. */
export function HpPanel({ sheet, character, update, onClose }: Omit<TabProps, "onRoll"> & { onClose: () => void }) {
  const [amount, setAmount] = useState(0);
  const [crit, setCrit] = useState(false);
  const [note, setNote] = useState("");
  const add = (n: number) => setAmount((a) => Math.max(0, a + n));
  const ask = useConfirm();

  const damage = () => {
    let text = "";
    update(`Take ${amount} damage`, (d) => {
      const r = applyDamage(d, sheet, amount, { crit });
      text = [
        r.tempAbsorbed ? `${r.tempAbsorbed} absorbed by temp HP` : "",
        r.hpLost ? `lost ${r.hpLost} HP` : "",
        r.woundsGained ? `gained ${r.woundsGained} Wound${r.woundsGained > 1 ? "s" : ""}` : "",
        r.droppedToZero ? "you're Dying" : "",
        r.died ? "you have died" : "",
      ]
        .filter(Boolean)
        .join(", ");
    });
    setNote(text ? `${text[0]?.toUpperCase()}${text.slice(1)}.` : "No damage.");
    setAmount(0);
    setCrit(false);
  };
  const doHeal = () => {
    let healed = 0;
    update(`Heal ${amount}`, (d) => void (healed = heal(d, sheet, amount).healed));
    setNote(`Healed ${healed} HP.`);
    setAmount(0);
  };
  const temp = async () => {
    // Temp HP don't combine: keep one amount (Core Rules p.9).
    if (character.play.tempHp > 0 && !(await ask(`Temp HP don't stack (Core Rules p.9). Replace your ${character.play.tempHp} temp HP with ${amount}?`, { yes: "Replace" }))) return;
    update(`Set temp HP ${amount}`, (d) => setTempHp(d, amount));
    setNote(`Temp HP set to ${amount}.`);
    setAmount(0);
  };

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Change HP" onClick={(e) => e.stopPropagation()}>
        <div className="row space">
          <h2>Change HP</h2>
          <button type="button" className="link" onClick={onClose}>
            Close
          </button>
        </div>
        {/* −1 / +1 right away (moved here from the header in Lab sheet v2). */}
        <div className="row hp-quick">
          <button type="button" className="mini" aria-label="Lose 1 HP" onClick={() => update("Take 1 damage", (d) => void applyDamage(d, sheet, 1))}>
            −1
          </button>
          <strong>
            {sheet.hp.current} / {sheet.hp.max} HP{sheet.hp.temp ? ` · ${sheet.hp.temp} temp` : ""}
          </strong>
          <button type="button" className="mini" aria-label="Heal 1 HP" onClick={() => update("Heal 1", (d) => void heal(d, sheet, 1))}>
            +1
          </button>
        </div>
        <label className="field">
          Amount
          <input type="number" min={0} inputMode="numeric" value={amount} onChange={(e) => setAmount(Math.max(0, Number.parseInt(e.target.value, 10) || 0))} autoFocus />
        </label>
        <div className="keypad">
          {[1, 2, 3, 5, 10].map((n) => (
            <button key={n} type="button" onClick={() => add(n)}>
              +{n}
            </button>
          ))}
          <button type="button" onClick={() => setAmount(0)}>
            Clear
          </button>
        </div>
        {sheet.dying && (
          <label className="option compact">
            <input type="checkbox" checked={crit} onChange={(e) => setCrit(e.target.checked)} />
            <span>That hit was a crit ({3 - varNumber(sheet, "fewerDyingWounds")} Wounds while Dying instead of {2 - varNumber(sheet, "fewerDyingWounds")})</span>
          </label>
        )}
        <div className="hp-actions">
          <button type="button" className="danger-fill" disabled={amount === 0} onClick={damage}>
            Damage
          </button>
          <button type="button" className="pass-fill" disabled={amount === 0} onClick={doHeal}>
            Heal
          </button>
          <button type="button" disabled={amount === 0} onClick={() => void temp()}>
            Set temp HP
          </button>
        </div>
        {note && (
          <p className="small" role="status">
            {note}
          </p>
        )}
      </div>
    </div>
  );
}
