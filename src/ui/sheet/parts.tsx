// Pieces every tab of the sheet shares since sheet v3 (layout A): a plain headed group and a labelled badge.
import { useState, type ReactNode } from "react";

/** A badge on a card: what you roll, what it costs, mana, a resource. */
export function Pill({ kind, title, children }: { kind?: "dice" | "mana"; title?: string; children: ReactNode }) {
  return (
    <span className={`pill${kind ? ` ${kind}` : ""}`} title={title}>
      {children}
    </span>
  );
}

/** A headed group on a tab of the sheet (not folding: what's on a tab is in view). `rules`: a reminder the Rules link shows and hides. */
export function PlayGroup({ title, note, extra, rules, label, id, children }: { title: string; note?: ReactNode; extra?: ReactNode; rules?: ReactNode; label?: string; id?: string; children: ReactNode }) {
  const [showRules, setShowRules] = useState(false);
  return (
    <section className="play-group" aria-label={label ?? title} id={id}>
      <h2 className="play-group-head">
        <span className="section-title">{title}</span>
        {note && <span className="section-note">{note}</span>}
        {extra}
        {rules && (
          <button type="button" className="link rules-link" aria-expanded={showRules} aria-label={`${label ?? title} rules`} onClick={() => setShowRules(!showRules)}>
            Rules
          </button>
        )}
      </h2>
      {showRules && rules && <div className="rules-box small">{rules}</div>}
      {children}
    </section>
  );
}

