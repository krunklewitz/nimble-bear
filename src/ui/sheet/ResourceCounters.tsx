// Large counters for the numbers a class spends in a fight (Momentum, Mana, Combat Dice…), under the Play sub-tabs so
// they're easy to hit in combat (user request 2026-12-17). The same numbers as the small chips in the sheet's header;
// dice that are rolled and set aside have their own section instead (DicePools).
import { setResource } from "../../rules/play";
import type { TabProps } from "./shared";

export function ResourceCounters({ sheet, update }: Pick<TabProps, "sheet" | "update">) {
  const list = sheet.resources.filter((r) => !r.pool);
  if (list.length === 0) return null;
  return (
    <div className="big-counters">
      {list.map((r) => {
        const name = r.def.name;
        return (
          <div key={r.def.id} className="big-counter" role="group" aria-label={`${name} counter`}>
            <span className="big-counter-name">{name}</span>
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
        );
      })}
    </div>
  );
}
