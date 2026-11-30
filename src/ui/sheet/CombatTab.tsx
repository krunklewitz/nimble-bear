import { useState } from "react";
import { getContent } from "../../data/content";
import type { ActiveFeature, Sheet, SheetAction } from "../../rules/derive";
import { diceText, toDice } from "../../rules/formula";
import { combatFeatures, isCounterOnly, reactionId, spellDamageBonus, upgradesFor, type CombatFeature } from "../../rules/combat";
import { conditionLabel, conditionTakesX, endCombat, endTurn, isAttack, isOffTurn, REACTIONS, reactionCost, startTurn, spendReaction, type Reaction } from "../../rules/play";
import { SourceTag, signed, UsesNote } from "../common";
import { optionUses } from "../../app/rolls";
import { RevealedCreatures } from "../RevealedCreatures";
import type { RollTarget } from "../RollDialog";
import type { TabProps } from "./shared";
import { useConfirm } from "../Confirm";

const REACTION_TEXT: Record<Reaction, string> = {
  Defend: "Reduce incoming damage from a single attack by your Defense. Crits ignore Defense.",
  Interpose: "If a creature within Reach 2 would be hit with an attack, enter their space and become the new target.",
  "Opportunity Attack": "A melee attack with disadvantage against an adjacent creature as it willingly moves away.",
  Help: "Allow an ally to reroll if you can reasonably explain how you could help them.",
};

/** Known spells grouped as Cantrips, Tier 1, Tier 2, … and Utility spells (in that order). */
export function spellGroups<T extends { def: { tier: number | "utility" } }>(spells: T[]): { key: string; label: string; cost: number; spells: T[] }[] {
  const tiers = [...new Set(spells.map((s) => s.def.tier).filter((t): t is number => typeof t === "number" && t > 0))].sort((a, b) => a - b);
  const groups = [
    { key: "cantrip", label: "Cantrips", cost: 0, spells: spells.filter((s) => s.def.tier === 0) },
    ...tiers.map((t) => ({ key: `tier-${t}`, label: `Tier ${t}`, cost: t, spells: spells.filter((s) => s.def.tier === t) })),
    { key: "utility", label: "Utility spells", cost: 0, spells: spells.filter((s) => s.def.tier === "utility") },
  ];
  return groups.filter((g) => g.spells.length > 0);
}

type Diminution = "humble" | "slow" | "weak";
const DIMINUTIONS: { id: Diminution; label: string; text: string; applies: (spell: { reach?: string | undefined; range?: string | undefined; roll?: unknown; actions?: number | undefined }) => boolean }[] = [
  { id: "humble", label: "Humble", text: "Range/Reach halved (apply by hand)", applies: (sp) => !!(sp.reach || sp.range) },
  { id: "slow", label: "Slow", text: "Spend 1 more action", applies: (sp) => sp.actions !== undefined },
  { id: "weak", label: "Weak", text: "Roll with disadvantage", applies: (sp) => !!sp.roll },
];

export function rollTargetFor(a: SheetAction): RollTarget {
  return {
    // Damage and area rolls are attacks; table rolls like Low Blow's 1d4 are plain dice.
    kind: a.roll?.kind === "heal" ? "heal" : a.roll && (a.roll.kind === "damage" || a.roll.kind === "aoe") ? "attack" : "plain",
    label: a.name,
    action: a,
    group: a.kind === "weapon" ? (a.range && !a.range.includes("thrown") ? "ranged" : "melee") : undefined,
    creature: a.sourceId === "feature.shepherd.my-buddy" ? "companion" : "hero",
  };
}

/** Joins the non-empty bits of a row's summary with " · ". */
const metaLine = (parts: string[]) => parts.filter(Boolean).join(" · ");

/** Spell school ids as names: "fire" → "Fire". */
const schoolName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

