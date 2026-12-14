import { useEffect, useRef, useState } from "react";
import { overlaysFor, overlaysKey } from "../../app/tokenOverlays";
import { reloadToVersion } from "../../platform/updates";
import { usePlatform } from "../PlatformContext";
import { RoomProvider, useRoom } from "../RoomContext";
import { CampaignProvider, useCampaign } from "./CampaignContext";
import { CampaignTab } from "./CampaignTab";
import { SettingsTab } from "./SettingsTab";
import { EncountersTab } from "./EncountersTab";
import { MonstersTab } from "./MonstersTab";
import { PartyTab } from "./PartyTab";
import { TrackerTab } from "./TrackerTab";

type Tab = "tracker" | "party" | "encounters" | "monsters" | "campaign" | "settings";
const TABS: { id: Tab; label: string }[] = [
  { id: "tracker", label: "Tracker" },
  { id: "party", label: "Party" },
  { id: "encounters", label: "Encounters" },
  { id: "monsters", label: "Monsters" },
  { id: "campaign", label: "Campaign" },
  { id: "settings", label: "Settings" },
];

/** A character sheet to jump to from the GM tools (user request 2026-12-14: running an NPC hero in a fight). */
export interface SheetLink {
  id: string;
  name: string;
}

interface Props {
  version: string;
  onBack: () => void;
  /** The heroes on this computer, the one last opened first. The GM tools stay as they are while a sheet is open. */
  sheets?: SheetLink[];
  onOpenSheet?: (id: string) => void;
}

export function GmHome({ version, onBack, sheets = [], onOpenSheet }: Props) {
  return (
    <CampaignProvider version={version}>
      <RoomProvider>
        <GmTabs onBack={onBack} sheets={sheets} onOpenSheet={onOpenSheet} />
      </RoomProvider>
    </CampaignProvider>
  );
}

/**
 * The players' "Creatures" card was retired in Lab v0.9.45 (user decision 2026-12-12): its tick boxes went in
 * v0.8.10, so nothing new could reach it. Nothing is sent any more; a board left in the room by an older version
 * is cleared once when the GM tools open.
 */
function useRevealSync() {
  const { platform } = usePlatform();
  useEffect(() => void platform.publishReveals(null).catch(() => undefined), [platform]);
}

/**
 * Keeps linked monster tokens showing their HP bar and conditions (app/tokenOverlays.ts). Sent
 * once when the GM tools open (clearing any left from an earlier fight), then whenever what tokens
 * should show changes, or a map opens or tokens come and go.
 */
function useTokenOverlaySync() {
  const book = useCampaign();
  const { platform } = usePlatform();
  const room = useRoom();
  const sent = useRef<string | null>(null);
  const blocked = book.newerVersion !== null;
  const overlays = overlaysFor(book.get());
  const tokens = room.tokens.map((t) => t.id).sort().join(",");
  const key = `${room.sceneReady}|${tokens}|${overlaysKey(overlays)}`;
  useEffect(() => {
    if (blocked || key === sent.current) return;
    const t = setTimeout(() => {
      sent.current = key;
      void platform.setTokenOverlays(overlays).catch(() => (sent.current = null));
    }, 300);
    return () => clearTimeout(t);
    // `overlays` is rebuilt every render; `key` says when it really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, blocked, platform]);
}

function GmTabs({ onBack, sheets, onOpenSheet }: { onBack: () => void; sheets: SheetLink[]; onOpenSheet: ((id: string) => void) | undefined }) {
  const lastHero = sheets[0];
  const book = useCampaign();
  useRevealSync();
  useTokenOverlaySync();
  const [tab, setTab] = useState<Tab>(book.get().tracker.active ? "tracker" : "encounters");
  const undo = book.canUndo();

  return (
    <section className="screen gm" aria-labelledby="gm-title">
      {/* Sheet v3 (layout A): the same header as the character sheet, with buttons that say what they do. */}
      <div className="bar-row head-buttons">
        <button type="button" className="head-btn back" onClick={onBack} aria-label="Back to the main menu">
          ← Menu
        </button>
        {onOpenSheet && lastHero && (
          <button type="button" className="head-btn switch-btn" onClick={() => onOpenSheet(lastHero.id)} aria-label={`Open ${lastHero.name}'s sheet`} title={`Open ${lastHero.name}'s character sheet. The GM tools stay as they are.`}>
            ⇄ <span className="switch-name">{lastHero.name}</span>
          </button>
        )}
        {onOpenSheet && sheets.length > 1 && (
          <select className="head-btn switch-pick" aria-label="Open another character sheet" value="" onChange={(e) => e.target.value && onOpenSheet(e.target.value)}>
            <option value="">Other…</option>
            {sheets.slice(1).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        <span className="head-gap" />
        <button type="button" className="head-btn" disabled={!undo} title={undo ? `Undo: ${undo}` : "Nothing to undo"} aria-label={undo ? `Undo: ${undo}` : "Nothing to undo"} onClick={() => void book.undoLast()}>
          ↶ Undo
        </button>
        {!book.newerVersion && (
          <button
            type="button"
            className={`head-btn save-btn ${book.isUnsaved() ? "pending" : "pass"}`}
            title={book.isUnsaved() ? "There are changes since the campaign file was last saved. Opens the Campaign tab." : "Your campaign file is up to date. Opens the Campaign tab."}
            onClick={() => setTab("campaign")}
          >
            Campaign file <span className="save-state">{book.isUnsaved() ? "● not saved" : "✓ saved"}</span>
          </button>
        )}
      </div>
      <h1 id="gm-title" className="gm-title">
        GM tools
      </h1>
      {book.newerVersion && (
        <div className="banner error" role="alert">
          <p>{book.newerVersionMessage()}</p>
          <button type="button" className="primary" onClick={() => reloadToVersion(book.newerVersion ?? "")}>
            Reload
          </button>
        </div>
      )}
      {book.newerVersion ? null : (
        <>
          {book.loadError && <p className="banner error">{book.loadError}</p>}
          {book.saveError && (
            <p className="banner error" role="alert">
              Couldn't save the campaign to this browser: {book.saveError}. It keeps trying, but save your campaign file now{" "}
              <button type="button" className="link" onClick={() => setTab("campaign")}>
                (Campaign tab)
              </button>
              .
            </p>
          )}
          <GmTabBody tab={tab} setTab={setTab} />
        </>
      )}
    </section>
  );
}

function GmTabBody({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <>
      <nav className="tabs" role="tablist" aria-label="GM sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "current" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      {tab === "tracker" && <TrackerTab onPlan={() => setTab("encounters")} />}
      {tab === "party" && <PartyTab />}
      {tab === "encounters" && <EncountersTab onStarted={() => setTab("tracker")} onMonsters={() => setTab("monsters")} />}
      {tab === "monsters" && <MonstersTab />}
      {tab === "campaign" && <CampaignTab />}
      {tab === "settings" && <SettingsTab />}
    </>
  );
}
