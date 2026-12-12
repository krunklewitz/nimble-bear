import { useEffect, useState, type MouseEvent } from "react";
import { knownHeroFor, type KnownHero } from "../../app/heroCopies";
import { heroActions, heroFor, heroStatus, partyHeroes, playerHeroes } from "../../app/party";

import { getContent } from "../../data/content";
import { derive } from "../../rules/derive";
import type { HeroSummary } from "../../platform/types";
import type { Combatant } from "../../rules/persistence/campaign";
import { addCombatant, addCondition, addHeroes, addMonsters, heroesOnly, heroTurns, legendaryTurn, setTokenShows, showsTokenName, armorOf, damageCombatant, hitsAfterArmor, parseHits, setArmor, damageTakenWithoutHp, endEncounter, healCombatant, bringBack, endLastStand, isBloodied, linkToken, moveCombatant, trackerGroup, nextRound, removeCombatant, removeCondition, setDefeated, startLastStand, toggleDone } from "../../rules/tracker";
import { conditionLabel, conditionTakesX } from "../../rules/play";
import { useConfirm } from "../Confirm";
import { useKnownHeroes } from "../HeroCopiesContext";
import { HeroViewer } from "./HeroViewer";
import { timeAgo } from "../format";
import { usePlatform } from "../PlatformContext";
import { RollLogView } from "../RollDialog";
import { useRoom } from "../RoomContext";
import { useCampaign } from "./CampaignContext";
import { publicNameOf } from "../../app/reveals";
import { ARMOR_LABEL, MonsterDetails } from "./MonstersTab";
import { FightAdvantageContext, RollSheetHost } from "./MonsterRoll";
import { FightSection } from "./FightSection";
import type { Armor } from "../../rules/persistence/campaign";
import { MonsterPicker } from "./EncountersTab";

/**
 * Link on the folded row (Lab, user request 2026-12-09): "Link" links the selected token; once linked it becomes
 * "🔗 Find" (find it on the map). Unlink and what the token shows are in the opened row (TokenTools).
 */
function LinkButton({ c }: { c: Combatant }) {
  const book = useCampaign();
  const { platform } = usePlatform();
  const room = useRoom();
  const [note, setNote] = useState("");
  if (!room.sceneReady) return c.tokenId ? <span className="small" title="Linked to a token (open its map to find it)">🔗</span> : null;
  const token = c.tokenId ? room.tokens.find((t) => t.id === c.tokenId) : undefined;
  const stop = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const link = async () => {
    const picked = await platform.getSelectedTokens();
    if (picked.length !== 1 || !picked[0]) {
      setNote(picked.length ? "Select just one token" : "Select its token first");
      return;
    }
    const t = picked[0];
    setNote("");
    void book.update(`Link ${c.name} to ${t.name}`, (d) => linkToken(d, c.id, t.id));
  };
  return (
    <>
      {token ? (
        <button type="button" className="mini link-btn" aria-label={`Find ${c.name} on the map`} title="Find its token on the map" onClick={(e) => (stop(e), void platform.focusToken(token.id))}>
          🔗 Find
        </button>
      ) : (
        <button type="button" className="mini link-btn" aria-label={`Link ${c.name} to the selected token`} title={c.tokenId ? "Its token isn't on this map. Select a token, then press Link." : "Select its token on the map, then press Link"} onClick={(e) => (stop(e), void link())}>
          Link
        </button>
      )}
      {note && <span className="small link-note">{note}</span>}
    </>
  );
}

/** In the opened row: Unlink, and what a linked monster's token shows. */
function TokenTools({ c }: { c: Combatant }) {
  const book = useCampaign();
  const room = useRoom();
  if (!c.tokenId || !room.sceneReady) return null;
  const onMap = room.tokens.some((t) => t.id === c.tokenId);
  return (
    <FightSection id="token" title="Token" label={`${c.name} token`}>
      <div className="row token-tools">
        {!onMap && <span className="small">not on this map</span>}
        {c.kind === "monster" && onMap && <TokenShows c={c} />}
        <button type="button" className="mini" onClick={() => void book.update(`Unlink ${c.name}`, (d) => linkToken(d, c.id, undefined))}>
          Unlink
        </button>
      </div>
    </FightSection>
  );
}