/** Features that change an ability, gathered for several ids (an ability and its actions), without repeats. */
function upgradesOf(sheet: Sheet, ids: string[]): ActiveFeature[] {
  const out = new Map<string, ActiveFeature>();
  for (const id of ids) for (const f of upgradesFor(sheet, id)) if (!ids.includes(f.def.id)) out.set(f.def.id, f);
  return [...out.values()];
}

/** Use counters of a feature that is only a counter (Soul Reaper 1/round): shown with the ability it changes. */
const countersOf = (sheet: Sheet, f: ActiveFeature) =>
  f.def.effects.every((e) => e.type === "grant") ? sheet.actions.filter((a) => a.sourceId === f.def.id && isCounterOnly(a)) : [];

/** Marker after an ability's name when your features change it, with their use counters. */
function UpgradedMark({ ups, sheet }: { ups: ActiveFeature[]; sheet: Sheet }) {
  if (ups.length === 0) return null;
  return (
    <>
      <span className="upgraded" title={"Changed by " + ups.map((f) => f.def.name).join(", ")}>
        {" "}✦
      </span>
      {ups.flatMap((f) => countersOf(sheet, f)).map((a) => a.limit && <UsesNote key={a.id} used={a.limit.used} max={a.limit.max} label={a.name} />)}
    </>
  );
}

