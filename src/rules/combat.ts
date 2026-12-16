// Which features give a direct combat benefit, for the Combat tab's "Class Abilities".
// A feature counts when it changes rolls (roll options), grants an action, has a combat
// resource or trigger, changes a combat number, or (if it's text only) its rules text is
// about combat. Spell access, stat increases and "gain your subclass feature" lines don't.
//
// Features that change another ability (FeatureDef.modifies, e.g. Soul Reaper changes the
// Lifebinding Spirit cantrip and its Harm attack) are shown with that ability instead.
import type { Effect, FeatureDefT } from "../data/schema";
import type { ActiveFeature, Sheet, SheetAction, SheetResource } from "./derive";
import { isAttack, REACTIONS, type Reaction } from "./play";

export interface CombatFeature {
  feature: ActiveFeature;
  /** Non-attack actions it grants (attacks are listed under Attacks). */
  actions: SheetAction[];
  /** Attacks it grants (shown under Attacks; referenced here for context). */
  attacks: SheetAction[];
  options: Sheet["rollOptions"];
  resources: SheetResource[];
  /** One-line summary of how the sheet uses it. */
  how: string[];
  /**
   * Set when the feature only gives you this one ability (e.g. My Buddy! gives Mend; its Harm
   * attack is under Attacks): the Combat tab shows the ability itself instead of the feature.
   */
  single?: SheetAction;
}

/** Effects that just hand over abilities (and the resource they spend), with no rule of their own. */
const WRAPPER_EFFECTS = new Set<Effect["type"]>(["spells", "grant", "resource", "text", "setVar"]);

const COMBAT_TEXT = /\b(attacks?|attacking|damage|crits?|Initiative|Defend(ing)?|Interpose|actions?|reactions?|encounters?|combat|round|turn|Dying|Wounds?|Defense|advantage|disadvantage|Reach|Range|Momentum|Burst)\b/i;
const COMBAT_TARGETS = /^(defense|initiative|speed|damage\.|var\.|maxWounds|saveDc)/;
const NOT_COMBAT_TEXT = /^Gain your .* subclass feature\.?$|^You may now cast/i;

/** An action that only counts uses of a printed limit: no roll and no cost besides the limit. */
export function isCounterOnly(a: SheetAction): boolean {
  return !a.roll && a.limit !== undefined && !a.actions && !a.manaCost && !a.resourceCost && !a.hitDiceCost && !a.consumes;
}

/** Effects the leveler and the sheet take care of completely: picks, spell access, numbers. */
const BOOKKEEPING_EFFECTS = new Set<Effect["type"]>(["choice", "spells", "setVar", "modifier", "proficiency", "replace"]);

/**
 * True for features a player never needs to look up: stat increases, "choose a 2nd X" (the
 * pick is listed itself), "gain your subclass feature", spell tiers and their mana pool, and
 * upgrades that only change a number shown elsewhere (Sneak Attack becomes 1d8). Features with
 * anything done by hand, an ability, a trigger or a rule of their own are kept.
 */
export function isBookkeeping(def: FeatureDefT): boolean {
  if (/\.subclass(-\d+)?$/.test(def.id)) return true;
  if (def.automation !== "full" || def.effects.length === 0) return false;
  const spellAccess = def.effects.some((e) => e.type === "spells");
  return def.effects.every((e) => BOOKKEEPING_EFFECTS.has(e.type) || (e.type === "resource" && spellAccess));
}

/** The id a feature's `modifies` uses for a basic reaction, e.g. "reaction.opportunity-attack". */
export function reactionId(name: Reaction): string {
  return "reaction." + name.toLowerCase().replace(/ /g, "-");
}

function isCombatEffect(e: Effect, sheet: Sheet): boolean {
  switch (e.type) {
    case "rollOption":
    case "grant":
    case "hook":
    case "resourceChange":
      return true;
    case "resource":
      return e.resource.id !== sheet.mana?.def.id;
    case "modifier":
      return COMBAT_TARGETS.test(e.target);
    case "setVar":
      return true;
    default:
      return false;
  }
}

/** Active features that can appear on the Combat tab (not replaced, not marked combat: false). */
const activeFeatures = (sheet: Sheet) => sheet.features.filter((f) => !f.replacedBy && f.def.combat !== false);

/**
 * The hero's features that change the ability with this id (a feature, spell, action,
 * `attack.<weapon id>` or `reaction.<name>`), followed by features that change those, in
 * the order gained.
 */
export function upgradesFor(sheet: Sheet, id: string): ActiveFeature[] {
  const out: ActiveFeature[] = [];
  const seen = new Set<string>([id]);
  const visit = (target: string) => {
    for (const f of activeFeatures(sheet)) {
      if (seen.has(f.def.id) || !f.def.modifies?.includes(target)) continue;
      seen.add(f.def.id);
      out.push(f);
      visit(f.def.id);
    }
  };
  visit(id);
  return out;
}

/** An ability or bonus that comes from a pick inside the feature (Beastmaster: the companion you chose). */
const givesByPick = (sheet: Sheet, id: string) => sheet.actions.some((a) => a.sourceId === id) || sheet.rollOptions.some((o) => o.sourceId === id);

