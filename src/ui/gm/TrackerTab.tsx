import { useEffect, useState } from "react";
import { knownHeroFor, type KnownHero } from "../../app/heroCopies";
import { heroActions, heroFor, heroStatus, partyHeroes, playerHeroes } from "../../app/party";
import { abilityLabel } from "../../app/reveals";
import { getContent } from "../../data/content";
import { derive } from "../../rules/derive";
import type { HeroSummary } from "../../platform/types";
import type { Combatant, Monster } from "../../rules/persistence/campaign";
import { addCombatant, addCondition, addHeroes, heroesOnly, setTokenShows, damageAfterArmor, damageCombatant, damageTakenWithoutHp, endEncounter, healCombatant, isBloodied, linkToken, moveCombatant, NOTHING_REVEALED, setReveal, statusWord, type Reveal, nextRound, removeCombatant, removeCondition, setDefeated, startLastStand, toggleDone } from "../../rules/tracker";
import { conditionLabel, conditionTakesX } from "../../rules/play";
import { useConfirm } from "../Confirm";
import { useKnownHeroes } from "../HeroCopiesContext";
import { HeroViewer } from "./HeroViewer";
import { timeAgo } from "../format";
import { usePlatform } from "../PlatformContext";
import { RollLogView } from "../RollDialog";
import { useRoom } from "../RoomContext";
import { useCampaign } from "./CampaignContext";
import { ARMOR_LABEL, MonsterDetails } from "./MonstersTab";

