import { STAT_IDS } from "../../data/schema";
import { getContent } from "../../data/content";
import { ChoicePicker, SourceTag, signed } from "../common";
import { isBookkeeping } from "../../rules/combat";
import { picksNeeded, type ActiveFeature } from "../../rules/derive";
import { SheetSection } from "./SheetSection";
import type { TabProps } from "./shared";

/**
 * Abilities: choices to make, then every feature as a reference, by where it came from. Anything with a button
 * (class actions, reactions, out-of-combat abilities) is used from the Play tab (Lab sheet v3, layout A).
 */
export function AbilitiesTab({ sheet, character, update, readOnly = false }: TabProps) {
  const unanswered = sheet.choices.filter((c) => c.selected.length < picksNeeded(c) && c.choice.from.kind !== "save" && typeof c.where === "number");
  // A reference of what the hero can do: leave out what the leveler already did (stat increases, picks, spell tiers).
  const listed = (f: ActiveFeature) => !f.replacedBy && !((f.source === "class" || f.source === "subclass") && isBookkeeping(f.def));
  const groups = [
    { src: "class" as const, title: `Class Features (${sheet.cls?.name ?? ""})` },
    { src: "subclass" as const, title: `Subclass Features (${sheet.subclass?.name ?? ""})` },
    { src: "ancestry" as const, title: `Ancestry (${sheet.ancestry?.name ?? ""})` },
    { src: "background" as const, title: `Background (${sheet.background?.name ?? ""})` },
    { src: "option" as const, title: "Chosen Abilities" },
    { src: "boon" as const, title: "Boons" },
  ];
  return (
    <div>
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

      <SheetSection id="features" title="Features">
      <p className="small">Everything your hero has, by where it came from. To use something, find it on the Play tab.</p>
      {groups.map(({ src, title }) => {
        const list = sheet.features.filter((f) => f.source === src && listed(f));
        if (!list.length) return null;
        return (
          <details key={src} className="spell-group" open={src === "class"}>
            <summary>
              <span>{title}</span>
              <span className="row-meta">
                {list.length} feature{list.length === 1 ? "" : "s"}
              </span>
            </summary>
            <ul className="rows">
              {list.map((f) => (
                <li key={f.def.id} className="row-item">
                  <details>
                    <summary>
                      <span className="row-name">{f.def.name}</span>
                      <span className="row-meta">{f.level ? `Lv ${f.level}` : ""}</span>
                    </summary>
                    <p className="small feature-text">{f.def.text}</p>
                    <SourceTag source={f.def.source} />
                  </details>
                </li>
              ))}
            </ul>
          </details>
        );
      })}

      </SheetSection>

      <p className="small">
        Languages: {sheet.languages.map((l) => getContent().core.languages.find((x) => x.id === l)?.name ?? l).join(", ")}
        {character.build.languages.length < sheet.extraLanguageSlots ? ` · you can learn ${sheet.extraLanguageSlots - character.build.languages.length} more` : ""}
      </p>
    </div>
  );
}

/** Skills: stats and saves, then skills, each tap rolls (Lab sheet v2). */
export function SkillsTab({ sheet, onRoll, readOnly = false }: TabProps) {
  return (
    <div>
      <SheetSection id="stats" title="Stats & saves">
      <p className="small">{readOnly ? "" : "Tap a save to roll it. "}▲ advantage · ▼ disadvantage.</p>
      <div className="stat-grid">
        {STAT_IDS.map((s) => {
          const save = sheet.saves[s];
          const key = sheet.cls?.keyStats.includes(s);
          return (
            <button key={s} type="button" className={`stat ${key ? "key" : ""}`} onClick={() => onRoll({ kind: "save", label: `${s} save`, modifier: save.mod, baseAdvantage: save.advantage, stat: s })}>
              <span className="stat-name">{s}</span>
              <span className="stat-value">{signed(sheet.stats[s])}</span>
              <span className="small">
                Save {save.advantage > 0 ? "▲" : save.advantage < 0 ? "▼" : ""}
              </span>
            </button>
          );
        })}
      </div>
      <p className="small">
        Speed {sheet.speed} · Initiative {signed(sheet.initiative.mod)} · Size {sheet.size} · Save DC {sheet.saveDc} · KEY {signed(sheet.key)}
      </p>

      </SheetSection>

      <SheetSection id="skills" title="Skills">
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

      </SheetSection>
    </div>
  );
}
