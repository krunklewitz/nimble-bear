import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { isUnsaved } from "../app/library";
import { heroSummary, summaryKey } from "../app/party";
import { heroPayload } from "../app/heroCopies";
import { getContent } from "../data/content";
import { levelUpPlan } from "../rules/build";
import { derive } from "../rules/derive";
import type { Character } from "../rules/persistence/character";
import { fingerprint } from "../rules/persistence/canonical";
import { conditionLabel, endTurn, isOffTurn, setHitDiceRemaining, setResource, startTurn } from "../rules/play";
import { copyText, downloadTextFile } from "../platform/files";
import { timeAgo } from "./format";
import { useLibrary } from "./LibraryContext";
import { usePlatform } from "./PlatformContext";
import type { RollArea } from "../app/rolls";
import { HeroRolls, RollBar, RollModeButton, WithRoll } from "./HeroRolls";
import { AbilitiesTab, SkillsTab, unansweredChoices } from "./sheet/AbilitiesTab";
import { PlayTab } from "./sheet/PlayTab";
import { GearTab } from "./sheet/GearTab";
import { RollsTab } from "./sheet/RollsTab";
import { HpPanel } from "./sheet/HpPanel";
import { HeroTab, RestPanel } from "./sheet/HeroTab";
import { WoundsPanel } from "./sheet/WoundsPanel";

// Lab sheet v2 (approved 2026-12-10): Play, Abilities, Skills, Gear, Hero. Sheet v3 (layout A): Abilities is "Reference".
type Tab = "play" | "abilities" | "skills" | "gear" | "rolls" | "hero";
const TABS: { id: Tab; label: string }[] = [
  // "Play" since sheet v3 (layout A): it also holds always-on and out-of-combat options.
  { id: "play", label: "Play" },
  // Reading only: everything with a button is on Play. The id stays, so the remembered tab still opens.
  { id: "abilities", label: "Reference" },
  { id: "skills", label: "Skills" },
  { id: "gear", label: "Gear" },
  // Simple dice and the roll log (Lab, user request 2026-12-11).
  { id: "rolls", label: "Rolls" },
  { id: "hero", label: "Hero" },
];
/** What each tab rolls, for the "Next roll" strip in the header. */
const ROLL_AREAS: Partial<Record<Tab, RollArea[]>> = { play: ["attack"], skills: ["save", "check"] };
const NO_AREAS: RollArea[] = [];
const TAB_KEY = "nimble-bear-lab:sheet-tab";
// Remembered per hero, so a new hero opens on Play.
const loadTab = (id: string): Tab => {
  try {
    const t = localStorage.getItem(`${TAB_KEY}:${id}`);
    return TABS.some((x) => x.id === t) ? (t as Tab) : "play";
  } catch {
    return "play";
  }
};

interface Props {
  id: string;
  onBack: () => void;
  /** GM only: jumps to the GM tools and keeps this sheet as it is, to come back to (user request 2026-12-14). */
  onGm?: (() => void) | undefined;
  onSnapshots: (id: string) => void;
  onLevelUp: (id: string) => void;
}

