// The GM's party view: every hero the players have open in Nimble Bear, as they play, and the
// heroes the GM has copies of (or on this computer). Each one's sheet opens read-only.
import { useEffect, useState } from "react";
import { knownHeroFor } from "../../app/heroCopies";
import { heroActions, partyHeroes } from "../../app/party";
import { addToTracker, heroInFight } from "../../rules/tracker";
import { useConfirm } from "../Confirm";
import { useCampaign } from "./CampaignContext";
import { timeAgo } from "../format";
import { useKnownHeroes } from "../HeroCopiesContext";
import { useRoom } from "../RoomContext";
import { HeroViewer } from "./HeroViewer";
import { Pill, PlayGroup } from "../sheet/parts";

export function PartyTab() {
  const room = useRoom();
  const { heroes: known, copies, request } = useKnownHeroes();
  const ask = useConfirm();
  const book = useCampaign();
  const campaign = book.get();
  const [open, setOpen] = useState<string | null>(null);
  const fighting = campaign.tracker.active;
  /** "Add to tracker" (or "In the fight" once added). */
  const addButton = (name: string, characterId: string) =>
    heroInFight(campaign, { name, characterId }) ? (
      <span className="small">In the fight</span>
    ) : (
      <button type="button" className="mini" onClick={() => void book.update(`Add ${name} to the tracker`, (d) => addToTracker(d, [{ name, characterId }], () => book.newId()))}>
        {fighting ? "Add to fight" : "Add to tracker"}
      </button>
    );
  // Fresh copies of the open heroes when the tab is shown.
  useEffect(() => request(), [request]);
  const heroes = partyHeroes(room.party);
  const players = room.party.filter((m) => !m.self && m.role !== "GM");
  const without = players.filter((m) => !m.hero);
  const liveIds = new Set(heroes.map((h) => h.characterId));
  const saved = known.filter((k) => !liveIds.has(k.characterId));
  return (
    <div className="tab-body">
      <PlayGroup title="Heroes in play" note={heroes.length ? `${heroes.length} open now` : "none open now"}>
      {heroes.length === 0 ? (
        <p className="small">A hero shows up here while its player has it open in Nimble Bear.</p>
      ) : (
        <ul className="rows card-list">
          {heroes.map((h) => {
            const k = knownHeroFor({ characterId: h.characterId, name: h.name }, known);
            return (
              <li key={h.characterId} className="row-item party-hero">
                <div className="row space">
                  <strong>{h.name}</strong>
                  <span className="small">{h.playerName}</span>
                </div>
                <div className="small">
                  Level {h.level} {[h.ancestry, h.className].filter(Boolean).join(" ")}
                </div>
                <div className="row party-foot">
                  <span className={h.dead || h.dying ? "badge fail" : "badge pass"}>{h.dead ? "Dead" : h.dying ? "Dying" : `${h.hp}/${h.hpMax} HP`}</span>
                  {h.tempHp > 0 && <Pill>+{h.tempHp} temp HP</Pill>}
                  <Pill>
                    Wounds {h.wounds}/{h.woundsMax}
                  </Pill>
                  <span className="head-gap" />
                  {k && (
                    <button type="button" className="mini" onClick={() => setOpen(k.characterId)}>
                      Sheet
                    </button>
                  )}
                  {addButton(h.name, h.characterId)}
                </div>
                {h.combat && <div className="small">Round {h.combat.round} · {heroActions(h)}</div>}
                {h.conditions.length > 0 && <div className="small">{h.conditions.join(", ")}</div>}
                <div className="small source">Updated {timeAgo(h.updatedAt)}</div>
              </li>
            );
          })}
        </ul>
      )}
      {without.length > 0 && <p className="small">In the room without a hero open: {without.map((m) => m.playerName).join(", ")}.</p>}
      </PlayGroup>

      {saved.length > 0 && (
        <PlayGroup title="Other heroes" note="your copies of players' heroes, and heroes on this computer">
          <ul className="rows card-list party-saved">
            {saved.map((k) => (
              <li key={k.characterId} className="row-item">
                <span className="row-name">
                  <strong>{k.name}</strong> {k.from === "player" && <span className="small">{`${k.playerName || "a player"} · updated ${timeAgo(k.asOf)}`}</span>}
                </span>
                <button type="button" className="mini" onClick={() => setOpen(k.characterId)}>
                  Sheet
                </button>
                {addButton(k.name, k.characterId)}
                {k.from === "player" && copies && (
                  <button
                    type="button"
                    className="mini"
                    aria-label={`Forget ${k.name}`}
                    onClick={() => void ask(`Forget your copy of ${k.name}? It comes back the next time its player opens it.`, { yes: "Forget" }).then((ok) => (ok ? copies.remove(k.characterId) : undefined))}
                  >
                    Forget
                  </button>
                )}
              </li>
            ))}
          </ul>
        </PlayGroup>
      )}
      {open && <HeroViewer characterId={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
