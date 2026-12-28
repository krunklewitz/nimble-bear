import { useEffect, useRef, useState, type ReactNode } from "react";
import { getContent } from "../../data/content";
import type { ActiveFeature, Sheet, SheetAction } from "../../rules/derive";
import type { Character } from "../../rules/persistence/character";
import { actionText, currentText, featureText } from "../../rules/currentText";
import { diceText, toDice } from "../../rules/formula";
import { isCounterOnly, reactionId, spellDamageBonus, upgradesFor, type CombatFeature } from "../../rules/combat";
import { attackFeature, featureWhens, outOfCombatFeatures, PLAY_WHENS, playCounts, playFeatures, spellWhen, stockSpent, type PlayWhen } from "../../rules/playGroups";
import { ASSESS_CHOICES, assessedSkills, combatReferences, conditionLabel, conditionTakesX, endCombat, isAttack, isOffTurn, QUICK_DC, REACTIONS, reactionCost, spendActions, spendReaction, takeAssess, unspendReaction, type CombatReference, type Reaction } from "../../rules/play";
import { SourceTag, signed, UsesNote } from "../common";
import { canBeThrown, optionUses } from "../../app/rolls";
import { actionChips, actionsText, featureChips, type CostChip } from "../../app/cardCost";
import type { RollTarget } from "../RollDialog";
import { DicePools } from "./DicePools";
import { ResourceCounters } from "./ResourceCounters";
import { Pill, PlayGroup } from "./parts";
import { rollTargetFor } from "./rollTarget";
import { attackGroup } from "../../app/rolls";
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
  { id: "humble", label: "Humble", text: "Range/Reach halved", applies: (sp) => !!(sp.reach || sp.range) },
  { id: "slow", label: "Slow", text: "Spend 1 more action", applies: (sp) => sp.actions !== undefined },
  { id: "weak", label: "Weak", text: "Roll with disadvantage", applies: (sp) => !!sp.roll },
];

export { rollTargetFor };

/** Joins the non-empty bits of a row's summary with " · ". */
const metaLine = (parts: string[]) => parts.filter(Boolean).join(" · ");

/** Spell school ids as names: "fire" → "Fire". */
const schoolName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

/** Features that change an ability, gathered for several ids (an ability and its actions), without repeats. */
export function upgradesOf(sheet: Sheet, ids: string[]): ActiveFeature[] {
  const out = new Map<string, ActiveFeature>();
  for (const id of ids) for (const f of upgradesFor(sheet, id)) if (!ids.includes(f.def.id)) out.set(f.def.id, f);
  return [...out.values()];
}

/** Use counters of a feature that is only a counter (Soul Reaper 1/round): shown with the ability it changes. */
const countersOf = (sheet: Sheet, f: ActiveFeature) =>
  f.def.effects.every((e) => e.type === "grant") ? sheet.actions.filter((a) => a.sourceId === f.def.id && isCounterOnly(a)) : [];

