// Large counters for the numbers a class spends in a fight (Momentum, Mana, Combat Dice…), under the Play sub-tabs so
// they're easy to hit in combat (user request 2026-12-17). The same numbers as the small chips in the sheet's header;
// dice that are rolled and set aside have their own section instead (DicePools).
import type { CSSProperties } from "react";
import { setResource } from "../../rules/play";
import type { TabProps } from "./shared";

export function ResourceCounters({ sheet, update }: Pick<TabProps, "sheet" | "update">) {
  // Charges held inside another counter for this combat only (Quick Wit) are shown on that counter, not as one of their own.
  const list = sheet.resources.filter((r) => !r.pool && !r.def.regainsInto && !(r.def.onlyWhenHeld && r.current === 0));
  const held = (id: string) => sheet.resources.filter((t) => t.def.regainsInto === id).reduce((n, t) => n + t.current, 0);
  if (list.length === 0) return null;
  return (
    <div className="big-counters">
      {list.map((r) => {
        const name = r.def.name;
        const pct = r.max > 0 && r.max < 99 ? Math.max(0, Math.min(100, (r.current / r.max) * 100)) : null;
        return (
          <div key={r.def.id} className="big-counter" role="group" aria-label={`${name} counter`} style={pct !== null ? ({ "--fill": `${pct}%` } as CSSProperties) : undefined}>
            <div className="big-counter-main">
              <span className="big-counter-name">
                {name}
                {held(r.def.id) > 0 && <small> · {held(r.def.id)} {held(r.def.id) === 1 ? "expires" : "expire"} when combat ends</small>}
              </span>
              <span className="big-counter-row">
                <button type="button" aria-label={`${name}: spend 1`} disabled={r.current <= 0} onClick={() => update(`${name} −1`, (d) => setResource(d, sheet, r.def.id, r.current - 1))}>
                  −
                </button>
                <span className="big-counter-value">
                  {r.current}
                  {r.max < 99 && <small>/{r.max}</small>}
                </span>
                <button type="button" aria-label={`${name}: add 1`} disabled={!r.def.uncapped && r.current >= r.max} onClick={() => update(`${name} +1`, (d) => setResource(d, sheet, r.def.id, r.current + 1))}>
                  +
                </button>
              </span>
            </div>
            {pct !== null && (
              <span className="big-counter-track" aria-hidden="true">
                <span />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
