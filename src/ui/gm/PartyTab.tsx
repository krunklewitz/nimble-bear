// The GM's party view: every hero the players have open in Nimble Bear, as they play.
import { partyHeroes } from "../../app/party";
import { timeAgo } from "../format";
import { useRoom } from "../RoomContext";

export function PartyTab() {
  const room = useRoom();
  const heroes = partyHeroes(room.party);
  const players = room.party.filter((m) => !m.self && m.role !== "GM");
  const without = players.filter((m) => !m.hero);
  return (
    <div className="tab-body">
      {heroes.length === 0 ? (
        <p>No heroes shared yet. A hero shows up here while its player has it open in Nimble Bear.</p>
      ) : (
        <ul className="rows">
          {heroes.map((h) => (
            <li key={h.characterId} className="row-item party-hero">
              <div className="row space">
                <strong>{h.name}</strong>
                <span className="small">{h.playerName}</span>
              </div>
              <div className="small">
                Level {h.level} {[h.ancestry, h.className].filter(Boolean).join(" ")}
              </div>
              <div className="row">
                <span className={h.dead || h.dying ? "badge fail" : "badge pass"}>{h.dead ? "Dead" : h.dying ? "Dying" : `${h.hp}/${h.hpMax} HP`}</span>
                {h.tempHp > 0 && <span className="small">+{h.tempHp} temp</span>}
                <span className="small">
                  Wounds {h.wounds}/{h.woundsMax}
                </span>
              </div>
              {h.conditions.length > 0 && <div className="small">{h.conditions.join(", ")}</div>}
              <div className="small source">Updated {timeAgo(h.updatedAt)}</div>
            </li>
          ))}
        </ul>
      )}
      {without.length > 0 && <p className="small">In the room without a hero open: {without.map((m) => m.playerName).join(", ")}.</p>}
      <p className="small">Players share only this summary. Their full sheets stay on their own computers.</p>
    </div>
  );
}
