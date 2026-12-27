import { useState } from "react";
import { STAT_IDS } from "../../data/schema";
import { getContent } from "../../data/content";
import { changePick } from "../../rules/build";
import { ChoicePicker, SourceTag, signed } from "../common";
import { isBookkeeping } from "../../rules/combat";
import { picksNeeded, type ActiveFeature, type Sheet } from "../../rules/derive";
import { PlayGroup } from "./parts";
import type { TabProps } from "./shared";

/** Choices the player still has to make on the sheet (a level's picks left open). */
export const unansweredChoices = (sheet: Sheet) => sheet.choices.filter((c) => c.selected.length < picksNeeded(c) && c.choice.from.kind !== "save" && typeof c.where === "number");

/**
 * Reference (the "Abilities" tab until sheet v3, layout A): choices still to make, then everything the hero has,
 * by where it came from, to read. Anything with a button is used from the Play tab.
 */
export function AbilitiesTab({ sheet, character, update, readOnly = false }: TabProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = (name: string, text: string) => !needle || name.toLowerCase().includes(needle) || text.toLowerCase().includes(needle);
  const unanswered = unansweredChoices(sheet);
  // A reference of what the hero can do: leave out what the leveler already did (stat increases, picks, spell tiers).
  const listed = (f: ActiveFeature) => !f.replacedBy && !((f.source === "class" || f.source === "subclass") && isBookkeeping(f.def));
  // "You may choose different … options" during a Safe Rest (each class's own rule): the class's ability and spell picks.
  const rechoosable = sheet.choices.filter((c) => typeof c.where === "number" && ((c.choice.from.kind === "pool" && !c.choice.from.pool.startsWith("boons.")) || c.choice.from.kind === "spell") && c.options.length > c.selected.length && sheet.features.some((f) => f.def.id === c.featureId && f.source === "class" && !f.replacedBy));
  // The same feature gained again at later levels (Upgraded Cantrips) is one row.
  const merged = (list: ActiveFeature[]) => {
    const rows: { f: ActiveFeature; levels: number[] }[] = [];
    for (const f of list) {
      const row = rows.find((r) => r.f.def.name === f.def.name && r.f.def.text === f.def.text);
      if (row) row.levels.push(f.level ?? 0);
      else rows.push({ f, levels: [f.level ?? 0] });
    }
    return rows;
  };
  const groups = [
    { src: "class" as const, title: `Class Features (${sheet.cls?.name ?? ""})` },
    { src: "subclass" as const, title: `Subclass Features (${sheet.subclass?.name ?? ""})` },
    { src: "ancestry" as const, title: `Ancestry (${sheet.ancestry?.name ?? ""})` },
    { src: "background" as const, title: `Background (${sheet.background?.name ?? ""})` },
    { src: "option" as const, title: "Chosen Abilities" },
    { src: "boon" as const, title: "Boons" },
  ];
  return (
    <div className="reference-tab">
      {!readOnly && unanswered.length > 0 && (
        <section className="card attention">
          <h2 className="section-title">Choices to make</h2>
          {unanswered.map((c) => (
            <ChoicePicker
              key={c.choice.id}
              choice={c.choice}
              options={c.options}
              value={c.selected}
              onChange={(v) =>
                update(`Choose: ${c.choice.prompt}`, (d) => {
                  const rec = d.build.levels.find((l) => l.level === c.where);
                  if (rec) rec.choices[c.choice.id] = v;
                })
              }
            />
          ))}
        </section>
      )}

      {!readOnly && (
        <div className="quick-filter">
          <input
            type="search"
            className="filter-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter features, traits, boons…"
            aria-label="Filter reference features"
          />
          {query && (
            <button type="button" className="filter-clear" aria-label="Clear filter" onClick={() => setQuery("")}>
              ×
            </button>
          )}
        </div>
      )}

      <p className="small">Everything your hero has, by where it came from. Tap a name to read it. To use something, find it on the Play tab.</p>
      {groups.map(({ src, title }) => {
        const list = sheet.features.filter((f) => f.source === src && listed(f) && matches(f.def.name, f.def.text));
        if (!list.length) return null;
        return (
          <section key={src} className="play-group" aria-label={title}>
            <h2 className="play-group-head">
              <span className="section-title">{title}</span>
              <span className="section-note">{merged(list).length}</span>
            </h2>
            <ul className="rows reference-list">
              {merged(list).map(({ f, levels }) => (
                <li key={f.def.id} className="row-item">
                  <details>
                    <summary>
                      <span className="row-name">{f.def.name}</span>
                      <span className="row-meta">{f.level ? `Level${levels.length > 1 ? "s" : ""} ${levels.join(", ")}` : ""}</span>
                    </summary>
                    <p className="small feature-text">{f.def.text}</p>
                    <SourceTag source={f.def.source} />
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {needle && !groups.some(({ src }) => sheet.features.some((f) => f.source === src && listed(f) && matches(f.def.name, f.def.text))) && (
        <p className="small filter-empty">No matching features. Clear the filter to see everything.</p>
      )}

      {!readOnly && sheet.cls?.retrainText && rechoosable.length > 0 && (
        <section className="play-group" aria-label="Change your picks">
          <h2 className="play-group-head">
            <span className="section-title">Change your picks</span>
            <span className="section-note">{rechoosable.length}</span>
          </h2>
          <p className="small feature-text">{sheet.cls.retrainText}</p>
          <ul className="rows reference-list">
            {rechoosable.map((c) => (
              <li key={c.choice.id} className="row-item">
                <details>
                  <summary>
                    <span className="row-name">{sheet.features.find((f) => f.def.id === c.featureId)?.def.name ?? c.choice.prompt}</span>
                    <span className="row-meta">{c.selected.map((id) => c.options.find((o) => o.id === id)?.label ?? id).join(", ")}</span>
                  </summary>
                  <ChoicePicker
                    choice={c.choice}
                    options={c.options}
                    value={c.selected}
                    onChange={(v) =>
                      update(`Change: ${c.choice.prompt}`, (d) => changePick(getContent(), d, c.where as number, c.choice.id, v))
                    }
                  />
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="play-group" aria-label="Languages">
        <h2 className="play-group-head">
          <span className="section-title">Languages</span>
        </h2>
        <p className="small">
          {sheet.languages.map((l) => getContent().core.languages.find((x) => x.id === l)?.name ?? l).join(", ")}
          {character.build.languages.length < sheet.extraLanguageSlots ? ` · you can learn ${sheet.extraLanguageSlots - character.build.languages.length} more` : ""}
        </p>
      </section>
    </div>
  );
}

/** Skills: stats and saves, the hero's other numbers, then skills; a tap rolls (Lab sheet v2; plain headings since v3). */
export function SkillsTab({ sheet, onRoll, readOnly = false }: TabProps) {
  const facts: [string, string][] = [
    ["Speed", String(sheet.speed)],
    ["Initiative", signed(sheet.initiative.mod)],
    ["Size", sheet.size],
    ["Save DC", String(sheet.saveDc)],
    ["KEY", signed(sheet.key)],
  ];
  return (
    <div className="skills-tab">
      <PlayGroup title="Stats & saves" note={readOnly ? undefined : "tap one to roll its save"}>
        <div className="stat-grid">
          {STAT_IDS.map((s) => {
            const save = sheet.saves[s];
            const key = sheet.cls?.keyStats.includes(s);
            return (
              <button
                key={s}
                type="button"
                className={`stat ${key ? "key" : ""}`}
                title={key ? "A key stat of your class" : undefined}
                onClick={() => onRoll({ kind: "save", label: `${s} save`, modifier: save.mod, baseAdvantage: save.advantage, stat: s })}
              >
                <span className="stat-name">
                  {s}
                  {key ? " · key" : ""}
                </span>
                <span className="stat-value">{signed(sheet.stats[s])}</span>
                <span className="small">Save {signed(save.mod)}</span>
                {/* In words: the ▲/▼ marks needed a legend. */}
                <span className={`stat-adv ${save.advantage > 0 ? "up" : save.advantage < 0 ? "down" : ""}`}>{save.advantage > 0 ? "▲ advantage" : save.advantage < 0 ? "▼ disadvantage" : "\u00a0"}</span>
              </button>
            );
          })}
        </div>
        <p className="fact-chips">
          {facts.map(([label, value]) => (
            <span key={label} className="chip">
              <span className="chip-label">{label}</span> <strong>{value}</strong>
            </span>
          ))}
        </p>
      </PlayGroup>

      <PlayGroup title="Skills" note={readOnly ? undefined : "tap one to roll a check"}>
        <div className="skill-grid">
          {sheet.skills.map((sk) => (
            <button key={sk.id} type="button" className="skill" onClick={() => onRoll({ kind: "check", label: `${sk.name} check`, modifier: sk.total, skill: sk.id, stat: sk.stat })}>
              <span>
                {sk.name} <span className="small">{sk.stat}</span>
              </span>
              <strong>{signed(sk.total)}</strong>
            </button>
          ))}
        </div>
      </PlayGroup>
    </div>
  );
}