/** Marker after an ability's name when your features change it, with their use counters. */
export function UpgradedMark({ ups, sheet }: { ups: ActiveFeature[]; sheet: Sheet }) {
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
export function Upgrades({ ups, sheet, onRoll }: { ups: ActiveFeature[]; sheet: Sheet; onRoll: (t: RollTarget) => void }) {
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

/** A card's cost bubbles, the same on every card (user request 2026-12-17): actions, mana, what it spends or needs, uses. */
function CostPills({ chips }: { chips: CostChip[] }) {
  return (
    <>
      {chips.map((c, i) =>
        c.kind === "uses" ? (
          <UsesNote key={i} used={c.used} max={c.max} label={c.label} />
        ) : (
          <Pill key={i} {...(c.kind === "mana" ? { kind: "mana" as const } : {})} title={c.title}>
            {c.text}
          </Pill>
        ),
      )}
    </>
  );
}
const actionsPill = (n: number | undefined) => (n === undefined ? null : <Pill title="What it costs on your turn">{actionsText(n)}</Pill>);
const resourceText = (r: CombatFeature["resources"][number]) => r.def.name + " " + (r.max >= 99 ? String(r.current) : r.current + "/" + r.max);

/**
 * One option on the Play tab (Lab sheet v3, layout A): its name, what it does in a line or two, badges for the roll
 * and the cost, and its button. Tap the name or the text to read it in full; an open card takes the full width.
 */
function OptionCard({ name, tag, summary, pills, buttons, wide, children }: { name: ReactNode; tag?: ReactNode; summary?: string | undefined; pills?: ReactNode; buttons?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <li className={`option-card${wide ? " wide" : ""}`}>
      <details>
        <summary>
          <span className="row-name">{name}</span>
          {tag}
        </summary>
        <div className="card-more">{children}</div>
      </details>
      {summary && (
        // The closed card's preview; tapping it opens the card.
        <p className="card-sum small" aria-hidden="true" onClick={(e) => void ((e.currentTarget.previousElementSibling as HTMLDetailsElement).open = true)}>
          {summary}
        </p>
      )}
      <div className="card-foot">
        <span className="card-pills">{pills}</span>
        {buttons && <span className="card-buttons">{buttons}</span>}
      </div>
    </li>
  );
}

/** A small menu on a quick action button (Assess, Grapple). Closes once something is picked, on Escape, or on a tap outside it. */
function QuickMenu({ label, title, children }: { label: string; title: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <span className="quick-menu" ref={box}>
      <button type="button" className="quick-btn" aria-expanded={open} title={title} onClick={() => setOpen(!open)}>
        {label} ▾
      </button>
      {open && (
        <div className="quick-menu-panel" role="menu" aria-label={label}>
          {children(() => setOpen(false))}
        </div>
      )}
    </span>
  );
}

/** Your turn's basics: Initiative, or in a fight the round, Move, Assess, Grapple and End combat. */
function TurnBasics({ sheet, character, update, onRoll }: TabProps) {
  const combat = character.play.combat;
  const ask = useConfirm();
  const [assessChoice, setAssessChoice] = useState<string>("");
  const used = assessedSkills(character);
  const rules = (
    <>
      <p>
        You have 3 actions on your turn, and they all come back at the end of it. Each attack after your first in a turn
        has disadvantage (Rushed Attacks). Core Rules p.14.
      </p>
      <ul>
        <li>
          <strong>Move.</strong> Up to your Speed ({sheet.speed}); Difficult Terrain costs double.
        </li>
        <li>
          <strong>Assess.</strong> Pick one, then a DC {QUICK_DC} skill check. You can't Assess with the same skill twice in an encounter.
          {ASSESS_CHOICES.map((c) => (
            <span key={c.id}>
              {" "}
              <em>{c.name}:</em> {c.text}
            </span>
          ))}
        </li>
        <li>
          <strong>Grapple.</strong> A DC {QUICK_DC} Might or Finesse check on a creature your size or smaller; attacks against either of you have advantage. Breaking free takes an action and a STR or DEX save. Core Rules p.10.
        </li>
      </ul>
    </>
  );
  // The action (and an Assess skill's use) is paid when the roll is made, not if it's cancelled (audit 2026-12-11).
  const check = (label: string, skillId: string, pay: (d: Character) => void) => {
    const sk = sheet.skills.find((x) => x.id === skillId);
    if (sk) onRoll({ kind: "check", label, modifier: sk.total, skill: sk.id, stat: sk.stat, pay });
  };
  return (
    <PlayGroup
      // A fixed heading, not following the turn tracker (user request 2026-12-10): these are for your own turn.
      title="Heroic Actions"
      note="on your turn only"
      label="Combat"
      rules={rules}
      extra={combat.active ? <span className="row-meta section-count">Round {combat.round}</span> : undefined}
    >
      {!combat.active ? (
        <button type="button" className="primary wide" onClick={() => onRoll({ kind: "initiative", label: "Initiative", modifier: sheet.initiative.mod })}>
          Roll Initiative {signed(sheet.initiative.mod)} · starts combat
        </button>
      ) : (
        <>
          <div className="quick-actions">
            <button type="button" className="quick-btn" title="Move up to your Speed: 1 action" onClick={() => update("Move", (d) => spendActions(d, 1))}>
              Move {sheet.speed}
            </button>
            <QuickMenu label="Assess" title={`1 action and a DC ${QUICK_DC} skill check`}>
              {(close) => (
                <>
                  {ASSESS_CHOICES.map((c) => (
                    <button key={c.id} type="button" role="menuitemradio" aria-checked={assessChoice === c.id} className={`menu-item ${assessChoice === c.id ? "on" : ""}`} onClick={() => setAssessChoice(c.id)}>
                      <strong>{c.name}</strong>
                      <span className="small">{c.text}</span>
                    </button>
                  ))}
                  {assessChoice && (
                    <>
                      <p className="small subhead">With which skill? (DC {QUICK_DC})</p>
                      <div className="menu-skills">
                        {sheet.skills.map((sk) => {
                          const done = used.includes(sk.id);
                          const choice = ASSESS_CHOICES.find((c) => c.id === assessChoice);
                          return (
                            <button
                              key={sk.id}
                              type="button"
                              className={`mini ${done ? "used" : ""}`}
                              title={done ? "Already used to Assess this encounter (the GM may still allow it)" : undefined}
                              onClick={() => {
                                const label = `Assess: ${choice?.name ?? ""} (${sk.name}, DC ${QUICK_DC})`;
                                check(label, sk.id, (d) => takeAssess(d, sk.id));
                                setAssessChoice("");
                                close();
                              }}
                            >
                              {sk.name} {signed(sk.total)}
                              {done ? " ✓" : ""}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </>
              )}
            </QuickMenu>
            <QuickMenu label="Grapple" title={`1 action and a DC ${QUICK_DC} Might or Finesse check`}>
              {(close) => (
                <>
                  {["might", "finesse"].map((id) => {
                    const sk = sheet.skills.find((x) => x.id === id);
                    return sk ? (
                      <button
                        key={id}
                        type="button"
                        className="menu-item"
                        onClick={() => {
                          const label = `Grapple (${sk.name}, DC ${QUICK_DC})`;
                          check(label, id, (d) => spendActions(d, 1));
                          close();
                        }}
                      >
                        <strong>Grapple with {sk.name}</strong>
                        <span className="small">{signed(sk.total)} vs DC {QUICK_DC}, a creature your size or smaller</span>
                      </button>
                    ) : null;
                  })}
                  {(["STR", "DEX"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className="menu-item"
                      onClick={() => {
                        const label = `Break free (${st} save)`;
                        onRoll({ kind: "save", label, modifier: sheet.saves[st].mod, baseAdvantage: sheet.saves[st].advantage, stat: st, pay: (d) => spendActions(d, 1) });
                        close();
                      }}
                    >
                      <strong>Break free: {st} save</strong>
                      <span className="small">{signed(sheet.saves[st].mod)}, when you're grappled</span>
                    </button>
                  ))}
                </>
              )}
            </QuickMenu>
            <button type="button" className="mini end-combat" onClick={() => void ask("End combat?", { yes: "End combat" }).then((ok) => ok && update("End combat", (d) => endCombat(d, sheet)))}>
              End combat
            </button>
          </div>
          {sheet.dying && (
            <p className="small">
              Dying: max {sheet.actionsWhileDying} action{sheet.actionsWhileDying === 1 ? "" : "s"}.
            </p>
          )}
        </>
      )}
    </PlayGroup>
  );
}

/**
 * The Play tab (Lab sheet v3, layout A, chosen by the user 2026-12-12): everything the hero can do, each option once,
 * filed under when it's used: My turn, Reactions, Always on, Out of combat (rules/playGroups.ts).
 */
export function PlayTab({ sheet, character, update, onRoll, readOnly = false }: TabProps) {
  const content = getContent();
  const combat = character.play.combat;
  const offTurn = isOffTurn(character);
  const [when, setWhen] = useState<PlayWhen>("turn");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matchesText = (...parts: (string | undefined)[]) => !needle || parts.some((p) => p && p.toLowerCase().includes(needle));
  const [addCondition, setAddCondition] = useState("");
  /** The X of "Empowered X" / "Weakened X" being added. */
  const [conditionX, setConditionX] = useState("1");
  const [upcast, setUpcast] = useState<Record<string, number>>({});
  // Hexbinder Diminution (Hexbinder 3.0 PDF 3, printed 4): -1 mana per condition picked.
  const [dim, setDim] = useState<Record<string, Diminution[]>>({});
  const hasDiminution = sheet.features.some((f) => f.def.id === "feature.hexbinder.diminution" && !f.replacedBy);
  const allAttacks = sheet.actions.filter((a) => a.kind !== "passive" && isAttack(a));
  // Attacks made as a reaction (Beastmaster's Protect Me!, Critter Trap) are listed under Reactions.
  const attacks = allAttacks.filter((a) => a.kind !== "reaction");
  const reactionAttacks = allAttacks.filter((a) => a.kind === "reaction");
  const attacked = Object.values(combat.attacks).reduce((a, b) => a + b, 0) > 0;
  // Reminders for a rest are shown in the Rest window, and purely automatic use-reset hooks run silently.
  const turnHooks = sheet.hooks.filter((h) => h.on !== "fieldRest" && h.on !== "safeRest" && !h.resetUse);
  const features = playFeatures(sheet);
  const references = combatReferences(sheet);
  const offCombat = outOfCombatFeatures(sheet);
  const counts = playCounts(sheet, attacks.length, REACTIONS.length + reactionAttacks.length);
  // Never blocked: the tracker can be wrong, so a used reaction can still be taken; tapping it again takes it back.
  const react = (name: Reaction) => (combat.reactionsUsed.includes(name) ? update(`Take back ${name}`, (d) => unspendReaction(d, sheet, name)) : update(name, (d) => spendReaction(d, sheet, name)));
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
        // Always-on new dice for this spell (Words Like Swords: Vicious Mockery's die is 1d12) show on its card too.
        const newDice = sheet.rollOptions.find((o) => o.change === "setDice" && o.mode === "auto" && !o.when && o.value && [o.action].flat().includes(id))?.value;
        const own = newDice ? s.def.roll.dice.replace(/^\d*d\d+/, newDice) : s.def.roll.dice;
        const formula = bonus ? `${own}+${bonus}` : own;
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
    return { id: s.def.id, name: s.def.name, kind: "spell", actions, manaCost: cost, roll, limit, hitDiceCost: s.def.hitDiceCost, reach: s.def.reach, range: s.def.range, text: currentText(sheet, s.def.text, s.def.now), sourceId: s.def.id };
  };

  const attackCard = (a: SheetAction) => {
    // A feature that only gives this attack (Hex) isn't listed again: what changes it and its notes are shown here.
    const from = attackFeature(sheet, a);
    const ups = upgradesOf(sheet, from ? [a.id, from.feature.def.id] : [a.id]);
    // Options used with this attack (Hexbinder Afflictions with Hex) are listed on its card.
    const refs = references.filter((r) => r.under === a.id);
    // Hex's text already starts "Reach 4, Action: …".
    const where = /^(Reach|Range) /.test(a.text) ? "" : `${a.reach ? `Reach ${a.reach}. ` : ""}${a.range ? `Range ${a.range}. ` : ""}`;
    return (
      <OptionCard
        key={a.id}
        wide={refs.length > 0}
        name={
          <>
            {a.name}
            <UpgradedMark ups={ups} sheet={sheet} />
          </>
        }
        summary={where + actionText(sheet, a)}
        pills={
          <>
            {a.roll && (
              <Pill kind="dice" title="What you roll">
                {diceText(a.roll.dice)}
              </Pill>
            )}
            <CostPills chips={actionChips(sheet, a)} />
            {/* Limited roll bonuses of the feature that gives this attack (inventory audit 2026-12-13). */}
            {(from?.options ?? []).map((o) => {
              const l = optionUses(sheet, o, character.play.uses, offTurn);
              return l ? <UsesNote key={o.id} used={l.used} max={l.max} label={o.label} /> : null;
            })}
            {refs.map((r) => (
              <Pill key={r.pool} title={`Open the card to read your ${r.title}`}>
                {r.features.length} {r.title}
              </Pill>
            ))}
          </>
        }
        buttons={
          a.roll && canBeThrown(a) ? (
            // A weapon you can throw rolls either way from its card (user request 2026-12-17); thrown, it counts as Ranged.
            <>
              <button type="button" className="roll-btn" aria-label={`Roll: Melee (${a.name})`} onClick={() => onRoll(rollTargetFor(a))}>
                Roll: Melee
              </button>
              <button type="button" className="roll-btn" aria-label={`Roll: Thrown (${a.name})`} onClick={() => onRoll({ ...rollTargetFor(a), label: `${a.name} (thrown)`, thrown: true })}>
                Roll: Thrown
              </button>
            </>
          ) : (
            <button type="button" className="roll-btn" onClick={() => onRoll(rollTargetFor(a))}>
              {a.roll ? "Roll" : "Use"}
            </button>
          )
        }
      >
        <p className="small">
          {where}
          {actionText(sheet, a)}
        </p>
        {from && from.how.length > 0 && (
          <ul className="small how">
            {from.how.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}
        <Upgrades ups={ups} sheet={sheet} onRoll={onRoll} />
        {refs.map((r) => (
          <ReferenceBox key={r.pool} r={r} sheet={sheet} onRoll={onRoll} />
        ))}
        {from && <SourceTag source={from.feature.def.source} />}
      </OptionCard>
    );
  };

  const spellCard = (s: Sheet["spells"]["known"][number]) => {
    const tierNum = typeof s.def.tier === "number" ? s.def.tier : 0;
    const action = spellAction(s.def.id);
    // The spell's text as it reads with the hero's features (Poison Mind, Words Like Swords).
    const spellText = currentText(sheet, s.def.text, s.def.now);
    if (!action) return null;
    const extra = upcast[s.def.id] ?? 0;
    const ups = upgradesOf(sheet, [s.def.id]);
    return (
      <OptionCard
        key={s.def.id}
        name={
          <>
            {s.def.name}
            <UpgradedMark ups={ups} sheet={sheet} />
          </>
        }
        summary={(s.def.restriction && !s.def.text.includes(s.def.restriction) ? `${s.def.restriction} ` : "") + spellText}
        pills={
          <>
            {action.roll && (
              <Pill kind="dice" title="What you roll">
                {diceText(action.roll.dice)}
              </Pill>
            )}
            {tierNum > 0 && (
              <Pill kind="mana" title="Mana it costs now">
                {action.manaCost ?? 0} mana
              </Pill>
            )}
            {action.actions !== undefined ? actionsPill(action.actions) : s.def.castingTime ? <Pill title="Casting time">{s.def.castingTime}</Pill> : null}
            {action.hitDiceCost && <Pill title="Your own Hit Dice it spends">{action.hitDiceCost} Hit {action.hitDiceCost === 1 ? "Die" : "Dice"}</Pill>}
            {s.def.limit && <UsesNote used={character.play.uses[s.def.id] ?? 0} max={Number(s.def.limit.uses) || 1} />}
            {sheet.rollOptions
              .filter((o) => o.sourceId === s.def.id)
              .map((o) => {
                const l = optionUses(sheet, o, character.play.uses, offTurn);
                return l && <UsesNote key={o.id} used={l.used} max={l.max} />;
              })}
          </>
        }
        buttons={
          <button
            type="button"
            className="roll-btn"
            disabled={s.aboveTier === true}
            title={s.aboveTier ? `You can cast it once you can cast tier ${tierNum} spells` : undefined}
            onClick={() => onRoll({ ...rollTargetFor(action), manaCost: action.manaCost, ...((dim[s.def.id] ?? []).includes("weak") && hasDiminution ? { baseAdvantage: -1 } : {}) })}
          >
            Cast
          </button>
        }
      >
        {s.aboveTier && <p className="small warn">Not yet: you can cast it once you can cast tier {tierNum} spells.</p>}
        {s.def.restriction && !s.def.text.includes(s.def.restriction) && (
          <p className="small">
            <em>{s.def.restriction}</em>
          </p>
        )}
        <p className="small">{spellText}</p>
        {s.def.upcast && (
          <p className="small">
            <strong>Upcast:</strong> {s.def.upcast}
          </p>
        )}
        {s.def.highLevels && (
          <p className="small">
            <strong>High Levels:</strong> {s.def.highLevels}
          </p>
        )}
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
      </OptionCard>
    );
  };

  /** Spells cast at this time, under plain tier headings (one level, no folds). */
  const matchingSpells = (w: PlayWhen) =>
    sheet.spells.known.filter((s) => spellWhen(s.def) === w && matchesText(s.def.name, currentText(sheet, s.def.text, s.def.now), typeof s.def.tier === "number" ? (s.def.tier === 0 ? "cantrip" : `tier ${s.def.tier}`) : "utility", s.def.school));
  const spellCards = (w: PlayWhen) =>
    spellGroups(matchingSpells(w)).map((g) => (
      <div key={g.key} className="spell-tier">
        <h3 className="small subhead">
          {g.label}
          {g.cost ? ` · ${g.cost} mana` : ""}
        </h3>
        <ul className="option-cards">{g.spells.map(spellCard)}</ul>
      </div>
    ));
  const spellsCount = (w: PlayWhen) => matchingSpells(w).length;
  const manaNote = sheet.mana ? `Mana ${sheet.mana.current}/${sheet.mana.max}` : "";
  const spellsNote = metaLine([manaNote, sheet.spells.maxTier > 0 ? `Highest tier ${sheet.spells.maxTier}` : "", sheet.spells.schools.map(schoolName).join(", ")]);

  /** The buttons of an ability that opens another roll (Opportunistic Snark casts Vicious Mockery; Riposte attacks in melee). */
  const opened = (a: SheetAction): { label: string; target: RollTarget }[] | null => {
    if (!a.opens) return null;
    // A skill check the ability calls for: rolling it is what uses the ability.
    const skill = a.opens.skill ? sheet.skills.find((s) => s.id === a.opens?.skill) : undefined;
    if (skill) return [{ label: `Roll ${skill.name}`, target: { kind: "check", label: a.opens.label ?? `${a.name}: ${skill.name} check`, modifier: skill.total, skill: skill.id, stat: skill.stat, action: a } }];
    const preset = a.opens.options ?? [];
    const group = a.opens.group;
    const spell = a.opens.action ? spellAction(a.opens.action) : null;
    const rolls = spell ? [spell] : attacks.filter((w) => (a.opens?.action ? w.id === a.opens.action : attackGroup(w) === group));
    // Nothing to open (the spell isn't known): the card keeps its plain Use button.
    if (rolls.length === 0) return null;
    return rolls.map((r) => ({ label: rolls.length > 1 ? `${a.name}: ${r.name}` : a.name, target: { ...rollTargetFor(r), label: `${a.name}: ${r.name}`, preset, ...(group ? { group } : {}) } }));
  };
  const featureCard = (x: CombatFeature, when?: PlayWhen) => {
    // Every limited thing the feature gives: its actions and its roll bonuses (Sneak Attack 1/turn…).
    const limits = [
      ...[...x.actions, ...x.attacks].flatMap((a) => (a.limit ? [{ id: a.id, name: a.name, used: a.limit.used, max: a.limit.max }] : [])),
      ...x.options.flatMap((o) => {
        const l = optionUses(sheet, o, character.play.uses, offTurn);
        return l ? [{ id: o.id, name: o.label, ...l }] : [];
      }),
    ];
    const ups = upgradesOf(sheet, [x.feature.def.id, ...x.actions.map((a) => a.id)]);
    const one = x.single;
    // A card listed under both My turn and Reactions shows each list its own buttons (Legendkeeper: Legend's Tale, and the Exerts).
    const every = one ? [one] : x.actions;
    const mine = every.filter((a) => (when === "reaction" ? a.kind === "reaction" : when === "turn" ? a.kind !== "reaction" : true));
    const shown = mine.some((a) => a.kind !== "passive") ? mine : every;
    return (
      <OptionCard
        key={x.feature.def.id}
        name={
          <>
            {one ? one.name : x.feature.def.name}
            <UpgradedMark ups={ups} sheet={sheet} />
          </>
        }
        summary={one ? actionText(sheet, one) : featureText(sheet, x.feature)}
        pills={
          <>
            {one?.roll && !one.spendAny && (
              <Pill kind="dice" title="What you roll">
                {diceText(one.roll.dice)}
              </Pill>
            )}
            <CostPills chips={featureChips(sheet, { feature: x.feature, actions: shown, options: x.options }, character.play.uses, offTurn)} />
            {x.resources.map((r) => (
              <Pill key={r.def.id}>{resourceText(r)}</Pill>
            ))}
          </>
        }
        buttons={
          shown.length > 0
            ? shown.flatMap(
                (a) =>
                  opened(a)?.map((o) => (
                    <button key={`${a.id}:${o.target.action?.id ?? ""}`} type="button" className="roll-btn" title={actionText(sheet, a)} onClick={() => onRoll(o.target)}>
                      {o.label}
                    </button>
                  )) ?? [
                    <button key={a.id} type="button" className="roll-btn" title={actionText(sheet, a)} onClick={() => onRoll(rollTargetFor(a))}>
                      {every.length > 1 || (a.gainDice && !one) ? a.name : a.roll && !a.spendAny ? "Roll" : "Use"}
                    </button>,
                  ],
              )
            : undefined
        }
      >
        {one ? (
          <p className="small">
            {one.reach ? `Reach ${one.reach}. ` : ""}
            {one.range ? `Range ${one.range}. ` : ""}
            {actionText(sheet, one)}
          </p>
        ) : (
          <>
            {limits.length > 1 && (
              <ul className="small how">
                {limits.map((l) => (
                  <li key={l.id}>
                    {l.name}: <UsesNote used={l.used} max={l.max} />
                  </li>
                ))}
              </ul>
            )}
            {x.how.length > 0 && (
              <ul className="small how">
                {x.how.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            )}
            <p className="small feature-text">{featureText(sheet, x.feature)}</p>
          </>
        )}
        <Upgrades ups={ups} sheet={sheet} onRoll={onRoll} />
        {!one && x.attacks.length > 0 && <p className="small">Its attacks are under Attacks: {x.attacks.map((a) => a.name).join(", ")}.</p>}
        <SourceTag source={x.feature.def.source} />
      </OptionCard>
    );
  };
  const featuresAt = (w: PlayWhen) =>
    features.filter((x) => featureWhens(x).includes(w) && matchesText(x.feature.def.name, featureText(sheet, x.feature), x.single?.name, x.single ? actionText(sheet, x.single) : undefined, ...x.actions.flatMap((a) => [a.name, actionText(sheet, a)])));
  const filteredAttacks = attacks.filter((a) => matchesText(a.name, actionText(sheet, a), a.roll?.formula, a.roll?.damageType));
  const filteredReactionAttacks = reactionAttacks.filter((a) => matchesText(a.name, actionText(sheet, a), a.roll?.formula, a.roll?.damageType));
  const filteredReactions = REACTIONS.filter((r) => matchesText(r, REACTION_TEXT[r]));
  const filteredOffCombat = offCombat.filter(({ feature: f, actions: acts }) => matchesText(f.def.name, featureText(sheet, f), ...acts.flatMap((a) => [a.name, actionText(sheet, a)])));
  const fromBirth = (x: CombatFeature) => x.feature.source === "ancestry" || x.feature.source === "background";

  return (
    <div className="play-tab">
      {/* First on the tab, as a bar of its own right under the sheet's tabs (user request 2026-12-17). */}
      {/* Not form buttons: the GM's read-only view disables the sheet's form controls, and these only change what's shown. */}
      <div className="play-when" role="toolbar" aria-label="Show options for">
        {PLAY_WHENS.map((w) => (
          <span
            key={w.id}
            role="button"
            tabIndex={0}
            className={`when-chip${when === w.id ? " on" : ""}`}
            aria-pressed={when === w.id}
            onClick={() => setWhen(w.id)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              setWhen(w.id);
            }}
          >
            {w.label} <span className="when-count">{counts[w.id]}</span>
          </span>
        ))}
      </div>
      {readOnly && combat.active && (
        <p className="small">
          Round {combat.round} · {offTurn ? "others' turns" : "their turn"} · {combat.actions} action{combat.actions === 1 ? "" : "s"} left
        </p>
      )}
      <DicePools sheet={sheet} update={update} onRoll={onRoll} />
      <ResourceCounters sheet={sheet} update={update} />

      {!readOnly && (
        <div className="quick-filter">
          <input
            type="search"
            className="filter-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter attacks, abilities, spells…"
            aria-label="Filter Play options"
          />
          {query && (
            <button type="button" className="filter-clear" aria-label="Clear filter" onClick={() => setQuery("")}>
              ×
            </button>
          )}
        </div>
      )}

      {when === "turn" && (
        <>
          {!readOnly && !needle && <TurnBasics sheet={sheet} character={character} update={update} onRoll={onRoll} />}
          {(!needle || filteredAttacks.length > 0) && (
            <PlayGroup
              id="sheet-attacks"
              title="Attacks"
              note={String(filteredAttacks.length)}
              extra={attacked ? <Pill title="Each attack after your first in a turn has disadvantage (Rushed Attacks, Core Rules p.14)">Attacked ✓ · the next is rushed</Pill> : undefined}
            >
              {filteredAttacks.length === 0 && <p className="small">No attacks yet.</p>}
              <ul className="option-cards">{filteredAttacks.map(attackCard)}</ul>
              {!needle &&
                references
                  .filter((r) => !attacks.some((a) => a.id === r.under))
                  .map((r) => (
                    <ReferenceBox key={r.pool} r={r} sheet={sheet} onRoll={onRoll} />
                  ))}
            </PlayGroup>
          )}
          {featuresAt("turn").length > 0 && (
            <PlayGroup title="Class actions" note={String(featuresAt("turn").length)}>
              <ul className="option-cards">{featuresAt("turn").map((x) => featureCard(x, "turn"))}</ul>
            </PlayGroup>
          )}
          {spellsCount("turn") > 0 && (
            <PlayGroup id="sheet-spells" title="Spells" note={metaLine([String(spellsCount("turn")), spellsNote])}>
              {spellCards("turn")}
            </PlayGroup>
          )}
          {needle && filteredAttacks.length === 0 && featuresAt("turn").length === 0 && spellsCount("turn") === 0 && (
            <p className="small filter-empty">No matching options under My turn. Try another tab or clear the filter.</p>
          )}
        </>
      )}

      {when === "reaction" && (
        <>
          {(!needle || filteredReactions.length > 0) && (
            <PlayGroup
              title="Heroic Reactions"
              note="only on others' turns"
              label="Reactions"
              extra={combat.reactionsUsed.length ? <span className="row-meta section-count">{combat.reactionsUsed.length} used</span> : undefined}
              rules={
                <>
                  <p>
                    Each costs 1 action and is 1/round, and you start your next turn with fewer actions; 1/turn abilities work again on other creatures' turns (Core Rules p.13, p.15). Defense {sheet.defense.value}
                    {!sheet.defense.armorProficient ? "; Defend costs 2 actions in this armor (Core Rules p.32)" : ""}.
                  </p>
                  <ul>
                    {REACTIONS.map((r) => (
                      <li key={r}>
                        <strong>{r}.</strong> {REACTION_TEXT[r]}
                      </li>
                    ))}
                  </ul>
                </>
              }
            >
              <p className="small">1 action each, once a round each.{readOnly ? "" : " Tap Take when you use one; tap again to take it back."}</p>
              {sheet.defense.shield > 0 && character.settings.deflect && (
                <p className="small note">
                  <strong>Deflect!</strong> Instead of adding your shield's +{sheet.defense.shield}, you may reduce one attack's damage by {sheet.defense.shield} for free, 1/round (Core Rules p.33).
                </p>
              )}
              <ul className="option-cards">
                {filteredReactions.map((r) => {
                  const used = combat.reactionsUsed.includes(r);
                  const ups = upgradesOf(sheet, [reactionId(r)]);
                  return (
                    <OptionCard
                      key={r}
                      name={
                        <>
                          {r}
                          <UpgradedMark ups={ups} sheet={sheet} />
                        </>
                      }
                      summary={REACTION_TEXT[r]}
                      pills={actionsPill(reactionCost(sheet, r))}
                      buttons={
                        <button type="button" className={`quick-btn reaction ${used ? "used" : ""}`} aria-pressed={used} aria-label={`${r}${used ? " (used this round)" : ""}`} onClick={() => react(r)}>
                          {used ? "✓ Taken" : "Take"}
                        </button>
                      }
                    >
                      <p className="small">{REACTION_TEXT[r]}</p>
                      <Upgrades ups={ups} sheet={sheet} onRoll={onRoll} />
                    </OptionCard>
                  );
                })}
              </ul>
            </PlayGroup>
          )}
          {filteredReactionAttacks.length > 0 && (
            <PlayGroup title="Attacks as a reaction" note={String(filteredReactionAttacks.length)}>
              <ul className="option-cards">{filteredReactionAttacks.map(attackCard)}</ul>
            </PlayGroup>
          )}
          {featuresAt("reaction").length > 0 && (
            <PlayGroup title="Class reactions" note={String(featuresAt("reaction").length)}>
              <ul className="option-cards">{featuresAt("reaction").map((x) => featureCard(x, "reaction"))}</ul>
            </PlayGroup>
          )}
          {spellsCount("reaction") > 0 && (
            <PlayGroup title="Spells you cast as a reaction" note={metaLine([String(spellsCount("reaction")), manaNote])}>
              {spellCards("reaction")}
            </PlayGroup>
          )}
          {needle && filteredReactions.length === 0 && filteredReactionAttacks.length === 0 && featuresAt("reaction").length === 0 && spellsCount("reaction") === 0 && (
            <p className="small filter-empty">No matching reactions. Try another tab or clear the filter.</p>
          )}
        </>
      )}

      {when === "always" && (
        <>
          <PlayGroup title="Always on" note={String(featuresAt("always").length)}>
            <p className="small">These change your other rolls and options. Some have a Use button to count their uses.</p>
            {featuresAt("always").length === 0 && <p className="small">{needle ? "No matching always-on abilities." : "Nothing yet."}</p>}
            <ul className="option-cards">
              {featuresAt("always")
                .filter((x) => !fromBirth(x))
                .map((x) => featureCard(x))}
            </ul>
            {featuresAt("always").some(fromBirth) && (
              <>
                <h3 className="small subhead">From ancestry &amp; background</h3>
                <ul className="option-cards">{featuresAt("always").filter(fromBirth).map((x) => featureCard(x))}</ul>
              </>
            )}
          </PlayGroup>

          <PlayGroup title="Conditions" note={character.play.conditions.length ? String(character.play.conditions.length) : "none"}>
            <div className="chips">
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
          </PlayGroup>

          {(sheet.toggles.length > 0 || turnHooks.length > 0) && (
            <PlayGroup title="Situations" note="tick what applies now; your rolls follow">
              {sheet.toggles.map((t) => (
                <label key={t.id} className="option compact">
                  <input type="checkbox" checked={t.on} onChange={() => update(`${t.on ? "Clear" : "Set"}: ${t.label}`, (d) => void (d.play.flags[t.id] = !t.on))} />
                  <span>{t.label}</span>
                </label>
              ))}
              {turnHooks.length > 0 && <p className="small note">{turnHooks.map((h) => `${h.on === "woundGained" ? "When you gain a Wound: " : ""}${h.text}`).join(" ")}</p>}
            </PlayGroup>
          )}
        </>
      )}

      {when === "out" && (
        <>
          <PlayGroup title="Out of combat" note={String(filteredOffCombat.length)}>
            <p className="small">For between fights: rests, travel, talking and skill checks.</p>
            {filteredOffCombat.length === 0 && spellsCount("out") === 0 && <p className="small">{needle ? "No matching out-of-combat options." : "Nothing yet. Everything your hero has is listed on the Reference tab."}</p>}
            <ul className="option-cards">
              {filteredOffCombat.map(({ feature: f, actions: every }) => {
                // Buttons that spend a stock you only hold now and then (pastries) show while you hold some, with one count for all.
                const stock = [...new Set(every.flatMap((a) => stockSpent(sheet, a) ?? []))];
                const actions = every.filter((a) => (stockSpent(sheet, a)?.current ?? 1) > 0);
                const chips = [
                  ...featureChips(sheet, { feature: f, actions: every.filter((a) => !stockSpent(sheet, a)), options: sheet.rollOptions.filter((o) => o.sourceId === f.def.id) }, character.play.uses, offTurn),
                  ...stock.filter((r) => r.current > 0).map((r) => ({ kind: "resource" as const, text: `${r.def.name}: ${r.current} left`, title: "What you have left" })),
                ];
                return (
                <OptionCard
                  key={f.def.id}
                  name={f.def.name}
                  summary={featureText(sheet, f)}
                  pills={<CostPills chips={chips} />}
                  buttons={
                    actions.length > 0
                      ? actions.flatMap(
                          (a) =>
                            opened(a)?.map((o) => (
                              <button key={`${a.id}:${o.label}`} type="button" className="roll-btn" onClick={() => onRoll(o.target)}>
                                {o.label}
                              </button>
                            )) ?? [
                              <button key={a.id} type="button" className="roll-btn" onClick={() => onRoll(rollTargetFor(a))}>
                                {actions.length > 1 ? a.name : a.roll ? "Roll" : "Use"}
                              </button>,
                            ],
                        )
                      : undefined
                  }
                >
                  <p className="small feature-text">{featureText(sheet, f)}</p>
                  <SourceTag source={f.def.source} />
                </OptionCard>
                );
              })}
            </ul>
          </PlayGroup>
          {spellsCount("out") > 0 && (
            <PlayGroup title="Spells with a casting time" note={metaLine([String(spellsCount("out")), manaNote])}>
              {spellCards("out")}
            </PlayGroup>
          )}
        </>
      )}

      <p className="play-key small">
        Key: <Pill kind="dice">1d6</Pill> what you roll · <Pill>1 action</Pill> what it costs on your turn · <Pill kind="mana">1 mana</Pill> mana it costs · <span className="upgraded">✦</span> changed by one of your features.
      </p>
    </div>
  );
}

/** Options used with an attack (Hexbinder Afflictions), with the rule that governs them. */
function ReferenceBox({ r, sheet, onRoll }: { r: CombatReference; sheet: Sheet; onRoll: (t: RollTarget) => void }) {
  return (
    <div className="reference-box" role="group" aria-label={r.title}>
      <p className="small subhead">
        {r.title} <span className="section-note">{r.features.length}</span>
      </p>
      <p className="small">
        {r.rule} <SourceTag source={r.source} />
      </p>
      <ul className="reference-rows">
        {r.features.map((f) => (
          <li key={f.def.id}>
            <span className="row-name">{f.def.name}</span> <span className="reference-text">{featureText(sheet, f)}</span>
            {/* An option with its own ability (Hexbinder's Doomed, 1/encounter) keeps its counter and button (audit 2026-12-13). */}
            {sheet.actions
              .filter((a) => a.sourceId === f.def.id && a.kind !== "passive")
              .map((a) => (
                <span key={a.id} className="reference-use">
                  {a.limit && <UsesNote used={a.limit.used} max={a.limit.max} />}
                  <button type="button" className="roll-btn" title={actionText(sheet, a)} aria-label={`${a.roll ? "Roll" : "Use"} ${a.name}`} onClick={() => onRoll(rollTargetFor(a))}>
                    {a.roll ? "Roll" : "Use"}
                  </button>
                </span>
              ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