/** The token link for one combatant: link the selected token, find it on the map, or unlink. */
function TokenLink({ c }: { c: Combatant }) {
  const book = useCampaign();
  const { platform } = usePlatform();
  const room = useRoom();
  const [note, setNote] = useState("");
  if (!room.sceneReady) return c.tokenId ? <p className="small">Linked to a token (open its map to find it).</p> : null;
  const token = c.tokenId ? room.tokens.find((t) => t.id === c.tokenId) : undefined;
  const link = async () => {
    const picked = await platform.getSelectedTokens();
    if (picked.length !== 1 || !picked[0]) {
      setNote(picked.length ? "Select just one token on the map." : "Select the token on the map first, then press Link.");
      return;
    }
    const t = picked[0];
    setNote("");
    void book.update(`Link ${c.name} to ${t.name}`, (d) => linkToken(d, c.id, t.id));
  };
  return (
    <div className="row">
      {token ? (
        <>
          <span className="small">Token: {token.name}</span>
          <button type="button" className="mini" onClick={() => void platform.focusToken(token.id)}>
            Find on map
          </button>
          <button type="button" className="mini" onClick={() => void book.update(`Unlink ${c.name}`, (d) => linkToken(d, c.id, undefined))}>
            Unlink
          </button>
        </>
      ) : (
        <>
          {c.tokenId && <span className="small">Its token isn't on this map.</span>}
          <button type="button" className="mini" onClick={() => void link()}>
            Link selected token
          </button>
        </>
      )}
      {note && <span className="small">{note}</span>}
      {c.kind === "monster" && c.tokenId && <TokenShows c={c} />}
    </div>
  );
}

/** What a linked monster's token shows everyone on the map. */
function TokenShows({ c }: { c: Combatant }) {
  const book = useCampaign();
  const shows = c.tokenShows ?? { hp: true, conditions: true };
  const hasHp = !c.minion && c.hpMax !== undefined && c.hpMax > 0;
  const set = (label: string, change: Partial<typeof shows>) => void book.update(`${label}: ${c.name}`, (d) => setTokenShows(d, c.id, change));
  return (
    <span className="row">
      <span className="small">On its token:</span>
      {hasHp && (
        <label className="option compact">
          <input type="checkbox" checked={shows.hp} onChange={() => set(shows.hp ? "Hide HP bar" : "Show HP bar", { hp: !shows.hp })} />
          <span>HP bar</span>
        </label>
      )}
      <label className="option compact">
        <input type="checkbox" checked={shows.conditions} onChange={() => set(shows.conditions ? "Hide conditions on token" : "Show conditions on token", { conditions: !shows.conditions })} />
        <span>Conditions</span>
      </label>
    </span>
  );
}

/** What players see about this monster: nothing until the GM ticks something. */
function RevealControls({ c, monster }: { c: Combatant; monster: Monster | undefined }) {
  const book = useCampaign();
  const r = c.reveal ?? NOTHING_REVEALED;
  const set = (label: string, next: Reveal) => void book.update(`${label}: ${c.name}`, (d) => setReveal(d, c.id, next));
  const box = (key: "name" | "status" | "conditions", label: string) => (
    <label className="option compact">
      <input type="checkbox" checked={r[key]} onChange={(e) => set(`${e.target.checked ? "Show" : "Hide"} ${key}`, { ...r, [key]: e.target.checked })} />
      <span>{label}</span>
    </label>
  );
  const shown = c.reveal !== undefined;
  return (
    <details className="reveal">
      <summary className="small">{shown ? "👁 Shown to players" : "Show to players"}</summary>
      {box("name", `Name (otherwise "Unknown creature")`)}
      {box("status", `How it's doing, in a word (now: ${statusWord(c)}; no HP numbers)`)}
      {box("conditions", "Its conditions")}
      {(monster?.abilities ?? []).length > 0 && (
        <fieldset className="choice">
          <legend className="small">Abilities (name and text)</legend>
          {(monster?.abilities ?? []).map((a) => (
            <label key={a.name} className="option compact">
              <input
                type="checkbox"
                checked={r.abilities.includes(a.name)}
                onChange={(e) => set(`${e.target.checked ? "Show" : "Hide"} ${a.name}`, { ...r, abilities: e.target.checked ? [...r.abilities, a.name] : r.abilities.filter((x) => x !== a.name) })}
              />
              <span>{abilityLabel(a.name)}</span>
            </label>
          ))}
        </fieldset>
      )}
      {shown && (
        <button type="button" className="mini" onClick={() => set("Hide all", NOTHING_REVEALED)}>
          Hide everything
        </button>
      )}
      <p className="small">Players only get what is ticked here; HP numbers, armor, notes and other abilities stay on your computer.</p>
    </details>
  );
}

/** "12/20 HP · Wounds 1/6 · updated 2 h ago" from a saved copy, for a hero whose player isn't sharing right now. */
function savedStatus(k: KnownHero): string {
  try {
    const s = derive(getContent(), k.character);
    const hp = s.dead ? "Dead" : s.dying ? "Dying" : `${s.hp.current}/${s.hp.max} HP${s.hp.temp ? ` (+${s.hp.temp} temp)` : ""}`;
    return [hp, `Wounds ${s.wounds.current}/${s.wounds.max}`, k.from === "player" ? `updated ${timeAgo(k.asOf)}` : ""].filter(Boolean).join(" · ");
  } catch {
    return "hero";
  }
}

function CombatantRow({ c, first, last, hero, known, onSheet }: { c: Combatant; first: boolean; last: boolean; hero: HeroSummary | undefined; known: KnownHero | undefined; onSheet: (id: string) => void }) {
  const book = useCampaign();
  const room = useRoom();
  const ask = useConfirm();
  const selected = c.tokenId !== undefined && room.selection.includes(c.tokenId);
  const tookWithoutHp = damageTakenWithoutHp(c);
  const monster = c.monsterId ? book.get().monsters.find((m) => m.id === c.monsterId) : undefined;
  const [amount, setAmount] = useState("");
  const [crit, setCrit] = useState(false);
  const [condition, setCondition] = useState("");
  /** The X of "Empowered X" / "Weakened X" being added. */
  const [conditionX, setConditionX] = useState("1");
  // One Damage box: a positive number is damage, a negative one healing.
  const value = Math.trunc(Number(amount.replace(/[−–]/g, "-")) || 0);
  const n = Math.max(0, value);
  const hasHp = !c.minion && c.hpMax !== undefined;
  const canHeal = !c.minion && c.hp !== undefined && (c.hpMax !== undefined || c.hp < 0);
  const act = (label: string, fn: Parameters<typeof book.update>[1]) => void book.update(`${label}: ${c.name}`, fn);
  const apply = () => {
    if (value > 0) act(`Damage ${value}${crit ? " (crit)" : ""}`, (d) => void damageCombatant(d, c.id, value, crit));
    else if (value < 0 && canHeal) act(`Heal ${-value}`, (d) => healCombatant(d, c.id, -value));
    else return;
    setAmount("");
    setCrit(false);
  };
  const conditions = getContent().conditions;

  return (
    <li className={`row-item combatant ${c.defeated ? "defeated" : ""} ${c.done ? "done" : ""} ${selected ? "selected" : ""}`}>
      {/* Who has acted this round (user request, v0.8.9: the old checkbox was easy to miss).
          Cleared for everyone by Next round. */}
      <button type="button" className={`acted-btn ${c.done ? "acted" : ""}`} aria-pressed={c.done} aria-label={`${c.name} has acted this round`} title={c.done ? "Acted this round (press to undo)" : "Press when it has acted"} onClick={() => act(c.done ? "Not acted" : "Acted", (d) => toggleDone(d, c.id))}>
        {c.done ? "✓ Acted" : "To act"}
      </button>
      <details open={selected || undefined}>
        <summary>
          <span className="row-name">
            {c.tokenId ? "🔗 " : ""}
            {c.name}
            {c.defeated ? " ✝" : ""}
          </span>
          {hasHp && c.hp !== undefined && (
            <strong className={`hp-pill ${c.defeated ? "out" : isBloodied(c) || c.lastStand ? "low" : ""}`} aria-hidden="true">
              {c.hp}/{c.hpMax} HP
            </strong>
          )}
          <span className="row-meta">
            {[
              c.kind === "hero" ? (hero ? [heroActions(hero), heroStatus(hero), `updated ${timeAgo(hero.updatedAt || null)}`].filter(Boolean).join(" · ") : known ? savedStatus(known) : "hero") : c.minion ? "minion" : tookWithoutHp !== undefined ? (tookWithoutHp > 0 ? `−${tookWithoutHp} (no HP set)` : "no HP set") : c.hp !== undefined && !hasHp ? `${c.hp} HP` : "",
c.lastStand ? "LAST STAND" : isBloodied(c) ? "BLOODIED" : "", ARMOR_LABEL[c.armor], c.conditions.join(", ")].filter(Boolean).join(" · ")}
          </span>
        </summary>
        {c.kind === "monster" && (
          <>
            <TokenLink c={c} />
            {hasHp && c.hp !== undefined && c.hpMax !== undefined && (
              // Like the character sheet's HP bar: −1 / HP / +1 (user request, v0.8.8).
              <div className="row vitals-row monster-hp">
                <button type="button" className="mini" aria-label={`${c.name} loses 1 HP`} onClick={() => act("Lose 1 HP", (d) => void damageCombatant(d, c.id, 1, true))}>
                  −1
                </button>
                <span className={`hp-btn ${isBloodied(c) ? "bloodied" : ""} ${c.lastStand ? "dying" : ""}`} aria-label={`${c.name}: HP ${c.hp} of ${c.hpMax}`}>
                  <span className="hp-num">
                    {c.hp}/{c.hpMax}
                  </span>
                  <span className="hp-label">{c.defeated ? "Defeated" : c.lastStand ? "Last Stand" : isBloodied(c) ? "Bloodied" : "HP"}</span>
                  <span className="hp-track" aria-hidden="true">
                    <span style={{ width: `${c.hpMax > 0 ? Math.max(0, Math.min(100, (c.hp / c.hpMax) * 100)) : 0}%` }} />
                  </span>
                </span>
                <button type="button" className="mini" aria-label={`${c.name} heals 1 HP`} onClick={() => act("Heal 1", (d) => healCombatant(d, c.id, 1))}>
                  +1
                </button>
              </div>
            )}
            <div className="row">
              <label className="row damage-entry">
                <span>Damage</span>
                <input
                  className="small-input"
                  inputMode="numeric"
                  aria-label={`Damage to ${c.name}`}
                  title="Press Enter. A negative number heals."
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    apply();
                  }}
                  placeholder="0"
                />
              </label>
              <label className="option compact">
                <input type="checkbox" checked={crit} onChange={(e) => setCrit(e.target.checked)} />
                <span>Crit</span>
              </label>
              <span className="small">Enter to apply{canHeal ? "; −5 heals 5" : ""}</span>
            </div>
            {n > 0 && c.armor !== "none" && (
              <p className="small">
                {ARMOR_LABEL[c.armor]}: takes {damageAfterArmor(n, c.armor, crit)}
                {crit ? " (crits ignore armor)" : ""}.
              </p>
            )}
            {/* Its actions right under Damage (user request, v0.8.9). */}
            {monster && <MonsterDetails m={monster} who={c.name} />}
            {tookWithoutHp !== undefined && <p className="small">No HP was set for it, so the tracker counts the damage it has taken (after armor). Mark it Defeated when it falls.</p>}
            {c.minion && <p className="small">Minion: any damage kills it. Its attacks use one damage die, can't crit, miss on a 1 and ignore advantage (Core p.15; GMG p.6).</p>}
            {c.legendary && (
              <p className="small">
                {c.lastStand
                  ? "Last Stand: it is Dying, and dies when these HP are gone (GMG p.39)."
                  : isBloodied(c)
                    ? "Bloodied: its Bloodied ability is now active (GMG p.39)."
                    : "Legendary: acts after each hero's turn; Bloodied at half HP (GMG p.39)."}
                {!c.lastStand && c.lastStandHp !== undefined && ` At 0 HP its Last Stand starts by itself: it is Dying with ${c.lastStandHp} HP, and dies when they are gone.`}
              </p>
            )}
            {c.legendary && !c.lastStand && c.lastStandHp !== undefined && (
              <button type="button" className="mini" onClick={() => act("Last Stand", (d) => startLastStand(d, c.id))}>
                Start Last Stand now
              </button>
            )}
          </>
        )}
        {c.kind === "hero" && (
          <p className="small">
            {hero
              ? `${hero.name}: level ${hero.level} ${[hero.ancestry, hero.className].filter(Boolean).join(" ")}. HP, Wounds and conditions update as they play.`
              : known
                ? "HP and Wounds as of the last copy of this hero. They update while the player has it open in Nimble Bear."
                : "Heroes track their own HP on their sheets. When the player has this hero open in Nimble Bear, its HP shows here."}
          </p>
        )}
        {c.kind !== "monster" && <TokenLink c={c} />}
        <div className="chips">
          {c.conditions.map((x) => (
            <span key={x} className="chip">
              {x}
              <button type="button" aria-label={`Remove ${x} from ${c.name}`} onClick={() => act(`Remove ${x}`, (d) => removeCondition(d, c.id, x))}>
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="row">
          <select aria-label={`Condition for ${c.name}`} value={condition} onChange={(e) => setCondition(e.target.value)}>
            <option value="">Add a condition…</option>
            {[...conditions.values()].map((x) => (
              <option key={x.id} value={x.name}>
                {x.name}
              </option>
            ))}
          </select>
          {conditionTakesX(condition) && <input className="small-input" type="number" min={1} max={99} aria-label={`X for ${condition}`} value={conditionX} onChange={(e) => setConditionX(e.target.value)} />}
          <button
            type="button"
            disabled={!condition}
            onClick={() => {
              const label = conditionTakesX(condition) ? conditionLabel(condition, String(Math.max(1, Math.min(99, Math.floor(Number(conditionX)) || 1)))) : condition;
              act(`Add ${label}`, (d) => addCondition(d, c.id, label));
              setCondition("");
              setConditionX("1");
            }}
          >
            Add
          </button>
        </div>
        {c.kind === "monster" && <RevealControls c={c} monster={monster} />}
        <div className="row">
          <button type="button" className="mini" disabled={first} aria-label={`Move ${c.name} up`} onClick={() => act("Move up", (d) => moveCombatant(d, c.id, -1))}>
            ↑
          </button>
          <button type="button" className="mini" disabled={last} aria-label={`Move ${c.name} down`} onClick={() => act("Move down", (d) => moveCombatant(d, c.id, 1))}>
            ↓
          </button>
          {c.kind === "monster" && (
            <button type="button" className="mini" onClick={() => act(c.defeated ? "Revive" : "Defeat", (d) => setDefeated(d, c.id, !c.defeated))}>
              {c.defeated ? "Not defeated" : "Defeated"}
            </button>
          )}
          <button type="button" className="mini" onClick={() => void ask(`Remove ${c.name} from the fight?`, { yes: "Remove" }).then((ok) => ok && act("Remove", (d) => removeCombatant(d, c.id)))}>
            Remove
          </button>
        </div>
      </details>
      {known && (
        <button type="button" className="mini" onClick={() => onSheet(known.characterId)} aria-label={`${c.name}'s sheet`}>
          Sheet
        </button>
      )}
    </li>
  );
}

export function TrackerTab({ onPlan }: { onPlan: () => void }) {
  const book = useCampaign();
  const { tracker, encounters } = book.get();
  const [name, setName] = useState("");
  const [hp, setHp] = useState("");
  const ask = useConfirm();
  const party = useRoom().party;
  // Rows show any shared hero (the GM's own too); suggestions leave out the GM's own.
  const heroes = partyHeroes(party);
  const suggested = playerHeroes(party);
  const { heroes: known, request } = useKnownHeroes();
  // Fresh copies of the heroes players have open, for the Sheet buttons.
  useEffect(() => request(), [request]);
  const [sheetOf, setSheetOf] = useState<string | null>(null);
  const [pickHero, setPickHero] = useState("");

  if (!tracker.active) {
    return (
      <div className="tab-body">
        <p>No fight running.</p>
        <p className="small">
          Build one on the{" "}
          <button type="button" className="link" onClick={onPlan}>
            Encounters tab
          </button>{" "}
          and press Start in tracker.
        </p>
      </div>
    );
  }

  const encounter = encounters.find((e) => e.id === tracker.encounterId);
  const list = tracker.combatants;
  const standing = list.filter((c) => c.kind === "monster" && !c.defeated).length;
  return (
    <div className="tab-body">
      <div className="row space">
        <strong>
          {encounter?.name ?? "Fight"} · Round {tracker.round}
        </strong>
        <span className="small">{standing} monsters standing</span>
      </div>
      {heroesOnly(book.get()) && (
        <p className="small note">
          No monsters yet. Start an encounter from the{" "}
          <button type="button" className="link" onClick={onPlan}>
            Encounters tab
          </button>
          : these heroes join it.
        </p>
      )}
      <p className="small">Heroes go first (any order); monsters usually act last, each group at the same time every round (Core p.13). Press “To act” on each one when it has acted; Next round clears them.</p>
      <div className="row">
        <button type="button" className="primary" onClick={() => void book.update("Next round", (d) => nextRound(d))}>
          Next round
        </button>
        <button type="button" onClick={() => void ask("End this fight?", { yes: "End fight" }).then((ok) => ok && void book.update("End fight", (d) => endEncounter(d)))}>
          End fight
        </button>
      </div>
      <ul className="rows">
        {list.map((c, i) => (
          <CombatantRow key={c.id} c={c} first={i === 0} last={i === list.length - 1} hero={heroFor(c, heroes)} known={c.kind === "hero" ? knownHeroFor(c, known) : undefined} onSheet={setSheetOf} />
        ))}
      </ul>
      {(() => {
        const missing = suggested.filter((h) => !list.some((c) => heroFor(c, [h])));
        return (
          missing.length > 0 && (
            <p className="small">
              Shared heroes not in this fight: {missing.map((h) => h.name).join(", ")}.{" "}
              <button
                type="button"
                className="link"
                onClick={() =>
                  // Heroes go first (after the heroes already in the fight); Legendary HP follows the new count.
                  void book.update("Add party heroes", (d) =>
                    addHeroes(
                      d,
                      missing.map((h) => ({ name: h.name, characterId: h.characterId })),
                      () => book.newId(),
                    ),
                  )
                }
              >
                Add them
              </button>
            </p>
          )
        );
      })()}
      <details>
        <summary className="small">Add someone to the fight</summary>
        {(() => {
          const notIn = known.filter((k) => !list.some((c) => c.kind === "hero" && knownHeroFor(c, [k])));
          return (
            notIn.length > 0 && (
              <div className="row">
                <select aria-label="Add a hero" value={pickHero} onChange={(e) => setPickHero(e.target.value)}>
                  <option value="">Add a hero…</option>
                  {notIn.map((k) => (
                    <option key={k.characterId} value={k.characterId}>
                      {k.name}
                      {k.from === "player" && k.playerName ? ` (${k.playerName})` : ""}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!pickHero}
                  onClick={() => {
                    const k = notIn.find((x) => x.characterId === pickHero);
                    if (k) void book.update(`Add ${k.name}`, (d) => addHeroes(d, [{ name: k.name, characterId: k.characterId }], () => book.newId()));
                    setPickHero("");
                  }}
                >
                  Add
                </button>
              </div>
            )
          );
        })()}
        <div className="row">
          <input aria-label="Name" placeholder="Name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <input className="small-input" aria-label="HP (blank for a hero)" placeholder="HP" inputMode="numeric" value={hp} onChange={(e) => setHp(e.target.value)} />
          <button
            type="button"
            disabled={!name.trim()}
            onClick={() => {
              const h = Math.floor(Number(hp));
              const isMonster = hp.trim() !== "" && Number.isFinite(h);
              void book.update(`Add ${name.trim()}`, (d) =>
                addCombatant(d, { id: book.newId(), kind: isMonster ? "monster" : "hero", name: name.trim(), ...(isMonster ? { hp: Math.max(0, h), hpMax: Math.max(0, h) } : {}), armor: "none", minion: false, done: false, defeated: false, conditions: [] }),
              );
              setName("");
              setHp("");
            }}
          >
            Add
          </button>
        </div>
        <p className="small">Leave HP blank to add a hero.</p>
      </details>
      <details open>
        <summary>Rolls</summary>
        <RollLogView />
      </details>
      {sheetOf && <HeroViewer characterId={sheetOf} onClose={() => setSheetOf(null)} />}
    </div>
  );
}