/** The rules text of every feature that changes this ability, shown with it (and a Use button for a counter). */
function Upgrades({ ups, sheet, onRoll }: { ups: ActiveFeature[]; sheet: Sheet; onRoll: (t: RollTarget) => void }) {
  if (ups.length === 0) return null;
  return (
    <div className="upgrades">
      <p className="small subhead">✦ Changed by your features</p>
      <ul className="small">
        {ups.map((f) => (
          <li key={f.def.id}>
            <strong>
              {f.def.name}
              {f.level ? ` (level ${f.level})` : ""}.
            </strong>{" "}
            {f.def.text}
            {countersOf(sheet, f).map((a) => (
              <span key={a.id}>
                {" "}
                <button type="button" className="mini" onClick={() => onRoll(rollTargetFor(a))}>
                  Use
                </button>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Combat-relevant features: what each does, how the sheet handles it, and Use buttons for its actions. */
function AbilityRows({ sheet, items, onRoll, uses, offTurn }: { sheet: Sheet; items: CombatFeature[]; onRoll: (t: RollTarget) => void; uses: Record<string, number>; offTurn: boolean }) {
  return (
    <ul className="rows">
      {items.map((x) => {
        // Every limited thing the feature gives: its actions and its roll bonuses (Sneak Attack 1/turn…).
        const limits = [
          ...[...x.actions, ...x.attacks].flatMap((a) => (a.limit ? [{ id: a.id, name: a.name, used: a.limit.used, max: a.limit.max }] : [])),
          ...x.options.flatMap((o) => {
            const l = optionUses(sheet, o, uses, offTurn);
            return l ? [{ id: o.id, name: o.label, ...l }] : [];
          }),
        ];
        // The row shows one count (the first: its own action's, if it has one); all of them by name when opened.
        const first = limits[0];
        const usesNotes = first ? <UsesNote used={first.used} max={first.max} /> : null;
        const allUses =
          limits.length > 1 ? (
            <ul className="small how">
              {limits.map((l) => (
                <li key={l.id}>
                  {l.name}: <UsesNote used={l.used} max={l.max} />
                </li>
              ))}
            </ul>
          ) : null;
        const ups = upgradesOf(sheet, [x.feature.def.id, ...x.actions.map((a) => a.id)]);
        const one = x.single;
        if (one) {
          return (
            <li key={x.feature.def.id} className="row-item ability">
              <details>
                <summary>
                  <span className="row-name">
                    {one.name}
                    <UpgradedMark ups={ups} sheet={sheet} />
                  </span>
                  <span className="row-meta">
                    {usesNotes}{" "}
                    {metaLine([one.roll ? diceText(one.roll.dice) : "", one.actions !== undefined ? `${one.actions}◆` : "", ...x.resources.map((r) => r.def.name + " " + (r.max >= 99 ? String(r.current) : r.current + "/" + r.max))])}
                  </span>
                </summary>
                <p className="small">
                  {one.reach ? `Reach ${one.reach}. ` : ""}
                  {one.range ? `Range ${one.range}. ` : ""}
                  {one.text}
                </p>
                <Upgrades ups={ups} sheet={sheet} onRoll={onRoll} />
                <SourceTag source={x.feature.def.source} />
              </details>
              <button type="button" className="roll-btn" onClick={() => onRoll(rollTargetFor(one))}>
                {one.roll ? "Roll" : "Use"}
              </button>
            </li>
          );
        }
        const tag = x.how.some((h) => /automatically/.test(h)) ? "auto" : x.how.some((h) => /roll window/.test(h)) ? "toggle" : x.feature.def.automation === "manual" ? "by hand" : "";
        return (
          <li key={x.feature.def.id} className="row-item ability">
            <details>
              <summary>
                <span className="row-name">
                  {x.feature.def.name}
                  <UpgradedMark ups={ups} sheet={sheet} />
                </span>
                <span className="row-meta">
                  {usesNotes}{" "}
                  {metaLine([tag, ...x.resources.map((r) => r.def.name + " " + (r.max >= 99 ? String(r.current) : r.current + "/" + r.max))])}
                </span>
              </summary>
              {allUses}
              {x.how.length > 0 && (
                <ul className="small how">
                  {x.how.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              )}
              <p className="small feature-text">{x.feature.def.text}</p>
              {x.feature.def.manualNote && <p className="small">✋ {x.feature.def.manualNote}</p>}
              <Upgrades ups={ups} sheet={sheet} onRoll={onRoll} />
              {x.attacks.length > 0 && <p className="small">Its attacks are under Attacks: {x.attacks.map((a) => a.name).join(", ")}.</p>}
              <SourceTag source={x.feature.def.source} />
            </details>
            {x.actions.length > 0 && (
              <span className="ability-actions">
                {x.actions.map((a) => (
                  <button key={a.id} type="button" className="roll-btn" title={a.text} onClick={() => onRoll(rollTargetFor(a))}>
                    {x.actions.length > 1 ? a.name : a.roll ? "Roll" : "Use"}
                  </button>
                ))}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function CombatTab({ sheet, character, update, onRoll, readOnly = false }: TabProps) {
  const content = getContent();
  const combat = character.play.combat;
  const offTurn = isOffTurn(character);
  const [addCondition, setAddCondition] = useState("");
  /** The X of "Empowered X" / "Weakened X" being added. */
  const [conditionX, setConditionX] = useState("1");
  const [upcast, setUpcast] = useState<Record<string, number>>({});
  // Hexbinder Diminution (Hexbinder 3.0 PDF 3, printed 4): -1 mana per condition picked.
  const [dim, setDim] = useState<Record<string, Diminution[]>>({});
  const hasDiminution = sheet.features.some((f) => f.def.id === "feature.hexbinder.diminution" && !f.replacedBy);
  const classAbilities = combatFeatures(sheet);
  const attacks = sheet.actions.filter((a) => a.kind !== "passive" && isAttack(a));

  const ask = useConfirm();
  // Never blocked: the tracker can be wrong, so a used reaction can still be taken.
  const react = (name: Reaction) => update(name, (d) => spendReaction(d, sheet, name));

  const spellAction = (id: string): SheetAction | null => {
    const s = sheet.spells.known.find((k) => k.def.id === id);
    if (!s) return null;
    const extra = upcast[id] ?? 0;
    const picks = hasDiminution && s.cost + extra > 0 ? (dim[id] ?? []) : [];
    const cost = Math.max(0, s.cost + extra - picks.length);
    let roll: SheetAction["roll"];
    if (s.def.roll) {
      try {
        // Cantrip "High Levels" (+N damage every 5th level) and plain "+N damage" upcasts are added
        // to the formula; choices ("… OR …") stay by hand.
        const bonus = spellDamageBonus(s.def, sheet.level, extra, sheet.scope);
        const formula = bonus ? `${s.def.roll.dice}+${bonus}` : s.def.roll.dice;
        const area = s.def.aoe || s.def.roll.kind === "aoe";
        roll = {
          kind: s.def.roll.kind,
          dice: toDice(formula, sheet.scope),
          formula,
          damageType: s.def.roll.damageType,
          ignoresArmor: s.def.roll.ignoresArmor,
          // AoE spells don't miss or crit (Core 3.2 PDF 6, printed 10).
          canCrit: s.def.roll.kind === "damage" && !s.def.roll.noCrit && !area,
          canMiss: s.def.roll.kind === "damage" && !area,
          vicious: false,
        };
      } catch {
        roll = undefined;
      }
    }
    const actions = s.def.actions !== undefined ? s.def.actions + (picks.includes("slow") ? 1 : 0) : undefined;
    // A spell's own limit (Frogify 1/encounter) is counted like an ability's.
    const limit = s.def.limit ? { max: Number(s.def.limit.uses) || 1, per: s.def.limit.per, used: character.play.uses[s.def.id] ?? 0 } : undefined;
    return { id: s.def.id, name: s.def.name, kind: "spell", actions, manaCost: cost, roll, limit, hitDiceCost: s.def.hitDiceCost, text: s.def.text, sourceId: s.def.id };
  };

  return (
    <div>
      {!readOnly && <RevealedCreatures />}
      {/* Turn tracker (viewed by the GM: just where the hero is in the fight) */}
      {readOnly ? (
        combat.active && (
          <p className="small">
            Round {combat.round} · {offTurn ? "others' turns" : "their turn"} · {combat.actions} action{combat.actions === 1 ? "" : "s"} left
          </p>
        )
      ) : (
      <section className="card" aria-label="Combat">
        {combat.active ? (
          <>
            <div className="row space">
              <strong>
                Round {combat.round} · {offTurn ? "Others' turns" : "Your turn"}
              </strong>
              <span className="row">
                <span className="pips" aria-label={`${combat.actions} actions left`}>
                  {Array.from({ length: Math.max(3, combat.actions) }, (_, i) => (
                    <span key={i} className={`pip big ${i < combat.actions ? "on" : ""}`} />
                  ))}
                </span>
                <button type="button" className="mini" aria-label="Spend an action" onClick={() => update("Spend action", (d) => void (d.play.combat.actions = Math.max(0, d.play.combat.actions - 1)))}>
                  −
                </button>
                <button type="button" className="mini" aria-label="Gain an action" onClick={() => update("Gain action", (d) => void (d.play.combat.actions += 1))}>
                  +
                </button>
              </span>
            </div>
            <p className="small">
              {offTurn ? "Reactions spend the actions you'll start your next turn with. 1/turn abilities work again on other creatures' turns (Core Rules p.13)." : "Actions come back at the end of your turn."}
              {sheet.dying ? " Dying: max 1 action." : ""}
            </p>
            <div className="row">
              {offTurn ? (
                <button type="button" className="primary" onClick={() => update("Start my turn", (d) => startTurn(d, sheet))}>
                  Start my turn
                </button>
              ) : (
                <button type="button" className="primary" onClick={() => update("End turn", (d) => endTurn(d, sheet))}>
                  End turn
                </button>
              )}
              <button type="button" onClick={() => void ask("End combat?", { yes: "End combat" }).then((ok) => ok && update("End combat", (d) => endCombat(d, sheet)))}>
                End combat
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="primary wide" onClick={() => onRoll({ kind: "initiative", label: "Initiative", modifier: sheet.initiative.mod })}>
            Roll Initiative {signed(sheet.initiative.mod)} · starts combat
          </button>
        )}
      </section>
      )}

      {/* Class Abilities */}
      <details className="combat-section" open>
        <summary>
          <span>Class Abilities</span>
          <span className="row-meta">{classAbilities.length}</span>
        </summary>
        {classAbilities.length === 0 && <p className="small">No combat abilities yet.</p>}
        <AbilityRows sheet={sheet} items={classAbilities.filter((x) => x.feature.source !== "ancestry" && x.feature.source !== "background")} onRoll={onRoll} uses={character.play.uses} offTurn={isOffTurn(character)} />
        {classAbilities.some((x) => x.feature.source === "ancestry" || x.feature.source === "background") && (
          <>
            <p className="small subhead">From ancestry &amp; background</p>
            <AbilityRows sheet={sheet} items={classAbilities.filter((x) => x.feature.source === "ancestry" || x.feature.source === "background")} onRoll={onRoll} uses={character.play.uses} offTurn={isOffTurn(character)} />
          </>
        )}
      </details>

      {/* Attacks */}
      <details className="combat-section" open>
        <summary>
          <span>Attacks</span>
          <span className="row-meta">{attacks.length}</span>
        </summary>
      <ul className="rows">
        {attacks.map((a) => {
          const ups = upgradesOf(sheet, [a.id]);
          return (
            <li key={a.id} className="row-item">
              <details>
                <summary>
                  <span className="row-name">
                    {a.name}
                    <UpgradedMark ups={ups} sheet={sheet} />
                  </span>
                  <span className="row-meta">
                    {a.roll ? diceText(a.roll.dice) : ""}
                    {a.actions !== undefined ? ` · ${a.actions}◆` : ""}
                    {a.limit && <UsesNote used={a.limit.used} max={a.limit.max} />}
                  </span>
                </summary>
                <p className="small">
                  {a.reach ? `Reach ${a.reach}. ` : ""}
                  {a.range ? `Range ${a.range}. ` : ""}
                  {a.text}
                </p>
                <Upgrades ups={ups} sheet={sheet} onRoll={onRoll} />
              </details>
              <button type="button" className="roll-btn" onClick={() => onRoll(rollTargetFor(a))}>
                {a.roll ? "Roll" : "Use"}
              </button>
            </li>
          );
        })}
      </ul>
      </details>

      {/* Reactions */}
      <details className="combat-section" open>
        <summary>
          <span>Reactions</span>
          <span className="row-meta">{combat.reactionsUsed.length ? `${combat.reactionsUsed.length} used` : ""}</span>
        </summary>
      <p className="small">
        Each costs 1 action and is 1/round (Core Rules p.15). Defense {sheet.defense.value}
        {!sheet.defense.armorProficient ? " · Defend costs 2 actions in this armor" : ""}.
      </p>
      {sheet.defense.shield > 0 && character.settings.deflect && (
        <p className="small note">
          <strong>Deflect!</strong> Instead of adding your shield's +{sheet.defense.shield}, you may reduce one attack's damage by {sheet.defense.shield} for free, 1/round (Core Rules p.33).
        </p>
      )}
      <div className="reaction-grid">
        {REACTIONS.map((r) => {
          const used = combat.reactionsUsed.includes(r);
          const ups = upgradesOf(sheet, [reactionId(r)]);
          return (
            <button key={r} type="button" className={`reaction ${used ? "used" : ""}`} title={REACTION_TEXT[r]} aria-label={`${r}${used ? " (used this round)" : ""}`} onClick={() => react(r)}>
              <strong>
                {r}
                <UpgradedMark ups={ups} sheet={sheet} />
              </strong>
              <span className="small">{used ? "used this round" : `${reactionCost(sheet, r)}◆`}</span>
            </button>
          );
        })}
      </div>
      {REACTIONS.map((r) => {
        const ups = upgradesOf(sheet, [reactionId(r)]);
        return ups.length > 0 ? (
          <details key={r} className="reaction-upgrades">
            <summary className="small">✦ {r}: changed by {ups.map((f) => f.def.name).join(", ")}</summary>
            <Upgrades ups={ups} sheet={sheet} onRoll={onRoll} />
          </details>
        ) : null;
      })}
      </details>

      {/* Spells */}
      {sheet.spells.known.length > 0 && (
        <details className="combat-section" open>
          <summary>
            <span>Spells</span>
            <span className="row-meta">{sheet.spells.known.length}</span>
          </summary>
          <p className="small">
            {metaLine([sheet.mana ? `Mana ${sheet.mana.current}/${sheet.mana.max}` : "", sheet.spells.maxTier > 0 ? `Highest tier ${sheet.spells.maxTier}` : "", sheet.spells.schools.map(schoolName).join(", ")])}
          </p>
          {spellGroups(sheet.spells.known).map((g) => (
            <details key={g.key} className="spell-group" open={g.key === "cantrip"}>
              <summary>
                <span>{g.label}</span>
                <span className="row-meta">
                  {g.spells.length} spell{g.spells.length === 1 ? "" : "s"}
                  {g.cost ? ` · ${g.cost} mana` : ""}
                </span>
              </summary>
          <ul className="rows">
            {g.spells.map((s) => {
              const tierNum = typeof s.def.tier === "number" ? s.def.tier : 0;
              const action = spellAction(s.def.id);
              if (!action) return null;
              const extra = upcast[s.def.id] ?? 0;
              const ups = upgradesOf(sheet, [s.def.id]);
              return (
                <li key={s.def.id} className="row-item">
                  <details>
                    <summary>
                      <span className="row-name">
                        {s.def.name}
                        <UpgradedMark ups={ups} sheet={sheet} />
                      </span>
                      <span className="row-meta">
                        {s.def.tier === 0 ? "cantrip" : s.def.tier === "utility" ? "utility" : `T${s.def.tier} · ${s.cost + extra} mana`}
                        {s.def.actions !== undefined ? ` · ${s.def.actions}◆` : ` · ${s.def.castingTime ?? ""}`}
                        {s.def.limit && <UsesNote used={character.play.uses[s.def.id] ?? 0} max={Number(s.def.limit.uses) || 1} />}
                      </span>
                    </summary>
                    {s.def.restriction && <p className="small"><em>{s.def.restriction}</em></p>}
                    <p className="small">{s.def.text}</p>
                    {s.def.upcast && <p className="small"><strong>Upcast:</strong> {s.def.upcast}</p>}
                    {s.def.highLevels && <p className="small"><strong>High Levels:</strong> {s.def.highLevels}</p>}
                    <Upgrades ups={ups} sheet={sheet} onRoll={onRoll} />
                    {tierNum > 0 && s.def.upcast && sheet.spells.maxTier > tierNum && (
                      <label className="small">
                        Upcast with +
                        <input
                          type="number"
                          className="small-input"
                          min={0}
                          max={sheet.spells.maxTier - tierNum}
                          value={extra}
                          onChange={(e) => setUpcast({ ...upcast, [s.def.id]: Math.max(0, Math.min(sheet.spells.maxTier - tierNum, Number(e.target.value) || 0)) })}
                        />{" "}
                        mana
                      </label>
                    )}
                    {hasDiminution && s.cost + extra > 0 && (
                      <fieldset className="choice compact">
                        <legend className="small">Diminution: −1 mana each</legend>
                        {DIMINUTIONS.filter((d) => d.applies(s.def)).map((d) => {
                          const on = (dim[s.def.id] ?? []).includes(d.id);
                          return (
                            <label key={d.id} className="option compact">
                              <input type="checkbox" checked={on} onChange={() => setDim({ ...dim, [s.def.id]: on ? (dim[s.def.id] ?? []).filter((x) => x !== d.id) : [...(dim[s.def.id] ?? []), d.id] })} />
                              <span>
                                <strong>{d.label}</strong> <span className="small">{d.text}</span>
                              </span>
                            </label>
                          );
                        })}
                      </fieldset>
                    )}
                    <SourceTag source={s.def.source} />
                  </details>
                  <button type="button" className="roll-btn" onClick={() => onRoll({ ...rollTargetFor(action), manaCost: action.manaCost, ...((dim[s.def.id] ?? []).includes("weak") && hasDiminution ? { baseAdvantage: -1 } : {}) })}>
                    Cast
                  </button>
                </li>
              );
            })}
          </ul>
            </details>
          ))}
        </details>
      )}

      {/* Conditions and situations */}
      <details className="combat-section" open>
        <summary>
          <span>Conditions</span>
          <span className="row-meta">{character.play.conditions.length || ""}</span>
        </summary>
      <div className="chips">
        {character.play.conditions.length === 0 && <span className="small">None</span>}
        {character.play.conditions.map((c, i) => {
          const def = content.conditions.get(c.id);
          return (
            <span key={`${c.id}-${i}`} className="chip" title={def?.text}>
              {conditionLabel(def?.name ?? c.id, c.note)}
              <button type="button" aria-label={`Remove ${conditionLabel(def?.name ?? c.id, c.note)}`} onClick={() => update(`Remove ${conditionLabel(def?.name ?? c.id, c.note)}`, (d) => void d.play.conditions.splice(i, 1))}>
                ×
              </button>
            </span>
          );
        })}
      </div>
      {!readOnly && (
      <div className="row">
        <select value={addCondition} onChange={(e) => setAddCondition(e.target.value)} aria-label="Add a condition">
          <option value="">Add a condition…</option>
          {[...content.conditions.values()].map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {conditionTakesX(content.conditions.get(addCondition)?.name ?? "") && (
          <input className="small-input" type="number" min={1} max={99} aria-label="X" value={conditionX} onChange={(e) => setConditionX(e.target.value)} />
        )}
        <button
          type="button"
          disabled={!addCondition}
          onClick={() => {
            const def = content.conditions.get(addCondition);
            const takesX = conditionTakesX(def?.name ?? "");
            const x = String(Math.max(1, Math.min(99, Math.floor(Number(conditionX)) || 1)));
            update(`Add ${conditionLabel(def?.name ?? addCondition, takesX ? x : undefined)}`, (d) => {
              // One of each numbered condition: a new X replaces the old one.
              if (takesX) d.play.conditions = d.play.conditions.filter((c) => c.id !== addCondition);
              d.play.conditions.push(takesX ? { id: addCondition, note: x } : { id: addCondition });
            });
            setAddCondition("");
            setConditionX("1");
          }}
        >
          Add
        </button>
      </div>
      )}
      {character.play.conditions.length > 0 && (
        <ul className="small">
          {character.play.conditions.map((c, i) => {
            const def = content.conditions.get(c.id);
            return def ? (
              <li key={`t-${c.id}-${i}`}>
                <strong>{conditionLabel(def.name, c.note)}.</strong> {c.note && conditionTakesX(def.name) ? def.text.replace(/\bX\b/, c.note) : def.text}
              </li>
            ) : null;
          })}
        </ul>
      )}
      {sheet.toggles.length > 0 && (
        <>
          <p className="small subhead">Situations</p>
          {sheet.toggles.map((t) => (
            <label key={t.id} className="option compact">
              <input type="checkbox" checked={t.on} onChange={() => update(`${t.on ? "Clear" : "Set"}: ${t.label}`, (d) => void (d.play.flags[t.id] = !t.on))} />
              <span>{t.label}</span>
            </label>
          ))}
        </>
      )}
      {sheet.hooks.length > 0 && (
        <p className="small note">
          {sheet.hooks.map((h) => `${h.on === "woundGained" ? "When you gain a Wound: " : ""}${h.text}`).join(" ")}
        </p>
      )}
      </details>
    </div>
  );
}
