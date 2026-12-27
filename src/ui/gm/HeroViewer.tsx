// A player's hero for the GM to look at, in and out of combat: their Combat, Character and Gear
// tabs as the player sees them, read-only (no rolling, nothing changes). Opened from the Party
// tab and the tracker. The hero is a copy the player's Nimble Bear sent, or one on this computer.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { KnownHero } from "../../app/heroCopies";
import { getContent } from "../../data/content";
import { derive } from "../../rules/derive";
import { conditionLabel } from "../../rules/play";
import { timeAgo } from "../format";
import { useKnownHeroes } from "../HeroCopiesContext";
import { AbilitiesTab, SkillsTab } from "../sheet/AbilitiesTab";
import { PlayTab } from "../sheet/PlayTab";
import { GearTab } from "../sheet/GearTab";

// The same tabs as the hero's own sheet (Lab sheet v2), without Hero (notes and backups are the player's).
type Tab = "play" | "abilities" | "skills" | "gear";
const TABS: { id: Tab; label: string }[] = [
  { id: "play", label: "Play" },
  { id: "abilities", label: "Reference" },
  { id: "skills", label: "Skills" },
  { id: "gear", label: "Gear" },
];
const nothing = () => undefined;

/** Shows the hero with this id, kept up to date as newer copies arrive. */
export function HeroViewer({ characterId, onClose }: { characterId: string; onClose: () => void }) {
  const { heroes, request } = useKnownHeroes();
  const hero = heroes.find((h) => h.characterId === characterId);
  // Ask the player's Nimble Bear for the latest version when it opens.
  useEffect(() => request(), [request]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="hero-viewer" role="dialog" aria-modal="true" aria-label={hero ? hero.name : "Hero"}>
      {hero ? <HeroSheet hero={hero} onClose={onClose} /> : <Missing onClose={onClose} />}
    </div>,
    document.body,
  );
}

function Missing({ onClose }: { onClose: () => void }) {
  return (
    <section className="tab-body">
      <button type="button" className="link" onClick={onClose}>
        ← Back
      </button>
      <p>This hero isn't here any more.</p>
    </section>
  );
}

function HeroSheet({ hero, onClose }: { hero: KnownHero; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("play");
  const content = getContent();
  let sheet: ReturnType<typeof derive> | null = null;
  let problem = "";
  try {
    sheet = derive(content, hero.character);
  } catch (e) {
    problem = e instanceof Error ? e.message : String(e);
  }
  const c = hero.character;
  return (
    <section className="sheet" aria-labelledby="hero-viewer-title">
      <header className="sticky-bar">
        <div className="bar-row">
          <button type="button" className="link back" onClick={onClose} aria-label="Back">
            ←
          </button>
          <h1 id="hero-viewer-title" className="bar-title">
            {c.name} {sheet?.cls && <span className="small">{sheet.cls.name} {sheet.level}</span>}
          </h1>
        </div>
        {hero.from === "player" && <p className="small hero-viewer-from">{`${hero.playerName || "A player"}'s hero · updated ${timeAgo(hero.asOf)}`}</p>}
        {sheet && (
          <div className="bar-row vitals-row">
            <span className="vital">
              <span className="vital-label">HP</span>
              <span className={sheet.dying || sheet.dead ? "warn" : ""}>
                {sheet.dead ? "Dead" : sheet.dying ? "Dying" : `${sheet.hp.current}/${sheet.hp.max}`}
                {sheet.hp.temp ? ` +${sheet.hp.temp}` : ""}
              </span>
            </span>
            <span className="vital">
              <span className="vital-label">Wounds</span>
              <span className={sheet.wounds.current > 0 ? "warn" : ""}>
                {sheet.wounds.current}/{sheet.wounds.max}
              </span>
            </span>
            <span className="vital">
              <span className="vital-label">Defense</span>
              <span>{sheet.defense.value}</span>
            </span>
          </div>
        )}
        {sheet && (sheet.resources.length > 0 || c.play.conditions.length > 0) && (
          <div className="bar-row chips">
            {sheet.resources.filter((r) => !(r.def.onlyWhenHeld && r.current === 0)).map((r) => (
              <span key={r.def.id} className="chip resource-chip">
                {r.def.name} {r.max >= 99 ? r.current : `${r.current}/${r.max}`}
              </span>
            ))}
            {c.play.conditions.length > 0 && <span className="chip warn-chip">{c.play.conditions.map((x) => conditionLabel(content.conditions.get(x.id)?.name ?? x.id, x.note)).join(", ")}</span>}
          </div>
        )}
        <nav className="tabs" role="tablist" aria-label="Hero sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "current" : ""} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      {!sheet ? (
        <p className="banner error">This hero can't be shown: {problem}</p>
      ) : !sheet.cls ? (
        <p className="tab-body">This hero has no class yet.</p>
      ) : (
        // Every control inside is switched off; roll and change buttons are hidden (styles.css).
        <fieldset className="tab-body readonly-sheet" disabled>
          {tab === "play" && <PlayTab sheet={sheet} character={c} update={nothing} onRoll={nothing} readOnly />}
          {tab === "abilities" && <AbilitiesTab sheet={sheet} character={c} update={nothing} onRoll={nothing} readOnly />}
          {tab === "skills" && <SkillsTab sheet={sheet} character={c} update={nothing} onRoll={nothing} readOnly />}
          {tab === "gear" && <GearTab sheet={sheet} character={c} update={nothing} onRoll={nothing} readOnly />}
        </fieldset>
      )}
    </section>
  );
}
