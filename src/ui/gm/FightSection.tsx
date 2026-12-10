import { useState, type ReactNode } from "react";

/**
 * A section of an opened monster that folds like the character sheet's sections, marked with a ◆ (Lab, user request
 * 2026-12-10). Open or closed is remembered on this device per section id, for every monster.
 */
export function FightSection({ id, title, label, extra, children }: { id: string; title: string; label: string; extra?: ReactNode; children: ReactNode }) {
  const key = `nimble-bear-lab:fight-open:${id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== "closed";
    } catch {
      return true;
    }
  });
  return (
    <details
      className="fight-section"
      aria-label={label}
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        if (now === open) return;
        setOpen(now);
        try {
          localStorage.setItem(key, now ? "open" : "closed");
        } catch {
          /* per-device convenience */
        }
      }}
    >
      <summary>
        <span className="section-title">{title}</span>
        {extra}
      </summary>
      {children}
    </details>
  );
}