export function combatFeatures(sheet: Sheet): CombatFeature[] {
  const out: CombatFeature[] = [];
  for (const f of activeFeatures(sheet)) {
    const effects = f.def.effects;
    const textOnly = effects.every((e) => e.type === "text");
    const combat = effects.some((e) => isCombatEffect(e, sheet)) || givesByPick(sheet, f.def.id) || (textOnly && COMBAT_TEXT.test(f.def.text) && !NOT_COMBAT_TEXT.test(f.def.text.trim()));
    if (!combat) continue;
    const granted = sheet.actions.filter((a) => a.sourceId === f.def.id);
    const options = sheet.rollOptions.filter((o) => o.sourceId === f.def.id);
    const resourceIds = new Set(effects.flatMap((e) => (e.type === "resource" ? [e.resource.id] : [])));
    const resources = sheet.resources.filter((r) => resourceIds.has(r.def.id));
    const how: string[] = [];
    for (const o of options) {
      const situation = typeof o.when === "object" ? o.when.situation : "";
      if ((o.change === "addDice" || o.change === "add") && /\bcrit/i.test(situation)) how.push(`${o.label}: added automatically when you crit`);
      else if (o.autoOnCrit) how.push(`${o.label}: switch it on in Next roll (or the dialog box) before you attack; on a hit it's added. Added automatically on a crit`);
      else if (o.change === "critRange") how.push(`${o.label}: applied automatically`);
      else if (o.mode === "auto" && !o.when) how.push(`${o.label}: applied automatically`);
      else if (o.withOptions) continue;
      else if (["advantage", "disadvantage", "addDice", "add", "floor", "setPrimary", "setDice", "multiplyDice", "multiplyDamage", "autoCrit", "adjustPrimary", "critInstead"].includes(o.change)) how.push(`${o.label}: switch it on in Next roll or the dialog box${situation ? ` (${situation})` : ""}`);
      // Anything else isn't noted: players read the feature's own text (user request, v0.8.6:
      // "Apply by hand" read like a rules term).
    }
    const actions = granted.filter((a) => !isAttack(a));
    const item: CombatFeature = { feature: f, actions, attacks: granted.filter((a) => isAttack(a)), options, resources, how };
    const only = actions.length === 1 ? actions[0] : undefined;
    // Its resources must be what that ability spends (Mend's uses), or the feature is more than a wrapper.
    const wrapper = effects.every((e) => WRAPPER_EFFECTS.has(e.type));
    if (only && wrapper && resources.every((r) => only.resourceCost?.id === r.def.id)) item.single = only;
    // Only grants attacks (Hex): they're listed under Attacks, so the feature adds nothing here.
    if (wrapper && actions.length === 0 && item.attacks.length > 0 && resources.length === 0) continue;
    out.push(item);
  }

  // A feature that only changes another ability moves under that ability when the Combat tab shows it.
  // Features with their own buttons or trackers (granted actions, resources) stay listed.
  const ownIds = new Set(out.map((x) => x.feature.def.id));
  const shown = new Set<string>([...sheet.actions.map((a) => a.id), ...sheet.spells.known.map((s) => s.def.id), ...REACTIONS.map(reactionId)]);
  const byId = new Map(activeFeatures(sheet).map((f) => [f.def.id, f]));
  // Shown on the tab: listed itself (a combat feature, action, spell or reaction), or moved under something shown.
  const isShown = (id: string, path: Set<string>): boolean => {
    if (shown.has(id) || ownIds.has(id)) return true;
    const f = byId.get(id);
    return f !== undefined && !path.has(id) && movesUnder(f, new Set([...path, id]));
  };
  const movesUnder = (f: ActiveFeature, path: Set<string>): boolean => {
    const x = out.find((c) => c.feature.def.id === f.def.id);
    // A use counter alone (Soul Reaper 1/round) moves with it: its Use button is shown there.
    const counterOnly = f.def.effects.every((e) => e.type === "grant") && (x?.actions ?? []).every(isCounterOnly);
    if (x && ((x.actions.length > 0 && !counterOnly) || x.resources.length > 0)) return false;
    return (f.def.modifies ?? []).some((t) => isShown(t, path));
  };
  return out.filter((x) => !movesUnder(x.feature, new Set([x.feature.def.id])));
}

/**
 * Extra flat damage for a spell roll: a cantrip's "High Levels" line ("+N damage every 5th level",
 * "+STR damage every 5 levels", Core 3.2 PDF 24–26, Shepherd 3.0 PDF 4) and a plain "+N damage"
 * upcast per extra mana (Core p.47). Choices ("… OR …") and other wordings are left by hand.
 */
export function spellDamageBonus(spell: { highLevels?: string | undefined; upcast?: string | undefined }, level: number, extraMana: number, scope: Record<string, number>): number {
  const value = (v: string) => (/^\d+$/.test(v) ? Number(v) : (scope[v] ?? 0));
  let bonus = 0;
  const high = spell.highLevels?.match(/^\+(\d+|[A-Z]{3}) damage every 5(?:th)? levels?\.$/);
  if (high?.[1]) bonus += value(high[1]) * Math.floor(level / 5);
  const up = spell.upcast?.match(/^\+(\d+|[A-Z]{3}) damage(?:\.$| and )/);
  if (up?.[1] && !/\bOR\b/.test(spell.upcast ?? "")) bonus += value(up[1]) * extraMana;
  return bonus;
}
