import { useState, type ReactNode } from "react";

const openKey = (id: string) => `nimble-bear-lab:sheet-open:${id}`;

/**
 * A section of the character sheet that folds, marked with a ◆ and a bold heading like the tracker's (Lab sheet v2,
 * approved 2026-12-10). `note`: a few words after the title in small plain letters. Open or closed is remembered on this device per section. `rules`: a rule reminder that a
 * Rules link on the heading shows and hides. `extra`: other controls on the heading line.
 */
export function SheetSection({ id, title, note, rules, extra, children, label }: { id: string; title: string; note?: string; rules?: ReactNode; extra?: ReactNode; children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(openKey(id)) !== "closed";
    } catch {
      return true;
    }
  });
  const [showRules, setShowRules] = useState(false);
  return (
    <details
      className="sheet-section"
      aria-label={label ?? title}
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        if (now === open) return;
        setOpen(now);
        try {
          localStorage.setItem(openKey(id), now ? "open" : "closed");
        } catch {
          /* per-device convenience */
        }
      }}
    >
      <summary>
        <span className="section-title">
          {title}
          {note && <span className="section-note"> ({note})</span>}
        </span>
        {extra}
        {rules && (
          <button
            type="button"
            className="link rules-link"
            aria-expanded={showRules}
            aria-label={`${label ?? title} rules`}
            onClick={(e) => {
              // A link on the heading: shows the rules without folding the section.
              e.preventDefault();
              e.stopPropagation();
              setShowRules(!showRules);
              if (!open) setOpen(true);
            }}
          >
            Rules
          </button>
        )}
      </summary>
      {showRules && rules && <div className="rules-box small">{rules}</div>}
      {children}
    </details>
  );
}
