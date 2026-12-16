import { RollBar } from "../HeroRolls";
import { STAT_IDS } from "../../data/schema";
import { getContent } from "../../data/content";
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
  const unanswered = unansweredChoices(sheet);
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

      <p className="small">Everything your hero has, by where it came from. Tap a name to read it. To use something, find it on the Play tab.</p>
      {groups.map(({ src, title }) => {
        const list = sheet.features.filter((f) => f.source === src && listed(f));
        if (!list.length) return null;
        return (
          <section key={src} className="play-group" aria-label={title}>
            <h2 className="play-group-head">
              <span className="section-title">{title}</span>
              <span className="section-note">{list.length}</span>
            </h2>
            <ul className="rows reference-list">
              {list.map((f) => (
                <li key={f.def.id} className="row-item">
                  <details>
                    <summary>
                      <span className="row-name">{f.def.name}</span>
                      <span className="row-meta">{f.level ? `Level ${f.level}` : ""}</span>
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
export function SkillsTab({ sheet, character, onRoll, readOnly = false }: TabProps) {
  const facts: [string, string][] = [
    ["Speed", String(sheet.speed)],
    ["Initiative", signed(sheet.initiative.mod)],
    ["Size", sheet.size],
    ["Save DC", String(sheet.saveDc)],
    ["KEY", signed(sheet.key)],
  ];
  return (
    <div className="skills-tab">
      {!readOnly && <RollBar character={character} sheet={sheet} areas={["save", "check"]} />}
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
