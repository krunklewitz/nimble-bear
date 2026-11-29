// The players' view of the fight: only the creatures, and the details, the GM chose to show.
import { useEffect, useState } from "react";
import type { RevealBoard } from "../platform/types";
import { usePlatform } from "./PlatformContext";

export function RevealedCreatures() {
  const { platform, ready } = usePlatform();
  const [board, setBoard] = useState<RevealBoard | null>(null);
  useEffect(() => (ready ? platform.onReveals(setBoard) : undefined), [platform, ready]);
  if (!board || board.creatures.length === 0) return null;
  return (
    <section className="card revealed" aria-label="Creatures the GM has shown">
      <details open>
        <summary>
          <strong>Creatures</strong> <span className="small">round {board.round}</span>
        </summary>
        <ul className="rows">
          {board.creatures.map((c) => (
            <li key={c.id} className="row-item">
              <div className="row space">
                <strong>{c.name}</strong>
                {c.status && <span className={`badge ${c.status === "Defeated" ? "fail" : c.status === "Unhurt" || c.status === "Standing" ? "pass" : "pending"}`}>{c.status}</span>}
              </div>
              {c.conditions && c.conditions.length > 0 && <div className="small">{c.conditions.join(", ")}</div>}
              {c.abilities?.map((a) => (
                <p key={a.name} className="small">
                  <strong>{a.name}</strong>
                  {a.text ? ` ${a.text}` : ""}
                </p>
              ))}
            </li>
          ))}
        </ul>
        {board.trimmed && <p className="small">Some ability text was shortened to fit Owlbear's room storage.</p>}
      </details>
    </section>
  );
}
