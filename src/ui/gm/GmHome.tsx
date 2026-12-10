import { useCallback, useEffect, useRef, useState } from "react";
import { boardKey, buildReveals } from "../../app/reveals";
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

export function GmHome({ version, onBack }: { version: string; onBack: () => void }) {
  return (
    <CampaignProvider version={version}>
      <RoomProvider>
        <GmTabs onBack={onBack} />
      </RoomProvider>
    </CampaignProvider>
  );
}

/**
 * Keeps the players' view of the fight (reveals) in step with the tracker: every change (the
 * round included) is sent half a second later. A change still waiting when the GM tools close
 * (the Owlbear popover is shut) is sent right away, and a failed send is tried again.
 */
function useRevealSync() {
  const book = useCampaign();
  const { platform } = usePlatform();
  const sent = useRef<string | null>(null);
  const pending = useRef<{ key: string; board: ReturnType<typeof buildReveals> } | null>(null);
  const [retry, setRetry] = useState(0);
  const campaign = book.get();

  const send = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    sent.current = p.key;
    void platform.publishReveals(p.board).catch(() => {
      sent.current = null;
      setTimeout(() => setRetry((n) => n + 1), 3000);
    });
  }, [platform]);

  const blocked = book.newerVersion !== null;
  useEffect(() => {
    // A campaign from a newer version isn't loaded here: leave the players' view alone.
    if (blocked) return;
    const board = buildReveals(campaign, new Date().toISOString());
    const key = boardKey(board);
    if (key === sent.current) {
      pending.current = null;
      return;
    }
    pending.current = { key, board };
    const t = setTimeout(send, 500);
    return () => clearTimeout(t);
  }, [campaign, send, retry, blocked]);

  // Closing the GM tools: send what is still waiting.
  useEffect(() => () => send(), [send]);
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

function GmTabs({ onBack }: { onBack: () => void }) {
  const book = useCampaign();
  useRevealSync();
  useTokenOverlaySync();
  const [tab, setTab] = useState<Tab>(book.get().tracker.active ? "tracker" : "encounters");
  const undo = book.canUndo();

  return (
    <section className="screen gm" aria-labelledby="gm-title">
      <div className="row space">
        <button type="button" className="link" onClick={onBack}>
          ← Characters
        </button>
        <span className="row">
          {undo && (
            <button type="button" className="mini" title={`Undo: ${undo}`} aria-label={`Undo: ${undo}`} onClick={() => void book.undoLast()}>
              ↶
            </button>
          )}
          <span className={`badge ${book.isUnsaved() ? "pending" : "pass"}`}>{book.isUnsaved() ? "Unsaved" : "Saved"}</span>
        </span>
      </div>
      <h1 id="gm-title">GM tools</h1>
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