/** What a linked monster's token shows everyone on the map. */
function TokenShows({ c }: { c: Combatant }) {
  const book = useCampaign();
  const shows = c.tokenShows ?? { hp: true, conditions: true };
  // Its name under the token: follows "reveal name" until ticked on or off here.
  const showsName = showsTokenName(c);
  const hasHp = !c.minion && c.hpMax !== undefined && c.hpMax > 0;
  const set = (label: string, change: Partial<{ hp: boolean; conditions: boolean; name: boolean }>) => void book.update(`${label}: ${c.name}`, (d) => setTokenShows(d, c.id, change));
  return (
    <span className="row">
      <span className="small">shows</span>
      {hasHp && (
        <label className="option compact">
          <input type="checkbox" checked={shows.hp} onChange={() => set(shows.hp ? "Hide HP bar" : "Show HP bar", { hp: !shows.hp })} />
          <span>HP bar</span>
        </label>
      )}
      <label className="option compact">
        <input type="checkbox" checked={showsName} onChange={() => set(showsName ? "Hide name on token" : "Show name on token", { name: !showsName })} />
        <span>Name</span>
      </label>
      <label className="option compact">
        <input type="checkbox" checked={shows.conditions} onChange={() => set(shows.conditions ? "Hide conditions on token" : "Show conditions on token", { conditions: !shows.conditions })} />
        <span>Conditions</span>
      </label>
    </span>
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

/** A monster's armor number in this fight (damage off each attack), with the printed armor beside it when it differs. */
function ArmorBox({ c, onChange }: { c: Combatant; onChange: (v: number) => void }) {
  const value = armorOf(c);
  /** What's being typed; null shows the current number. */
  const [typing, setTyping] = useState<string | null>(null);
  const text = typing ?? String(value);
  const printed = ARMOR_LABEL[c.armor as Armor] || "No armor";
  const commit = () => {
    const v = Math.trunc(Number(text));
    setTyping(null);
    if (text.trim() !== "" && Number.isFinite(v) && v !== value) onChange(v);
  };
  return (
    <label className="armor-entry" title={`Damage taken off each incoming attack. Printed: ${printed}.`}>
      <span className="field-label" aria-hidden="true">Armor</span>
      <input
        className="small-input"
        inputMode="numeric"
        aria-label={`${c.name} armor`}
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
    </label>
  );
}

const MAX_ADVANTAGE = 6;
const advantageLabel = (a: number) => (a === 0 ? "Normal" : a > 0 ? `Adv ${a}` : `Dis ${-a}`);
/** The stepper's number (Lab, user request 2026-12-10): 0, +2 for Advantage 2, −1 for Disadvantage 1. */
const advantageNumber = (a: number) => (a === 0 ? "0" : a > 0 ? `+${a}` : `−${-a}`);

function CombatantRow({ c, first, last, hero, known, onSheet, open, onOpen }: { c: Combatant; first: boolean; last: boolean; hero: HeroSummary | undefined; known: KnownHero | undefined; onSheet: (id: string) => void; open: boolean; onOpen: (open: boolean) => void }) {
  const book = useCampaign();
  const room = useRoom();
  const ask = useConfirm();
  const selected = c.tokenId !== undefined && room.selection.includes(c.tokenId);
  const tookWithoutHp = damageTakenWithoutHp(c);
  const monster = c.monsterId ? book.get().monsters.find((m) => m.id === c.monsterId) : undefined;
  const [amount, setAmount] = useState("");
  /** Every attack ignores armor: a crit, or an ability whose text says "ignoring armor" (Core p.15). */
  const [ignoreArmor, setIgnoreArmor] = useState(false);
  const [condition, setCondition] = useState("");
  /** The X of "Empowered X" / "Weakened X" being added. */
  const [conditionX, setConditionX] = useState("1");
  /** Advantage for this monster's rolls, set before tapping a dice button (Core p.13: it stacks). */
  const [advantage, setAdvantage] = useState(0);
  // The stepper sits on the Actions heading: a tap there changes advantage without folding the section.
  const stepAdvantage = (e: MouseEvent, by: number) => {
    e.preventDefault();
    e.stopPropagation();
    setAdvantage((a) => Math.max(-MAX_ADVANTAGE, Math.min(MAX_ADVANTAGE, a + by)));
  };
  // One Damage box: one number per attack ("12+7", armor off each; "18!" ignores armor), or a negative number heals.
  const typed = amount.replace(/[−–]/g, "-").trim();
  const hits = parseHits(typed);
  const heal = /^-\d+$/.test(typed) ? -Number(typed) : 0;
  const armor = armorOf(c);
  const each = hits ? hitsAfterArmor(hits, armor, ignoreArmor) : [];
  const total = each.reduce((a, b) => a + b, 0);
  const hasHp = !c.minion && c.hpMax !== undefined;
  const canHeal = !c.minion && c.hp !== undefined && (c.hpMax !== undefined || c.hp < 0);
  const act = (label: string, fn: Parameters<typeof book.update>[1]) => void book.update(`${label}: ${c.name}`, fn);
  const apply = () => {
    if (hits && hits.some((h) => h.amount > 0)) act(`Damage ${typed}${ignoreArmor ? " (ignores armor)" : ""}`, (d) => void damageCombatant(d, c.id, hits, ignoreArmor));
    else if (heal > 0 && canHeal) act(`Heal ${heal}`, (d) => healCombatant(d, c.id, heal));
    else return;
    setAmount("");
    setIgnoreArmor(false);
  };
  const conditions = getContent().conditions;
  // Defeated monsters are out of the fight: no Last Stand or Bloodied word, no Acted button.
  const lastStand = Boolean(c.lastStand) && !c.defeated;
  const bloodied = isBloodied(c) && !c.defeated;
  const heroes = heroTurns(book.get());

  // Acted this round, in the opened row (Lab 2026-12-09). A Legendary monster acts after EACH hero's turn (GMG PDF 20,
  // printed 39), so it counts its turns: one press per turn, done after the last hero's (v0.8.12).
  const actedButton = c.defeated ? null : c.legendary ? (
    <button
      type="button"
      className={`acted-btn wide ${c.done ? "acted" : ""}`}
      aria-pressed={c.done}
      aria-label={`${c.name}: turns taken this round, ${c.turns ?? 0} of ${heroes}`}
      title={c.done ? "All its turns this round (press to start over)" : "Press after each of its turns (it acts after each hero's turn)"}
      onClick={() => act(c.done ? "Turns start over" : "Legendary turn", (d) => legendaryTurn(d, c.id))}
    >
      {c.done ? "✓" : "Turn"} {c.turns ?? 0}/{heroes}
    </button>
  ) : (
    <button
      type="button"
      className={`acted-btn wide ${c.done ? "acted" : ""}`}
      aria-pressed={c.done}
      aria-label={`${c.name} has acted this round`}
      title={c.done ? "Acted this round (press to undo)" : "Press when it has acted"}
      onClick={() => act(c.done ? "Not acted" : "Acted", (d) => toggleDone(d, c.id))}
    >
      {c.done ? "✓ Acted" : "Mark as acted"}
    </button>
  );

  return (
    <li className={`row-item combatant ${c.kind} ${open ? "open" : ""} ${c.defeated ? "defeated" : ""} ${c.done ? "done" : ""} ${selected ? "selected" : ""}`}>
      {/* One row open at a time (v0.8.11), so the list stays short. */}
      <details open={open}>
        <summary
          onClick={(e) => {
            e.preventDefault();
            onOpen(!open);
          }}
        >
          {/* No To act button on the folded row (Lab, user request 2026-12-09): one that has acted is greyed out, and the
              Acted button is in the opened row. */}
          <span className="row-name">
            {c.name}
            {c.defeated ? " ✝" : ""}
          </span>
          {/* Name, HP, Link from left to right (Lab, user request 2026-12-10). Orange at half HP or less, like the map bar. */}
          {hasHp && c.hp !== undefined && (
            <strong className={`hp-pill ${c.defeated ? "out" : bloodied || lastStand || (c.hpMax !== undefined && c.hp <= c.hpMax / 2) ? "low" : ""}`} aria-label={`${c.name}: HP ${c.hp} of ${c.hpMax}`}>
              {c.hp}/{c.hpMax}
            </strong>
          )}
          <LinkButton c={c} />
          <span className="row-meta">
            {[
              c.kind === "hero" ? (hero ? [heroActions(hero), heroStatus(hero), `updated ${timeAgo(hero.updatedAt || null)}`].filter(Boolean).join(" · ") : known ? savedStatus(known) : "hero") : c.minion ? "minion" : tookWithoutHp !== undefined ? (tookWithoutHp > 0 ? `−${tookWithoutHp} (no HP set)` : "no HP set") : c.hp !== undefined && !hasHp ? `${c.hp} HP` : "",
lastStand ? "LAST STAND" : bloodied ? "BLOODIED" : "", c.legendary && !c.defeated && !open ? `turns ${c.turns ?? 0}/${heroes}` : "", c.kind === "monster" && armorOf(c) > 0 ? `Armor ${armorOf(c)}` : "", c.conditions.join(", ")].filter(Boolean).join(" · ")}
          </span>
        </summary>
        {c.kind === "monster" && (
          <div className="fight-block">
            {actedButton}
            {/* Damage, Ignore armor and Armor on one line that wraps, so it never scrolls sideways. */}
            <div className="row damage-row">
              <label className="damage-entry">
                <span className="field-label">Damage</span>
                <input
                  className="small-input"
                  aria-label={`Damage to ${c.name}`}
                  title={`One number per attack, armor off each: 12+7. Put ! after one that ignores armor: 18!+7. Press Enter.${canHeal ? " A negative number heals (−5 heals 5)." : ""}`}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    apply();
                  }}
                  placeholder="12+7"
                />
              </label>
              <label className="ignore-armor" title={'Crits ignore armor, and so do abilities whose text says "ignoring armor" (Core p.15)'}>
                <input type="checkbox" aria-label="Ignore armor" checked={ignoreArmor} onChange={(e) => setIgnoreArmor(e.target.checked)} />
                <span className="field-label" aria-hidden="true">
                  Ignore armor
                </span>
              </label>
              <ArmorBox c={c} onChange={(v) => act(`Armor ${v}`, (d) => setArmor(d, c.id, v))} />
            </div>
            {typed !== "" && !hits && !heal && <p className="small">A number, or one per attack: 12+7 (18!+7: the 18 ignores armor).</p>}
            {hits && total >= 0 && (armor > 0 || hits.length > 1) && (
              <p className="small" aria-live="polite">
                {armor > 0 ? `${hits.map((h, i) => `${h.amount}${ignoreArmor || h.ignoreArmor ? " (ignores armor)" : ""}→${each[i] ?? 0}`).join(", ")} (armor −${armor} each): ` : `${hits.map((h) => h.amount).join(" + ")} = `}
                takes {total}.
              </p>
            )}
            {tookWithoutHp !== undefined && <p className="small">No HP was set for it, so the tracker counts the damage it has taken (after armor). Mark it Defeated when it falls.</p>}
            {c.minion && <p className="small">Minion: any damage kills it; its attacks can't crit and miss on a 1 (GMG p.6).</p>}
            {/* One short line (Lab, user request 2026-12-10): the Bloodied and Last Stand abilities light up in the stat block,
                so the note doesn't repeat them. Legendary turns: GMG PDF 20, printed 39. */}
            {c.legendary && !c.defeated && (
              <p className="small legendary-note">
                {c.lastStand ? "Last Stand: it is Dying, and dies when these HP are gone." : "Legendary: acts after each hero's turn."}
                {c.lastStand && (
                  <>
                    {" "}
                    <button type="button" className="mini" title={c.beforeLastStand ? `Back to ${Math.max(1, c.beforeLastStand.hp)}/${c.beforeLastStand.hpMax} HP` : "Back to its HP before the Last Stand (at least 1)"} onClick={() => act(`End Last Stand ${c.name}`, (d) => endLastStand(d, c.id))}>
                      End Last Stand
                    </button>
                  </>
                )}
                {!c.lastStand && c.lastStandHp !== undefined && (
                  <>
                    {" "}
                    <button type="button" className="mini" title={`At 0 HP its Last Stand starts by itself: it is Dying with ${c.lastStandHp} HP.`} onClick={() => act("Last Stand", (d) => startLastStand(d, c.id))}>
                      Start Last Stand now
                    </button>
                  </>
                )}
              </p>
            )}
            {/* Actions in readable text with their roll buttons; Bloodied dice show when Bloodied. No notes or tactics here (planning only). */}
            {monster && (
              <FightSection
                id="actions"
                title="Actions"
                label={`${c.name} actions`}
                extra={
                  // Minions "ignore dis/advantage" (GMG 3.0 PDF 4, printed 6), so they have no dial (user request 2026-12-11).
                  c.minion ? undefined : (
                  // Advantage for the next taps (Lab Phase D), labelled Adv/Dis: −2 … 0 … +2. Only attack and d66-style rolls use it.
                  <span className={`adv-stepper ${advantage > 0 ? "adv" : advantage < 0 ? "dis" : ""}`}>
                    <span className="adv-label" aria-hidden="true">
                      Adv/Dis
                    </span>
                    <button type="button" className="mini" aria-label={`Less advantage for ${c.name}`} disabled={advantage <= -MAX_ADVANTAGE} onClick={(e) => stepAdvantage(e, -1)}>
                      −
                    </button>
                    <strong aria-live="polite" aria-label={`${c.name} rolls: ${advantageLabel(advantage)}`}>{advantageNumber(advantage)}</strong>
                    <button type="button" className="mini" aria-label={`More advantage for ${c.name}`} disabled={advantage >= MAX_ADVANTAGE} onClick={(e) => stepAdvantage(e, 1)}>
                      +
                    </button>
                  </span>
                  )
                }
              >
                <FightAdvantageContext.Provider value={advantage}>
                  <MonsterDetails m={monster} who={c.name} shownAs={publicNameOf(book.get(), c.id)} phase={lastStand ? "last-stand" : bloodied ? "bloodied" : undefined} />
                </FightAdvantageContext.Provider>
              </FightSection>
            )}
          </div>
        )}
        {c.kind === "hero" && actedButton}
        {c.kind === "hero" && (
          <p className="small">
            {hero
              ? `${hero.name}: level ${hero.level} ${[hero.ancestry, hero.className].filter(Boolean).join(" ")}. HP, Wounds and conditions update as they play.`
              : known
                ? "HP and Wounds as of the last copy of this hero. They update while the player has it open in Nimble Bear."
                : "Heroes track their own HP on their sheets. When the player has this hero open in Nimble Bear, its HP shows here."}
          </p>
        )}
        {/* Conditions on one line (chips, then the picker), the row's own buttons on the next:
            the same on every row at Owlbear's panel width (v0.8.11). */}
        <TokenTools c={c} />
        <FightSection id="conditions" title="Conditions" label={`${c.name} conditions`}>
          <div className="row row-conditions">
            {c.conditions.map((x) => (
              <span key={x} className="chip">
                {x}
                <button type="button" aria-label={`Remove ${x} from ${c.name}`} onClick={() => act(`Remove ${x}`, (d) => removeCondition(d, c.id, x))}>
                  ×
                </button>
              </span>
            ))}
            <select aria-label={`Condition for ${c.name}`} value={condition} onChange={(e) => setCondition(e.target.value)}>
              <option value="">Condition…</option>
              {[...conditions.values()].map((x) => (
                <option key={x.id} value={x.name}>
                  {x.name}
                </option>
              ))}
            </select>
            {conditionTakesX(condition) && <input className="small-input" type="number" min={1} max={99} aria-label={`X for ${condition}`} value={conditionX} onChange={(e) => setConditionX(e.target.value)} />}
            <button
              type="button" className="mini"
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
        </FightSection>
        <div className="row row-tools">
          {/* Out rows have no order to change (Lab Phase E). */}
          {!c.defeated && (
            <>
          <button type="button" className="mini" disabled={first} aria-label={`Move ${c.name} up`} onClick={() => act("Move up", (d) => moveCombatant(d, c.id, -1))}>
            ↑ Up
          </button>
          <button type="button" className="mini" disabled={last} aria-label={`Move ${c.name} down`} onClick={() => act("Move down", (d) => moveCombatant(d, c.id, 1))}>
            ↓ Down
          </button>
            </>
          )}
          {c.kind === "monster" &&
            (c.defeated ? (
              // Back in the fight, at 1 HP if it had none (Lab Phase E, DESIGN.md §12).
              <button type="button" className="mini primary" onClick={() => act(`Bring back ${c.name}`, (d) => bringBack(d, c.id))}>
                Bring back
              </button>
            ) : (
              <button type="button" className="mini" onClick={() => act("Defeat", (d) => setDefeated(d, c.id, true))}>
                Defeated
              </button>
            ))}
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
  const room = useRoom();
  const party = room.party;
  // Which row is open: one at a time. Selecting a linked token on the map opens its row.
  const [openId, setOpenId] = useState<string | null>(null);
  const selKey = room.selection.join(" ");
  const [seenSel, setSeenSel] = useState(selKey);
  if (selKey !== seenSel) {
    setSeenSel(selKey);
    const hit = tracker.combatants.find((c) => c.tokenId !== undefined && room.selection.includes(c.tokenId));
    if (hit) setOpenId(hit.id);
  }
  // A monster that falls folds its row away (v0.8.11) as it moves to Out (Phase E); opening it there keeps it open.
  const defeatedKey = tracker.combatants.filter((c) => c.defeated).map((c) => c.id).join(" ");
  const [seenDefeated, setSeenDefeated] = useState(defeatedKey);
  if (defeatedKey !== seenDefeated) {
    const before = new Set(seenDefeated.split(" "));
    setSeenDefeated(defeatedKey);
    if (openId !== null && defeatedKey.split(" ").includes(openId) && !before.has(openId)) setOpenId(null);
  }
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
        <h2 className="play-group-head">
          <span className="section-title">No fight running.</span>
        </h2>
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
    // Dice buttons inside roll with one tap; the result slides up from the bottom (Lab Phase D).
    <RollSheetHost>
    <div className="tab-body">
      <h2 className="play-group-head fight-head">
        <span className="section-title">
          {encounter?.name ?? "Fight"} · Round {tracker.round}
        </span>
        <span className="section-note">
          {standing} {standing === 1 ? "monster" : "monsters"} standing
        </span>
      </h2>
      {heroesOnly(book.get()) && (
        <p className="small note">
          No monsters yet. Start an encounter from the{" "}
          <button type="button" className="link" onClick={onPlan}>
            Encounters tab
          </button>
          : these heroes join it.
        </p>
      )}
      {standing === 0 && list.some((c) => c.kind === "monster") ? (
        // Every monster is down (v0.8.12): offer to end the fight, without ending it by itself.
        <p className="small note" role="status">
          All the monsters are down.{" "}
          <button type="button" className="link" onClick={() => void ask("End this fight?", { yes: "End fight" }).then((ok) => ok && void book.update("End fight", (d) => endEncounter(d)))}>
            End the fight
          </button>{" "}
          or add more below.
        </p>
      ) : (
        <p className="small">Heroes first, then monsters (Core p.13). Open one and press “Mark as acted”; it greys out until the next round.</p>
      )}
      <div className="row">
        <button type="button" className="primary" onClick={() => void book.update("Next round", (d) => nextRound(d))}>
          Next round
        </button>
        <button type="button" onClick={() => void ask("End this fight?", { yes: "End fight" }).then((ok) => ok && void book.update("End fight", (d) => endEncounter(d)))}>
          End fight
        </button>
      </div>
      {/* Heroes and monsters in their own groups (Lab 2026-12-09), heroes first (Core p.13). */}
      {/* Defeated monsters go to Out at the bottom (Lab Phase E, DESIGN.md §12); open one to Bring back. */}
      {(["hero", "monster", "out"] as const).map((kind) => {
        const group = list.filter((c) => trackerGroup(c) === kind).map((c, i, all) => ({ c, first: i === 0, last: i === all.length - 1 }));
        if (!group.length) return null;
        const title = kind === "hero" ? "Heroes" : kind === "monster" ? "Monsters" : "Out";
        return (
          <section key={kind} aria-label={title} className={`fight-group ${kind}`}>
            <h3 className="play-group-head">
              <span className="section-title">{title}</span> <span className="section-note">{group.length}</span>
            </h3>
            <ul className="rows">
              {group.map(({ c, first, last }) => (
                <CombatantRow key={c.id} c={c} first={first} last={last} hero={heroFor(c, heroes)} known={c.kind === "hero" ? knownHeroFor(c, known) : undefined} onSheet={setSheetOf} open={openId === c.id} onOpen={(o) => setOpenId((cur) => (o ? c.id : cur === c.id ? null : cur))} />
              ))}
            </ul>
          </section>
        );
      })}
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
      <details className="add-to-fight">
        <summary>Add someone to the fight</summary>
        {/* Reinforcements from the Monsters tab, with their stat blocks (v0.8.12). */}
        {book.get().monsters.length > 0 && <MonsterPicker monsters={book.get().monsters} label="Find a monster to add to the fight" onAdd={(id) => void book.update("Add a monster to the fight", (d) => addMonsters(d, id, 1, () => book.newId()))} />}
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
        <p className="small">Or just a name: with HP it's a monster without a stat block; leave HP blank for a hero.</p>
      </details>
      <section className="play-group" aria-label="Roll log">
        <h2 className="play-group-head">
          <span className="section-title">Roll log</span>
          <span className="section-note">your rolls and the rolls players share with you this session</span>
        </h2>
        <RollLogView />
      </section>
      {sheetOf && <HeroViewer characterId={sheetOf} onClose={() => setSheetOf(null)} />}
    </div>
    </RollSheetHost>
  );
}