export function CharacterSheet({ id, onBack, onGm, onSnapshots, onLevelUp }: Props) {
  const { library } = useLibrary();
  const { platform } = usePlatform();
  const content = getContent();
  const [tab, setTabState] = useState<Tab>(() => loadTab(id));
  const [panel, setPanel] = useState<"none" | "hp" | "wounds" | "rest" | "save" | "ended" | "delete">("none");
  const [message, setMessage] = useState("");
  const entry = library.get(id);
  const character = entry?.status === "ok" ? entry.character : null;
  const sheet = character ? derive(content, character) : null;

  // Share this hero with the GM (party summary), a moment after each change. Withdrawn when the
  // hero is gone (deleted) and when the player leaves the sheet.
  const sent = useRef("");
  useEffect(() => {
    if (!character || !sheet) {
      if (sent.current) {
        sent.current = "";
        void platform.publishHero(null).catch(() => undefined);
      }
      return;
    }
    const summary = heroSummary(content, character, sheet, new Date().toISOString());
    const key = summaryKey(summary);
    if (key === sent.current) return;
    const t = setTimeout(() => {
      sent.current = key;
      void platform.publishHero(summary).catch(() => (sent.current = ""));
    }, 400);
    return () => clearTimeout(t);
  }, [character, sheet, content, platform]);
  useEffect(
    () => () => {
      // Leaving the sheet (or a remount): withdraw, and let the next mount send it again.
      sent.current = "";
      void platform.publishHero(null).catch(() => undefined);
    },
    [platform],
  );

  // Send the whole hero to the GM (app/heroCopies.ts): a couple of seconds after it changes, and
  // whenever the GM asks. Broadcast messages only; nothing is stored in the room.
  const latest = useRef<Character | null>(null);
  useEffect(() => {
    latest.current = character;
  }, [character]);
  const sheetSent = useRef("");
  const playerName = useRef("");
  useEffect(() => {
    void platform.getPlayerName().then((n) => (playerName.current = n), () => undefined);
  }, [platform]);
  const sendSheet = useCallback(
    (force: boolean) => {
      const c = latest.current;
      if (!c) return;
      const key = `${c.id}:${c.revision}:${c.updatedAt}`;
      if (!force && key === sheetSent.current) return;
      sheetSent.current = key;
      void platform.sendHeroSheet(heroPayload(c, playerName.current, new Date().toISOString())).catch(() => (sheetSent.current = ""));
    },
    [platform],
  );
  useEffect(() => {
    if (!character) return;
    const t = setTimeout(() => sendSheet(false), 2000);
    return () => clearTimeout(t);
  }, [character, sendSheet]);
  useEffect(() => platform.onHeroSheetRequest(() => sendSheet(true)), [platform, sendSheet]);

  const setTab = (t: Tab) => {
    setTabState(t);
    try {
      localStorage.setItem(`${TAB_KEY}:${id}`, t);
    } catch {
      /* per-device convenience */
    }
  };

  if (!character || !sheet || entry?.status !== "ok") {
    return (
      <section className="screen">
        <p>This character isn't on this computer.</p>
        <button type="button" onClick={onBack}>
          Back to characters
        </button>
      </section>
    );
  }

  const unsaved = isUnsaved(entry);
  const update = (label: string, fn: (d: Character) => void) => library.update(id, fn, label);
  const undo = library.undoLabel(id);
  const combat = character.play.combat;

  const save = async () => {
    const { fileName, text } = await library.saveToFile(id);
    downloadTextFile(fileName, text);
    setMessage(`Saved ${fileName} to your Downloads folder.`);
    void platform.notify(`Saved ${fileName}`, "SUCCESS");
  };

  const deleteDialog = panel === "delete" && (
    <div className="dialog-backdrop" role="presentation" onClick={() => setPanel("none")}>
      <div className="dialog" role="dialog" aria-label="Remove character" onClick={(e) => e.stopPropagation()}>
        <p>Remove {character.name} from this computer? A snapshot is kept, and your saved files aren't touched.</p>
        <div className="row">
          <button type="button" className="danger" onClick={() => void library.deleteCharacter(id).then(onBack)}>
            Remove
          </button>
          <button type="button" onClick={() => setPanel("none")}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );

  if (!sheet.cls) {
    return (
      <section className="screen">
        <button type="button" className="head-btn back" aria-label="Back to the main menu" onClick={onBack}>
          ← Menu
        </button>
        <h1>{character.name}</h1>
        <p className="card">This is a test character from before classes existed (Phase 2), so there's no sheet to show. Make a new hero from the character list.</p>
        <button type="button" className="danger" onClick={() => setPanel("delete")}>
          Remove from this computer
        </button>
        {deleteDialog}
      </section>
    );
  }

  const hpPct = Math.max(0, Math.min(100, (sheet.hp.current / Math.max(1, sheet.hp.max)) * 100));
  const offTurn = isOffTurn(character);
  // A short reminder beside the chips: what's left this turn.
  const hint = !combat.active ? "" : offTurn ? "Others' turns" : combat.actions === 0 ? "No actions left: End turn" : `${combat.actions} action${combat.actions === 1 ? "" : "s"} left`;

  return (
    <HeroRolls character={character} sheet={sheet} areas={ROLL_AREAS[tab] ?? NO_AREAS}>
    <section className="sheet" aria-labelledby="sheet-title">
      {/* Sticky header (Lab sheet v2, approved 2026-12-10): name and one line about the hero; HP bar, actions and End
          turn; chips for Defense, Wounds, resources and conditions with a hint; then the tabs. */}
      <header className="sticky-bar sheet-head">
        {/* Sheet v3 (layout A): every header button says what it does. */}
        <div className="bar-row head-buttons">
          <button type="button" className="head-btn back" onClick={onBack} aria-label="Back to the main menu">
            ← Menu
          </button>
          {onGm && (
            <button type="button" className="head-btn switch-btn" onClick={onGm} title="Go to the GM tools. This sheet stays as it is.">
              ⇄ GM tools
            </button>
          )}
          <span className="head-gap" />
          <button type="button" className="head-btn" disabled={!undo} onClick={() => library.undo(id)} title={undo ? `Undo: ${undo}` : "Nothing to undo"} aria-label={undo ? `Undo: ${undo}` : "Nothing to undo"}>
            ↶ Undo
          </button>
          <button
            type="button"
            className={`head-btn save-btn ${unsaved ? "pending" : "pass"}`}
            onClick={() => setPanel(panel === "save" ? "none" : "save")}
            aria-expanded={panel === "save"}
            title={unsaved ? "Changes since your last file save are only in this browser" : "Your character file is up to date"}
          >
            Save file <span className="save-state">{unsaved ? "● not saved" : "✓ saved"}</span>
          </button>
          <button type="button" className="head-btn rest-btn" onClick={() => setPanel("rest")}>
            ⛺ Rest
          </button>
        </div>
        <div className="name-row">
          <h1 id="sheet-title" className="bar-title hero-name">
            {character.name}
          </h1>
          <RollModeButton />
        </div>
        <p className="hero-line small">
          {[sheet.ancestry?.name, `${sheet.cls.name} ${sheet.level}`, `Speed ${sheet.speed}`, `Hit Dice ${sheet.hitDice.die}`].filter(Boolean).join(" · ")}
        </p>

        <div className="bar-row vitals-row">
          <button
            type="button"
            className={`hp-meter ${sheet.dead || sheet.dying ? "dying" : sheet.bloodied ? "bloodied" : ""}`}
            style={{ "--hp": `${hpPct}%` } as CSSProperties}
            onClick={() => setPanel("hp")}
            aria-label={`HP ${sheet.hp.current} of ${sheet.hp.max}. Change HP`}
          >
            <span className="hp-num">
              ♡ {sheet.hp.current}/{sheet.hp.max} <small>{sheet.dead ? "Dead" : sheet.dying ? "Dying" : sheet.hp.temp ? `HP +${sheet.hp.temp} temp` : "HP"}</small>
            </span>
            <span className="hp-pm" aria-hidden="true">
              ±
            </span>
          </button>
          {combat.active && (
            <>
              <span className="pips action-pips" role="group" aria-label={`${combat.actions} actions left`}>
                {Array.from({ length: Math.max(3, combat.actions) }, (_, i) => {
                  const on = i < combat.actions;
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`pip big ${on ? "on" : ""}`}
                      aria-label={on ? "Spend an action" : "Gain an action"}
                      title={on ? "Spend an action" : "Get an action back"}
                      onClick={() => update(on ? "Spend action" : "Gain action", (d) => void (d.play.combat.actions = on ? i : i + 1))}
                    />
                  );
                })}
              </span>
              {offTurn ? (
                <button type="button" className="primary turn-btn" onClick={() => update("Start my turn", (d) => startTurn(d, sheet))}>
                  Start my turn
                </button>
              ) : (
                <button type="button" className="primary turn-btn" onClick={() => update("End turn", (d) => endTurn(d, sheet))}>
                  End turn
                </button>
              )}
            </>
          )}
        </div>

        <div className="bar-row chips">
          <span className="chip stat-chip" title={`Defense: ${sheet.defense.parts.map((p) => `${p.label} ${p.value}`).join(", ")}`} aria-label={`Defense ${sheet.defense.value}`}>
            <span className="chip-label">Defense</span> {sheet.defense.value}
          </span>
          <button type="button" className="chip stat-chip" onClick={() => setPanel("wounds")} aria-label={`Wounds ${sheet.wounds.current} of ${sheet.wounds.max}. Change Wounds`}>
            <span className="chip-label">Wounds</span> <span className={sheet.wounds.current > 0 ? "warn" : ""}>{sheet.wounds.current}/{sheet.wounds.max}</span>
          </button>
          {/* Hit Dice by hand (user request 2026-12-14: some abilities spend them in combat). */}
          <span className="chip resource-chip hit-dice-chip">
            <button type="button" aria-label="Spend 1 Hit Die" disabled={sheet.hitDice.remaining <= 0} onClick={() => update("Hit Dice −1", (d) => setHitDiceRemaining(d, sheet, sheet.hitDice.remaining - 1))}>
              −
            </button>
            <span className="chip-label">Hit Dice</span> {sheet.hitDice.remaining}/{sheet.hitDice.max}
            <button type="button" aria-label="Add 1 Hit Die" disabled={sheet.hitDice.remaining >= sheet.hitDice.max} onClick={() => update("Hit Dice +1", (d) => setHitDiceRemaining(d, sheet, sheet.hitDice.remaining + 1))}>
              +
            </button>
          </span>
          {/* Set-aside dice (Fury Dice, Judgment Dice): their values; they're rolled and spent at the top of the Play tab. */}
          {sheet.resources.filter((r) => r.pool).map((r) => (
            <button key={r.def.id} type="button" className="chip stat-chip" aria-label={`${r.def.name}: ${r.pool?.faces.join(", ") || "none"}. Open the Play tab`} onClick={() => setTab("play")}>
              <span className="chip-label">{r.def.name}</span> {r.pool?.faces.length ? r.pool.faces.join(" ") : "none"}
            </button>
          ))}
          {sheet.resources.filter((r) => !r.pool).map((r) => (
            <span key={r.def.id} className="chip resource-chip">
              <button type="button" aria-label={`Spend 1 ${r.def.name}`} onClick={() => update(`${r.def.name} −1`, (d) => setResource(d, sheet, r.def.id, r.current - 1))}>
                −
              </button>
              <span className="chip-label">{r.def.name}</span> {r.max >= 99 ? r.current : `${r.current}/${r.max}`}
              <button type="button" aria-label={`Add 1 ${r.def.name}`} onClick={() => update(`${r.def.name} +1`, (d) => setResource(d, sheet, r.def.id, r.current + 1))}>
                +
              </button>
            </span>
          ))}
          {character.play.conditions.length > 0 && (
            <span className="chip warn-chip" title="Conditions">
              {character.play.conditions.map((c) => conditionLabel(content.conditions.get(c.id)?.name ?? c.id, c.note)).join(", ")}
            </span>
          )}
          {hint && <span className="turn-hint small">{hint}</span>}
        </div>

        {panel === "save" && (
          <div className="save-panel" role="region" aria-label="Saving">
            <p className="small">
              {unsaved ? "Changes since your last file save are only in this browser." : `Saved to a file ${timeAgo(entry.meta.lastSavedAt)}.`} Fingerprint <code>{entry.checksum ? fingerprint(entry.checksum) : "…"}</code>
            </p>
            <div className="row">
              <button type="button" className="primary" onClick={() => void save()}>
                Save character file
              </button>
              <button type="button" onClick={() => void library.endSession(id).then(() => setPanel("ended"))}>
                End session
              </button>
            </div>
            {unsaved && <p className="small">Ending a session without saving keeps everything in this browser only.</p>}
            {message && <p className="small">{message}</p>}
          </div>
        )}
        {panel === "ended" && <p className="save-panel small">Session ended{unsaved ? " (your latest changes aren't in a file yet)" : ""}. You can close Owlbear.</p>}

        <nav className="tabs" role="tablist" aria-label="Sheet sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "current" : ""} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        {/* Under the tabs, so it stays in reach while the cards scroll and the tabs don't move (user request 2026-12-16). */}
        <RollBar character={character} sheet={sheet} />
      </header>

      {library.storageError && <p className="banner error">Couldn't save to this browser: {library.storageError}. Save your character file now.</p>}
      {sheet.warnings.map((w) => (
        <p key={w} className="banner error">
          {w}
        </p>
      ))}

      {tab !== "abilities" && unansweredChoices(sheet).length > 0 && (
        <p className="banner attention-banner">
          You have {unansweredChoices(sheet).length === 1 ? "a choice" : `${unansweredChoices(sheet).length} choices`} to make.{" "}
          <button type="button" className="link" onClick={() => setTab("abilities")}>
            Choose on the Reference tab
          </button>
        </p>
      )}

        <WithRoll>
          {(onRoll) => (
      <div className="tab-body">
        {tab === "play" && <PlayTab sheet={sheet} character={character} update={update} onRoll={onRoll} />}
        {tab === "abilities" && <AbilitiesTab sheet={sheet} character={character} update={update} onRoll={onRoll} />}
        {tab === "skills" && <SkillsTab sheet={sheet} character={character} update={update} onRoll={onRoll} />}
        {tab === "gear" && <GearTab sheet={sheet} character={character} update={update} onRoll={onRoll} />}
        {tab === "rolls" && <RollsTab character={character} />}
        {tab === "hero" && (
          <HeroTab
            sheet={sheet}
            character={character}
            update={update}
            canLevelUp={levelUpPlan(content, character, sheet) !== null}
            onLevelUp={() => onLevelUp(id)}
            onSnapshots={() => onSnapshots(id)}
            onCopy={async () => {
              try {
                await copyText(await library.fileText(id));
                setMessage("Copied the character file as text. This doesn't replace saving a file.");
                void platform.notify("Copied the character file as text. This doesn't replace saving a file.").catch(() => undefined);
              } catch {
                setMessage("Couldn't copy to the clipboard.");
                void platform.notify("Couldn't copy to the clipboard. Use Save file instead.", "WARNING").catch(() => undefined);
              }
            }}
            onDelete={() => setPanel("delete")}
          />
        )}
      </div>
          )}
        </WithRoll>

      {panel === "wounds" && <WoundsPanel sheet={sheet} update={update} onClose={() => setPanel("none")} />}
      {panel === "rest" && <RestPanel sheet={sheet} character={character} update={update} onClose={() => setPanel("none")} />}
      {panel === "hp" && <HpPanel sheet={sheet} character={character} update={update} onClose={() => setPanel("none")} />}
      {deleteDialog}
    </section>
    </HeroRolls>
  );
}
