import { useEffect, useState } from "react";
import { averageLevel, DIFFICULTIES, difficultyOf, encounterCost, encounterWarnings, legendaryCheck, MAX_ENCOUNTER_HEROES, minionCost, monsterBudget, readHeroLevels, suggestedMinionDice } from "../../rules/encounter";
import type { Encounter, Monster } from "../../rules/persistence/campaign";
import { entryArmor, heroesOnly, MAX_DAMAGE_REDUCTION, setEntryArmor, startEncounter } from "../../rules/tracker";
import { useConfirm } from "../Confirm";
import { useKnownHeroes } from "../HeroCopiesContext";
import { useCampaign } from "./CampaignContext";
import { monsterLine, searchMonsters, withoutReprints } from "./MonstersTab";

/** "3, 3, 4" → [3, 3, 4] (levels 1–20 only, at most 12). */
export function parseHeroLevels(text: string): number[] {
  return readHeroLevels(text).levels;
}

/** What was wrong with typed hero levels, for a note under the box ("" when nothing). */
function levelsNote(text: string): string {
  const r = readHeroLevels(text);
  return [r.tooMany ? `Only the first ${MAX_ENCOUNTER_HEROES} heroes are kept.` : "", r.ignored.length ? `Not a level from 1 to 20, so left out: ${r.ignored.slice(0, 5).join(", ")}.` : ""].filter(Boolean).join(" ");
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Budget, cost and difficulty, with the guideline warnings. */
function BudgetSummary({ encounter }: { encounter: Encounter }) {
  const book = useCampaign();
  const monsters = book.get().monsters;
  const entries = encounter.monsters.flatMap((e) => {
    const m = monsters.find((x) => x.id === e.monsterId);
    return m ? [{ level: m.level, minion: m.minion, count: e.count, legendary: m.legendary !== undefined, armor: m.armor, monster: m }] : [];
  });
  const legendaries = entries.filter((e) => e.legendary);
  const budget = monsterBudget(encounter.heroLevels);
  const cost = encounterCost(entries, encounter.heroLevels);
  const { difficulty, percent } = difficultyOf(cost, budget);
  const warnings = encounterWarnings(entries, encounter.heroLevels.length, encounter.heroLevels);
  const hasMinions = entries.some((e) => e.minion);
  const others = entries.length - legendaries.length;
  const showBudget = legendaries.length === 0 || others > 0;
  return (
    <div className="note small">
      {legendaries.map((e) => {
        const check = legendaryCheck(e.level, encounter.heroLevels);
        return (
          <p key={e.monster.id}>
            <strong>
              {e.monster.name} ({e.monster.legendary} lvl {e.level})
            </strong>
            {check ? `: party level ${check.partyLevel}, so ${check.verdict}.` : ": add the heroes' levels to compare."} A legendary fight is matched to one hero's level, whatever the party size (GMG p.40).
            {e.monster.hpPerHero !== undefined && encounter.heroLevels.length > 0 ? ` HP: ${e.monster.hpPerHero} × ${encounter.heroLevels.length} heroes = ${e.monster.hpPerHero * encounter.heroLevels.length}.` : ""}
          </p>
        );
      })}
      {legendaries.length > 0 && others > 0 && <p className="small">⚠ The book doesn't give a budget for other monsters fighting alongside a legendary one; the line below counts only the others.</p>}
      {showBudget && (
        <>
          <p>
            <strong>{budget > 0 ? `${difficulty.label} · ${percent}%` : "No heroes yet"}</strong> of a budget of {budget} (monsters: {fmt(cost)} levels).
          </p>
          <p className="small">{DIFFICULTIES.map((d) => `${d.label} ${fmt((budget * d.percent) / 100)}`).join(" · ")}</p>
        </>
      )}
      {hasMinions && (
        <p className="small">
          Every 2 minions per hero count as 1 monster of the heroes' level ({fmt(minionCost(encounter.heroLevels))} each here). Suggested minion die: {suggestedMinionDice(averageLevel(encounter.heroLevels)).join(" or ")}.
        </p>
      )}
      {warnings.map((w) => (
        <p key={w} className="small">
          ⚠ {w}
        </p>
      ))}
      <p className="small source">{showBudget ? "GMG p.22–23" : "GMG p.40"}</p>
    </div>
  );
}

/**
 * Search box over the monster list (hundreds of monsters once a book's file is loaded). A stat
 * block the book prints more than once shows once, with its other pages (withoutReprints).
 */
export function MonsterPicker({ monsters, onAdd, label = "Find a monster to add" }: { monsters: Monster[]; onAdd: (id: string) => void; label?: string }) {
  const [query, setQuery] = useState("");
  const found = query.trim() ? withoutReprints(searchMonsters(monsters, query), monsters).slice(0, 12) : [];
  return (
    <div>
      <input aria-label={label} placeholder="Add a monster: type a name, group or type…" value={query} onChange={(e) => setQuery(e.target.value)} />
      {query.trim() && found.length === 0 && <p className="small">No monster matches.</p>}
      <ul className="rows">
        {found.map(({ monster: m, alsoOn }) => (
          <li key={m.id} className="row-item">
            <span style={{ flex: 1 }}>
              <strong>{m.name}</strong>{" "}
              <span className="small">
                {monsterLine(m)}
                {m.group ? ` · ${m.group}` : ""}
                {m.source ? ` · ${m.source}` : ""}
                {alsoOn.length ? ` (also ${alsoOn.join(", ")})` : ""}
              </span>
            </span>
            <button type="button" className="mini" aria-label={`Add ${m.name}`} onClick={() => onAdd(m.id)}>
              Add
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EncountersTab({ onStarted, onMonsters }: { onStarted: () => void; onMonsters: () => void }) {
  const book = useCampaign();
  const campaign = book.get();
  const [openId, setOpenId] = useState<string | null>(null);
  const [levelsText, setLevelsText] = useState("");
  const [heroNames, setHeroNames] = useState("");
  /** Heroes picked for the fight, by character id, in order. */
  const [picked, setPicked] = useState<string[]>([]);
  const [nameNote, setNameNote] = useState("");
  const [startNote, setStartNote] = useState("");
  const { heroes: known, request } = useKnownHeroes();
  // Fresh copies of the heroes players have open, for the hero list.
  useEffect(() => request(), [request]);
  const ask = useConfirm();
  const pickedHeroes = picked.flatMap((id) => known.filter((k) => k.characterId === id));
  const levelOf = (c: (typeof known)[number]["character"]) => Math.max(1, c.build.levels.length);

  const open = campaign.encounters.find((e) => e.id === openId) ?? null;
  const change = (label: string, fn: (e: Encounter) => void) =>
    open &&
    void book.update(label, (c) => {
      const e = c.encounters.find((x) => x.id === open.id);
      if (e) fn(e);
    });

  const create = async () => {
    const id = `encounter.${book.newId()}`;
    const last = campaign.encounters.at(-1);
    await book.update("New encounter", (c) => void c.encounters.push({ id, name: `Encounter ${c.encounters.length + 1}`, heroLevels: last?.heroLevels ?? [], monsters: [] }));
    setOpenId(id);
    setLevelsText((last?.heroLevels ?? []).join(", "));
  };

  if (open) {
    return (
      <div className="tab-body">
        <button type="button" className="head-btn back" onClick={() => setOpenId(null)}>
          ← All encounters
        </button>
        <h2 className="play-group-head">
          <span className="section-title">Encounter</span>
          <span className="section-note">saved as you type</span>
        </h2>
        <label className="field">
          Name
          <input
            value={open.name}
            maxLength={80}
            onChange={(e) => {
              const v = e.target.value;
              if (!v.trim()) return setNameNote("An encounter needs a name, so the old one is kept.");
              setNameNote("");
              change("Rename encounter", (x) => void (x.name = v));
            }}
          />
        </label>
        {nameNote && (
          <p className="small" role="status">
            {nameNote}
          </p>
        )}
        <label className="field">
          Heroes' levels (e.g. 3, 3, 4, 4)
          <input
            value={levelsText}
            onChange={(e) => {
              setLevelsText(e.target.value);
              change("Hero levels", (x) => void (x.heroLevels = parseHeroLevels(e.target.value)));
            }}
          />
        </label>
        {levelsNote(levelsText) && (
          <p className="small" role="status">
            ⚠ {levelsNote(levelsText)}
          </p>
        )}
        <BudgetSummary encounter={open} />

        <h2 className="play-group-head">
          <span className="section-title">Monsters</span>
          <span className="section-note">{open.monsters.reduce((n, x) => n + x.count, 0)}</span>
        </h2>
        {open.monsters.length === 0 && <p className="small">None yet.</p>}
        <ul className="rows card-list encounter-list">
          {open.monsters.map((entry) => {
            const m = campaign.monsters.find((x) => x.id === entry.monsterId);
            if (!m) return null;
            return (
              <li key={entry.monsterId} className="row-item encounter-entry">
                <span style={{ flex: "1 1 100%", minWidth: 0 }}>
                  <strong>{m.name}</strong> <span className="small">{monsterLine(m)}</span>
                </span>
                <span className="field-label">How many</span>
                <button type="button" className="mini" aria-label={`One fewer ${m.name}`} onClick={() => change(`− ${m.name}`, (x) => void (x.monsters = x.monsters.flatMap((y) => (y.monsterId !== m.id ? [y] : y.count > 1 ? [{ ...y, count: y.count - 1 }] : []))))}>
                  −
                </button>
                <strong aria-label={`${entry.count} ${m.name}`}>{entry.count}</strong>
                <button type="button" className="mini" aria-label={`One more ${m.name}`} onClick={() => change(`+ ${m.name}`, (x) => void (x.monsters = x.monsters.map((y) => (y.monsterId === m.id ? { ...y, count: Math.min(99, y.count + 1) } : y))))}>
                  +
                </button>
                {/* Armor as a number for this encounter (Lab tracker v2): starts from the printed armor. */}
                <label className="encounter-armor" title="Damage taken off each incoming attack. Starts from the printed armor (Medium 10, Heavy 20).">
                  <span className="field-label">Armor</span>{" "}
                  <ArmorInput name={m.name} value={entryArmor(entry, m)} onChange={(v) => change(`Armor ${m.name}`, (x) => setEntryArmor(x, m.id, v, m))} />
                </label>
              </li>
            );
          })}
        </ul>
        {campaign.monsters.length === 0 ? (
          <p className="small">
            Add monsters on the{" "}
            <button type="button" className="link" onClick={onMonsters}>
              Monsters tab
            </button>{" "}
            first.
          </p>
        ) : (
          <MonsterPicker
            monsters={campaign.monsters}
            onAdd={(id) =>
              change("Add monster", (x) => {
                const y = x.monsters.find((z) => z.monsterId === id);
                if (y) y.count = Math.min(99, y.count + 1);
                else x.monsters.push({ monsterId: id, count: 1 });
              })
            }
          />
        )}

        <h2 className="play-group-head">
          <span className="section-title">Run it</span>
          <span className="section-note">pick the heroes, then start</span>
        </h2>
        <p className="small subhead">Heroes in the fight (they go first)</p>
        {heroesOnly(campaign) && <p className="small">Already in the tracker, joining this fight: {campaign.tracker.combatants.map((c) => c.name).join(", ")}.</p>}
        {pickedHeroes.length > 0 && (
          <div className="chips">
            {pickedHeroes.map((k) => (
              <span key={k.characterId} className="chip">
                {k.name} <span className="small">lv {levelOf(k.character)}</span>
                <button type="button" aria-label={`Take ${k.name} out`} onClick={() => setPicked((p) => p.filter((x) => x !== k.characterId))}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        {(() => {
          const rest = known.filter((k) => !picked.includes(k.characterId));
          return (
            <div className="row">
              {rest.length > 0 ? (
                <select aria-label="Add a hero to the fight" value="" onChange={(e) => e.target.value && setPicked((p) => [...p, e.target.value])}>
                  <option value="">Add a hero…</option>
                  {rest.map((k) => (
                    <option key={k.characterId} value={k.characterId}>
                      {k.name} (level {levelOf(k.character)}){k.from === "player" && k.playerName ? ` · ${k.playerName}` : ""}
                    </option>
                  ))}
                </select>
              ) : (
                known.length === 0 && <span className="small">No heroes yet: they appear here when players open them in Nimble Bear, or from this computer's character list.</span>
              )}
              {rest.length > 1 && (
                <button type="button" className="mini" onClick={() => setPicked((p) => [...p, ...rest.map((k) => k.characterId)])}>
                  Add all
                </button>
              )}
            </div>
          );
        })()}
        {pickedHeroes.length > 0 && (
          <button
            type="button"
            className="link small"
            onClick={() => {
              const levels = pickedHeroes.map((k) => levelOf(k.character)).join(", ");
              setLevelsText(levels);
              change("Hero levels from the heroes picked", (x) => void (x.heroLevels = parseHeroLevels(levels)));
            }}
          >
            Use these heroes' levels for the budget
          </button>
        )}
        <details>
          <summary className="small">Someone else (type names)</summary>
          <label className="field">
            Other heroes (names, comma-separated)
            <input value={heroNames} onChange={(e) => setHeroNames(e.target.value)} placeholder="Brakka, Hazel, Pip" />
          </label>
        </details>
        <div className="row">
          <button
            type="button"
            className="primary"
            disabled={open.monsters.length === 0}
            onClick={() =>
              void (async () => {
                // A fight with only heroes in it (from the Party tab) isn't replaced: its heroes join this one.
                if (campaign.tracker.active && !heroesOnly(campaign) && !(await ask("A fight is already running in the tracker. Replace it?", { yes: "Replace it" }))) return;
                const names = heroNames.split(",").filter((name) => name.trim());
                if (names.some((name) => name.trim().length > 80)) return setStartNote("Each hero's name can be at most 80 letters long.");
                setStartNote("");
                const typed = names.map((name) => ({ name, characterId: known.find((k) => k.name.trim().toLowerCase() === name.trim().toLowerCase())?.characterId }));
                await book.update(`Start ${open.name}`, (c) => startEncounter(c, open.id, [...pickedHeroes.map((k) => ({ name: k.name, characterId: k.characterId })), ...typed], () => book.newId()));
                onStarted();
              })()
            }
          >
            Start in tracker
          </button>
          <button
            type="button"
            onClick={() =>
              void ask(`Delete ${open.name}?`, { yes: "Delete" }).then((ok) => {
                if (!ok) return;
                void book.update(`Delete ${open.name}`, (c) => void (c.encounters = c.encounters.filter((x) => x.id !== open.id)));
                setOpenId(null);
              })
            }
          >
            Delete
          </button>
        </div>
        {startNote && (
          <p className="small" role="status">
            ⚠ {startNote}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="tab-body">
      <button type="button" className="primary" onClick={() => void create()}>
        + New encounter
      </button>
      <h2 className="play-group-head">
        <span className="section-title">Your encounters</span>
        <span className="section-note">{campaign.encounters.length}</span>
      </h2>
      {campaign.encounters.length === 0 && <p className="small">No encounters yet. The builder uses the GMG's Monster Budget: the total of the heroes' levels.</p>}
      <ul className="rows card-list encounter-cards">
        {campaign.encounters.map((e) => {
          const entries = e.monsters.flatMap((x) => {
            const m = campaign.monsters.find((y) => y.id === x.monsterId);
            return m ? [{ level: m.level, minion: m.minion, count: x.count, legendary: m.legendary !== undefined }] : [];
          });
          const budget = monsterBudget(e.heroLevels);
          const d = difficultyOf(encounterCost(entries, e.heroLevels), budget);
          const legendary = entries.some((x) => x.legendary);
          return (
            <li key={e.id} className="row-item">
              <button
                type="button"
                className="char-row"
                onClick={() => {
                  setOpenId(e.id);
                  setLevelsText(e.heroLevels.join(", "));
                }}
              >
                <span className="char-name">{e.name}</span>
                <span className="small">{entries.reduce((n, x) => n + x.count, 0)} monsters</span>
                <span className="badge pending">{legendary ? "Legendary" : budget > 0 ? `${d.difficulty.label} ${d.percent}%` : "no heroes"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The encounter's armor number: typed freely, saved on Enter or leaving the box (audit 2026-12-11: it saved, with an undo step, on every keystroke and couldn't be emptied). */
function ArmorInput({ name, value, onChange }: { name: string; value: number; onChange: (v: number) => void }) {
  const [typing, setTyping] = useState<string | null>(null);
  const text = typing ?? String(value);
  const commit = () => {
    const v = Math.trunc(Number(text));
    setTyping(null);
    if (text.trim() !== "" && Number.isFinite(v) && v !== value) onChange(Math.max(0, Math.min(MAX_DAMAGE_REDUCTION, v)));
  };
  return (
    <input
      className="small-input"
      inputMode="numeric"
      style={{ width: "3.5em" }}
      aria-label={`${name} armor`}
      value={text}
      onChange={(e) => setTyping(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      }}
    />
  );
}
