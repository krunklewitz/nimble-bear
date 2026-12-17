// Turns a sheet + a chosen action/check into a roll, and a roll into a shareable message.
// No React. Uses the dice engine (rules/dice.ts) and the character's roll options.
import type { RollOptionDefT } from "../data/schema";
import { plainTotal, resolveAttack, resolveD20, rollAttackDice, rollBonus, rollD20, rollPlain, type AttackInput, type AttackResult, type BonusDice, type D20Result, type FlatPart, type PrimarySet, type RolledDie, type Rng } from "../rules/dice";
import type { Sheet, SheetAction } from "../rules/derive";
import { expandVars, keepHighest, stepSides } from "../rules/derive";
import { diceText, toDice, type DiceSpec } from "../rules/formula";
import type { RollMessage } from "../platform/types";

export type RollKind = "attack" | "heal" | "check" | "save" | "initiative" | "plain";

export interface OptionView {
  option: RollOptionDefT & { sourceId: string };
  /** auto: always applied; toggle: the player decides; reminder: shown, applied by hand. */
  how: "auto" | "toggle" | "reminder";
  /** Applied only on a crit (Sneak Attack, Cunning Strike). */
  onCrit: boolean;
  /** A toggle that also applies by itself on a crit (Hex's +LVL damage). */
  critAuto: boolean;
  used: number;
  max: number | null;
  /** What it spends, and how much of that is left (Zealot: mana; Thrill of the Hunt shots: charges). */
  spends?: { name: string; left: number } | undefined;
  /** The most times the player may pay for it (Zealot: the highest tier unlocked); absent when it's simply on or off. */
  maxUnits?: number | undefined;
  /** What one time costs, when it's more than 1 (Piercing Blows: 2 Momentum for each advantage). */
  unitCost?: number | undefined;
  /** At most this many options of the group on one roll. */
  exclusive?: { group: string; max: number } | undefined;
}

/** Where an option's uses are counted: its own, or another ability's it shares them with. */
export const usesKey = (o: RollOptionDefT): string => o.countsAs ?? o.id;

/** `spend` from your own Hit Dice instead of a resource (Infuse Strength). */
export const HIT_DICE = "hit-dice";

/** What a roll is, for options that only go with some attacks: a weapon, a Reach attack, one that adds STR, a spell. */
export function attackTags(a: SheetAction | undefined, group: string | undefined): string[] {
  if (!a) return [];
  const tags: string[] = [];
  if (a.kind === "weapon") tags.push("weapon");
  if (a.kind === "spell") tags.push("spell");
  if (group === "ranged" && canBeThrown(a)) tags.push("thrown");
  // "Roll 1d12 for an unarmed attack instead of 1d4" (Galeforce Strike, Zephyr 3.1 PDF 3): a melee attack.
  if (a.kind === "attack" && a.roll?.damageType === "unarmed") tags.push("melee");
  if (group === "melee" || (a.reach !== undefined && a.range === undefined)) tags.push("reach");
  if (a.roll?.formula.includes("STR")) tags.push("str");
  return tags;
}

/** Melee or ranged, for a weapon; nothing else has a group. A weapon that can be thrown is melee until it is. */
export const attackGroup = (a: SheetAction): string | undefined => (a.kind === "weapon" ? (a.range && !a.range.includes("thrown") ? "ranged" : "melee") : undefined);
export const canBeThrown = (a: SheetAction | undefined): boolean => a?.kind === "weapon" && a.range?.includes("thrown") === true;

const CRIT_SITUATION = /\bcrit/i;

/** Roll options relevant to a roll, and how each one is handled. */
/** Checks a fixed condition ("self.dying"…) against the sheet; undefined for situations the player judges. */
function conditionHolds(sheet: Sheet, when: RollOptionDefT["when"]): boolean | undefined {
  if (typeof when !== "string") return undefined;
  if (when === "self.dying") return sheet.dying;
  if (when === "self.bloodied") return sheet.hp.current <= Math.floor(sheet.hp.max / 2);
  if (when === "self.fullHp") return sheet.hp.current >= sheet.hp.max;
  return undefined;
}

/** A roll option's limit as used/max (1/turn options are fresh on another creature's turn, Core p.13). */
export function optionUses(sheet: Sheet, o: RollOptionDefT, uses: Record<string, number>, offTurn = false): { used: number; max: number } | null {
  if (!o.limit) return null;
  const max = Number(o.limit.uses.match(/^\d+$/) ? o.limit.uses : sheet.scope[o.limit.uses] ?? 1);
  return { used: offTurn && o.limit.per === "turn" ? 0 : (uses[usesKey(o)] ?? 0), max };
}

export function optionsFor(
  sheet: Sheet,
  kind: RollKind,
  scope: { skill?: string | undefined; stat?: string | undefined; group?: string | undefined; action?: string | undefined; tags?: string[] | undefined },
  uses: Record<string, number>,
  offTurn = false,
): OptionView[] {
  const on = kind === "attack" ? ["attack", "damage", "any"] : kind === "heal" ? ["heal", "any"] : kind === "plain" ? ["any"] : [kind, "any"];
  return sheet.rollOptions
    .filter((o) => on.includes(o.on))
    // Healing and plain dice have no advantage.
    .filter((o) => (kind !== "heal" && kind !== "plain") || (o.change !== "advantage" && o.change !== "disadvantage"))
    .filter((o) => !o.scope || o.scope === scope.skill || o.scope === scope.stat || o.scope === scope.group || scope.tags?.includes(o.scope) === true)
    .filter((o) => !o.action || (scope.action !== undefined && [o.action].flat().includes(scope.action)))
    // A condition the sheet thinks is false (not at full HP, not Dying) doesn't hide the bonus: the
    // tracker can be wrong, so it's offered unticked and the player can tick it.
    .map((o) => {
      const onCrit = (o.change === "addDice" || o.change === "add") && typeof o.when === "object" && CRIT_SITUATION.test(o.when.situation);
      const automatic = ["advantage", "disadvantage", "addDice", "add", "floor", "setPrimary", "critRange", "setDice", "multiplyDice", "multiplyDamage", "autoCrit", "adjustPrimary", "critInstead", "maximize", "critEarlier", "anyDieCrits", "critDie", "firstCritDie", "stepDie", "lowIsTwenty"].includes(o.change);
      // Judgment Dice add their damage only while you have some (Unending Judgment: only while you have none).
      const held = o.needs ? (sheet.resources.find((r) => r.def.id === o.needs?.resource)?.current ?? 0) : 0;
      const ready = !o.needs || (o.needs.empty ? held === 0 : held > 0);
      const fixed = conditionHolds(sheet, o.when) === true;
      const lim = optionUses(sheet, o, uses, offTurn);
      const max = lim ? lim.max : null;
      const used = lim ? lim.used : 0;
      // Used up: never blocked (the tracker can be wrong), but no longer applied by itself; the player ticks it.
      const spent = max !== null && used >= max;
      const autoHow: OptionView["how"] = !automatic ? "reminder" : o.mode === "auto" && (!o.when || onCrit || fixed) && ready && !o.perUnit ? "auto" : "toggle";
      const how: OptionView["how"] = spent && autoHow === "auto" ? "toggle" : autoHow;
      const pool = o.spend ? sheet.resources.find((r) => r.def.id === o.spend?.resource) : undefined;
      const pays = o.spend?.resource === HIT_DICE ? { name: "Hit Dice", left: sheet.hitDice.remaining } : pool ? { name: pool.def.name, left: pool.current } : undefined;
      const unitCost = o.perUnit && o.spend && o.spend.amount !== "all" ? flatValue(sheet, o.spend.amount) : 1;
      return {
        option: o,
        how,
        onCrit,
        critAuto: o.autoOnCrit === true && !spent,
        used,
        max,
        ...(pays ? { spends: pays } : {}),
        ...(o.perUnit && !o.perUnit.sameAs ? { maxUnits: Math.max(1, flatValue(sheet, o.perUnit.max)) } : {}),
        ...(unitCost > 1 ? { unitCost } : {}),
        ...(o.exclusive ? { exclusive: { group: o.exclusive.group, max: o.exclusive.max ? flatValue(sheet, o.exclusive.max) : 1 } } : {}),
      };
    });
}

/** Ticks an option on or off, keeping to "one of these" groups (Hunter's Mark: advantage OR damage). */
export function toggleOption(toggles: string[], v: OptionView, options: OptionView[]): string[] {
  if (toggles.includes(v.option.id)) return toggles.filter((x) => x !== v.option.id);
  const ex = v.exclusive;
  if (!ex) return [...toggles, v.option.id];
  const same = toggles.filter((id) => options.some((o) => o.option.id === id && o.exclusive?.group === ex.group));
  const drop = new Set(same.slice(0, Math.max(0, same.length - ex.max + 1)));
  return [...toggles.filter((id) => !drop.has(id)), v.option.id];
}

/** Where the player is rolling: attacks, heals and combat checks (Play), skills, or saves. */
export type RollArea = "attack" | "check" | "save";

/**
 * The bonuses the player switches on before a one-tap roll: every one that fits something this hero can roll there. Left
 * out: what applies by itself but doesn't right now (no Judgment Dice, not Bloodied); the roll window still offers those.
 */
export function rollSwitches(sheet: Sheet, area: RollArea, uses: Record<string, number>, offTurn = false): OptionView[] {
  const found = new Map<string, OptionView>();
  const add = (list: OptionView[]) => {
    for (const v of list) if (v.how === "toggle" && !v.option.after && (v.option.mode === "toggle" || (typeof v.option.when === "object" && !v.option.needs))) found.set(v.option.id, v);
  };
  const checks = () => sheet.skills.flatMap((s) => optionsFor(sheet, "check", { skill: s.id, stat: s.stat }, uses, offTurn));
  if (area === "check") add(checks());
  else if (area === "save") for (const stat of ["STR", "DEX", "INT", "WIL"]) add(optionsFor(sheet, "save", { stat }, uses, offTurn));
  else {
    for (const a of sheet.actions) {
      if (a.kind === "passive" || !a.roll || !["damage", "aoe", "heal"].includes(a.roll.kind)) continue;
      const group = attackGroup(a);
      for (const g of canBeThrown(a) ? [group, "ranged"] : [group]) add(optionsFor(sheet, a.roll.kind === "heal" ? "heal" : "attack", { group: g, action: a.id, tags: attackTags(a, g) }, uses, offTurn));
    }
    for (const { def, aboveTier } of sheet.spells.known) {
      if (!def.roll || aboveTier) continue;
      const tags = def.reach !== undefined && def.range === undefined ? ["spell", "reach"] : ["spell"];
      add(optionsFor(sheet, def.roll.kind === "heal" ? "heal" : "attack", { action: def.id, tags }, uses, offTurn));
    }
    // Checks made in a fight (Assess, Grapple) with a bonus that is used up (Quick Read).
    add(checks().filter((v) => v.option.limit ?? v.option.spend));
  }
  return sheet.rollOptions.flatMap((o) => found.get(o.id) ?? []);
}

/** A bonus's name on its switch: the part before its explanation. Two that would read the same keep theirs, less the words
 *  they all end with ("vs your Quarry"), so the strip stays short. */
export function switchName(v: OptionView, all: OptionView[]): string {
  const short = (x: OptionView) => x.option.label.split(/: | \(/)[0] ?? x.option.label;
  const same = all.filter((o) => short(o) === short(v)).map((o) => o.option.label.split(" "));
  if (same.length < 2) return short(v);
  const words = v.option.label.split(" ");
  let end = 0;
  while (end < words.length - 1 && same.every((w) => w.length > end + 1 && w[w.length - 1 - end] === words[words.length - 1 - end])) end += 1;
  return words.slice(0, words.length - end).join(" ");
}

export interface RollRequest {
  kind: RollKind;
  label: string;
  /** For attacks/heals: the action rolled. */
  action?: SheetAction | undefined;
  /** For checks/saves/initiative: the modifier and its label. */
  modifier?: number | undefined;
  skill?: string | undefined;
  stat?: string | undefined;
  /** Net advantage chosen by the player (before options and Rushed Attacks). */
  advantage: number;
  /** Disadvantage from Rushed Attacks. */
  rushed: number;
  /** Toggle options switched on. */
  toggles: string[];
  options: OptionView[];
  /** Attacks: the value a switched-on set-the-Primary-Die ability changes it to (default: its max). */
  primaryValue?: number | undefined;
  /** Attacks: added to the Primary Die after rolling (Sunder Armor +2, a Futuresight Die…). */
  primaryAdjust?: number | undefined;
  /** Options paid for more than once (Zealot: mana), by option id. Default 1. */
  units?: Record<string, number> | undefined;
  /** "Spend any amount" (Lay on Hands): how much. */
  amount?: number | undefined;
  /** "Spend any dice" (That all you got?!): which set-aside dice, by position. */
  dicePicked?: number[] | undefined;
  /** Anything the sheet doesn't know about, typed by the player: an ally's +1d12, a +5. */
  extra?: DiceSpec | undefined;
  /** What was changed after the roll, in words, for the log. */
  changes?: string[] | undefined;
}

/** A roll's dice already on the table, when it's worked out again after a change: they keep their values. */
interface Table {
  /** The attack's, check's or healing's own dice (an attack's before any change to the Primary Die). */
  own: RolledDie[];
  /** Crit and bonus dice. */
  more: RolledDie[];
}

export type RollOutcome =
  | { kind: "attack"; input: AttackInput; rolled: RolledDie[]; result: AttackResult; appliedOptions: string[]; appliedIds: string[] }
  | { kind: "d20"; result: D20Result; appliedOptions: string[]; appliedIds: string[]; floorTo: number | undefined }
  | { kind: "plain"; dice: RolledDie[]; total: number; formula: string; flat: FlatPart[]; appliedOptions: string[]; appliedIds: string[]; pool?: PoolRoll };

/** Dice just rolled into a set-aside pool. */
export interface PoolRoll {
  resource: string;
  name: string;
  /** Every die in the pool afterwards. */
  faces: number[];
  /** Dice over the pool's max, left out (Burning Rage: 5 fire damage for each). */
  discarded: number;
}

/** A roll option's number: a variable, a number, or a formula like "2*INT" (dice-free). */
function flatValue(sheet: Sheet, value: string | undefined): number {
  if (!value) return 0;
  const direct = sheet.scope[value];
  if (direct !== undefined) return Number(direct);
  try {
    const spec = toDice(expandVars(value, sheet.vars), sheet.scope);
    return spec.groups.length ? 0 : spec.flat;
  } catch {
    return 0;
  }
}

function unitsOf(v: OptionView, req: Pick<RollRequest, "units">): number {
  return v.option.perUnit ? Math.max(1, Math.floor(req.units?.[v.option.perUnit.sameAs ?? v.option.id] ?? 1)) : 1;
}

/** Bonus dice for a check, a save or healing, keeping those already on the table. */
function throwBonus(bonus: BonusDice[], rng: Rng, again: Table | undefined): { dice: RolledDie[]; flat: FlatPart[] } {
  const table = [...(again?.more ?? [])];
  const dice = bonus.flatMap((b) =>
    rollBonus(b, (sides) => {
      const i = table.findIndex((d) => d.sides === sides && d.label === b.label);
      return i >= 0 ? (table.splice(i, 1)[0] as RolledDie).value : rng(sides);
    }),
  );
  return { dice, flat: bonus.filter((b) => b.spec.flat).map((b) => ({ label: b.label, value: b.spec.flat })) };
}

const sumKept = (dice: RolledDie[]) => dice.filter((d) => d.kept).reduce((s, d) => s + d.value, 0);

function applies(view: OptionView, toggles: string[]): boolean {
  if (view.how === "reminder") return false;
  if (view.option.withOptions?.some((id) => !toggles.includes(id))) return false;
  return view.how === "auto" || toggles.includes(view.option.id);
}

export function performRoll(sheet: Sheet, req: RollRequest, rng: Rng, again?: Table): RollOutcome {
  const active = req.options.filter((v) => applies(v, req.toggles));
  // Abilities used on the dice by hand (a reroll, Twist the Blade), ticked afterwards: only named and paid for.
  const byHand = req.options.filter((v) => v.how === "reminder" && req.toggles.includes(v.option.id));
  const named = [...active, ...byHand];
  const applied = named.map((v) => v.option.label);
  let adv = req.advantage - req.rushed;
  for (const v of active) if (v.option.change === "disadvantage") adv -= unitsOf(v, req);
  if (active.some((v) => v.option.ignoresDisadvantage)) adv = Math.max(0, adv);
  for (const v of active) if (v.option.change === "advantage") adv += unitsOf(v, req);
  const maxed = active.some((v) => v.option.change === "maximize");
  // Flat adds: always, or only on a crit (Cunning Strike; Hex's +LVL when not picked on a hit).
  const addOf = (v: OptionView) => ({ label: v.option.label, value: flatValue(sheet, v.option.value) * unitsOf(v, req) });
  const adds = req.options.filter((v) => v.option.change === "add" && v.option.value && v.how !== "reminder");
  const flat = adds.filter((v) => active.includes(v) && !v.onCrit).map(addOf);
  const critFlat = adds.filter((v) => (active.includes(v) && v.onCrit) || (v.critAuto && !active.includes(v))).map(addOf);
  const ids = (list: OptionView[]) => list.map((v) => v.option.id);
  // Dice added by name (Sneak Attack, a Combat Die), and whatever the player typed in.
  const bonus: BonusDice[] = active
    .filter((v) => v.option.change === "addDice" && v.option.value)
    .map((v) => {
      const spec = toDice(expandVars(v.option.value as string, sheet.vars), sheet.scope);
      const units = unitsOf(v, req);
      const extra = v.option.extraDice ? flatValue(sheet, v.option.extraDice) : 0;
      return { label: v.option.label, spec: units === 1 ? spec : { flat: spec.flat * units, groups: spec.groups.map((g) => ({ ...g, count: g.count * units })) }, onCrit: v.onCrit, ...(v.option.onlyWith ? { onlyIfSet: v.option.onlyWith } : {}), ...(extra ? { extra } : {}), ...(maxed ? { max: true } : {}) };
    });
  if (req.extra && (req.extra.groups.length || req.extra.flat)) bonus.push({ label: "Extra", spec: req.extra });

  if (req.action?.gainDice) return gainDiceRoll(sheet, req, req.action.gainDice, rng);
  if (req.action?.spendAny) {
    const { per, addFaces, resource } = req.action.spendAny;
    const pool = sheet.resources.find((r) => r.def.id === resource)?.pool;
    const faces = pool ? (req.dicePicked ?? []).map((i) => pool.faces[i] ?? 0) : [];
    const n = pool ? faces.length : Math.max(0, Math.floor(req.amount ?? 0));
    const parts: FlatPart[] = [{ label: `${n} spent × ${per}`, value: n * per }, ...(addFaces && faces.length ? [{ label: `Dice ${faces.join(" + ")}`, value: addFaces * faces.reduce((a, b) => a + b, 0) }] : [])];
    return { kind: "plain", dice: [], total: Math.max(0, parts.reduce((s, f) => s + f.value, 0)), formula: `${n} spent`, flat: parts, appliedOptions: applied, appliedIds: ids(named) };
  }

  if ((req.kind === "attack" || req.kind === "heal") && req.action?.roll) {
    const r = req.action.roll;
    if (req.kind === "heal" || r.kind === "heal" || (r.kind !== "damage" && r.kind !== "aoe")) {
      return plainRoll(r.dice, r.formula, flat);
    }
    // New dice (Versatile Bowmaster), then more of them (Pinning Shot: 3 times the dice).
    const setTo = active.find((v) => v.option.change === "setDice" && v.option.value)?.option.value;
    const given = setTo ? toDice(expandVars(setTo, sheet.vars), sheet.scope) : r.dice;
    // A spell with other dice (Embercaster) keeps what High Levels and upcasting add.
    const changed = setTo && req.action.kind === "spell" ? { ...given, flat: r.dice.flat } : given;
    const steps = active.filter((v) => v.option.change === "stepDie").reduce((n, v) => n + unitsOf(v, req), 0);
    const base = steps ? { ...changed, groups: changed.groups.map((g, i) => (i === 0 ? { ...g, sides: stepSides(g.sides, steps) } : g)) } : changed;
    const times = active.filter((v) => v.option.change === "multiplyDice").reduce((n, v) => n * flatValue(sheet, v.option.value), 1);
    const dice: DiceSpec = times === 1 ? base : { ...base, groups: base.groups.map((g) => ({ ...g, count: g.count * times })) };
    const area = active.some((v) => v.option.aoe);
    const adjust = (req.primaryAdjust ?? 0) + active.filter((v) => v.option.change === "adjustPrimary").reduce((n, v) => n + flatValue(sheet, v.option.value) * unitsOf(v, req), 0);
    const maxPrimary = dice.groups[0]?.sides ?? 1;
    const primarySet: PrimarySet[] = [
      ...active.filter((v) => v.option.change === "autoCrit").map((v): PrimarySet => ({ id: v.option.id, label: v.option.label, value: maxPrimary, on: v.option.primaryOn ?? "any" })),
      ...active
        .filter((v) => v.option.change === "setPrimary")
        .map((v): PrimarySet => ({ id: v.option.id, label: v.option.label, value: v.option.value ? flatValue(sheet, v.option.value) : (req.primaryValue ?? maxPrimary), on: v.option.primaryOn ?? "hit" })),
    ];
    const instead = active.find((v) => v.option.change === "critInstead");
    const critOnOne = active.some((v) => v.option.change === "critRange" && v.option.value === "1");
    const critEarlier = active.filter((v) => v.option.change === "critEarlier").reduce((n, v) => n + flatValue(sheet, v.option.value), 0);
    const dieOf = (change: "critDie" | "firstCritDie") => {
      const v = active.find((x) => x.option.change === change && x.option.value);
      return v ? toDice(v.option.value as string, sheet.scope).groups[0]?.sides : undefined;
    };
    const critDie = dieOf("critDie");
    const firstCritDie = dieOf("firstCritDie");
    const input: AttackInput = {
      dice,
      advantage: adv,
      canMiss: r.canMiss && !area && !active.some((v) => v.option.cantMiss),
      canCrit: r.canCrit && !area,
      vicious: r.vicious,
      bonus,
      flat,
      ...(critFlat.length ? { critFlat } : {}),
      ...(critOnOne ? { critOnOne } : {}),
      ...(critEarlier ? { critEarlier } : {}),
      ...(active.some((v) => v.option.change === "anyDieCrits") ? { anyDieCrits: true } : {}),
      ...(critDie ? { critDie } : {}),
      ...(firstCritDie ? { firstCritDie } : {}),
      ...(instead ? { critInstead: addOf(instead) } : {}),
      ...(adjust ? { primaryAdjust: adjust } : {}),
      primarySet,
    };
    const rolled = again ? again.own.map((d) => ({ ...d })) : rollAttackDice(input, rng);
    if (maxed) for (const d of rolled) d.value = d.sides;
    const result = resolveAttack(rolled, input, rng, undefined, again?.more);
    // "Attack them for double damage" (Sharpshooter): the whole total.
    for (const v of active.filter((x) => x.option.change === "multiplyDamage" && !result.miss)) {
      const more = result.total * (flatValue(sheet, v.option.value) - 1);
      result.flat.push({ label: v.option.label, value: more });
      result.total += more;
    }
    // Count only what actually applied: on-crit options on a crit, a set-the-Primary-Die ability
    // when it was used, options tied to it likewise, and crit-auto toggles on a crit.
    const used = req.options.filter((v) => {
      const picked = active.includes(v);
      const available = v.how !== "reminder";
      if (byHand.includes(v)) return true;
      if (!picked && !(v.critAuto && available)) return false;
      if (["critDie", "firstCritDie", "critInstead", "critEarlier", "anyDieCrits"].includes(v.option.change)) return result.crit;
      if (v.onCrit || (v.critAuto && !picked)) return result.crit;
      if (v.option.change === "setPrimary" || (v.option.change === "autoCrit" && v.option.primaryOn)) return result.primarySetBy?.id === v.option.id;
      if (v.option.onlyWith) return result.primarySetBy?.id === v.option.onlyWith;
      // Damage bonuses aren't used on a miss; advantage and the like are.
      if ((v.option.change === "add" || v.option.change === "addDice") && result.miss) return false;
      return true;
    });
    return { kind: "attack", input, rolled, result, appliedOptions: used.map((v) => v.option.label), appliedIds: ids(used) };
  }

  if (req.kind === "plain" && req.action?.roll) {
    return plainRoll(req.action.roll.dice, req.action.roll.formula, []);
  }

  const added = throwBonus(bonus, rng, again);
  const parts = [...flat, ...added.flat];
  const d20 = { modifier: req.modifier ?? 0, advantage: adv, parts: [{ label: req.label, value: req.modifier ?? 0 }, ...parts] };
  const result = again ? resolveD20(again.own.map((d) => ({ ...d })), d20) : rollD20(d20, rng);
  result.dice.push(...added.dice);
  result.total += parts.reduce((s, f) => s + f.value, 0) + sumKept(added.dice);
  // "A total of 1 or less … counts as a natural 20" (Bumblewise).
  const low = active.find((v) => v.option.change === "lowIsTwenty");
  if (low && result.total <= flatValue(sheet, low.option.value)) {
    result.autoSuccess = true;
    result.autoFail = false;
  }
  const floors = active.filter((v) => v.option.change === "floor" && v.option.value).map((v) => Number(sheet.scope[v.option.value as string] ?? NaN) || evalFloor(v.option.value as string, sheet));
  const floorTo = floors.length ? Math.max(...floors) : undefined;
  const raised = floorTo !== undefined && result.total < floorTo ? floorTo : undefined;
  // A floor only counts as used when it raised the total.
  const usedD20 = named.filter((v) => (v.option.change !== "floor" || raised !== undefined) && (v !== low || result.autoSuccess));
  return { kind: "d20", result, appliedOptions: usedD20.map((v) => v.option.label), appliedIds: ids(usedD20), floorTo: raised };

  /** Healing and other plain dice, with the bonuses. */
  function plainRoll(spec: DiceSpec, formula: string, plus: FlatPart[]): RollOutcome {
    const own = again ? again.own.map((d) => ({ ...d })) : rollPlain(spec, rng).dice;
    if (maxed) for (const d of own) d.value = d.sides;
    const more = throwBonus(bonus, rng, again);
    const extra = [...plus, ...more.flat];
    return { kind: "plain", dice: [...own, ...more.dice], total: plainTotal(spec, own) + sumKept(more.dice) + extra.reduce((s, f) => s + f.value, 0), formula, flat: [...(spec.flat ? [{ label: "Modifier", value: spec.flat }] : []), ...extra], appliedOptions: applied, appliedIds: ids(named) };
  }
}

/** The dice of a roll, as shown. */
export const diceOf = (out: RollOutcome): RolledDie[] => (out.kind === "plain" ? out.dice : out.result.dice);

/** Whether a roll can be changed once it's made: Initiative has already started the fight, and set-aside dice are changed in their pool. */
export const canChange = (req: RollRequest, out: RollOutcome): boolean => req.kind !== "initiative" && !req.action?.gainDice && diceOf(out).length > 0;

/** Options that only make sense before the dice are thrown: they change which dice are. */
const BEFORE_ONLY: RollOptionDefT["change"][] = ["advantage", "disadvantage", "setDice", "multiplyDice", "stepDie"];

/** What can still be used on a roll already made: "When you HIT…", "After you roll…", a reroll. */
export const laterOptions = (req: RollRequest): OptionView[] =>
  req.options.filter((v) => (v.how === "toggle" || v.how === "reminder") && !req.toggles.includes(v.option.id) && !BEFORE_ONLY.includes(v.option.change) && !v.option.aoe && !v.option.ignoresDisadvantage);

export interface RollChange {
  /** New values by the die's place in `diceOf`, or "reroll". */
  dice?: Record<number, number | "reroll"> | undefined;
  /** The options now on (those on before, and the new ones). */
  toggles?: string[] | undefined;
  units?: Record<string, number> | undefined;
  extra?: DiceSpec | undefined;
}

/**
 * Works a roll out again after a change: a die set or rerolled, or something used after seeing it. Dice already on the table
 * stay as they are; a miss turned into a hit, or a hit into a crit, rolls only the dice that adds. `sheet` is the sheet as it
 * was when the roll was made (its Judgment Dice are spent by now).
 */
export function changeRoll(sheet: Sheet, req: RollRequest, out: RollOutcome, change: RollChange, rng: Rng): { req: RollRequest; out: RollOutcome } {
  const shown = diceOf(out);
  const ownCount = out.kind === "attack" ? out.rolled.length : shown.filter((d) => d.role === "base" || d.role === "extra").length;
  const own = (out.kind === "attack" ? out.rolled : shown.slice(0, ownCount)).map((d) => ({ ...d }));
  const more = shown.slice(ownCount).map((d) => ({ ...d }));
  const next: RollRequest = { ...req, toggles: change.toggles ?? req.toggles, units: { ...req.units, ...change.units }, extra: change.extra ?? req.extra };
  const notes: string[] = [];
  for (const [key, to] of Object.entries(change.dice ?? {})) {
    const i = Number(key);
    const die = shown[i];
    if (!die) continue;
    const value = to === "reroll" ? rng(die.sides) : Math.min(die.sides, Math.max(1, Math.round(to)));
    const mine = own[i];
    if (mine && die.primary && out.kind === "attack" && to !== "reroll") {
      // The Primary Die keeps what was rolled; the change is a + or − on it, or another face for the ability that set it.
      if (out.result.primarySetBy) next.primaryValue = value;
      else next.primaryAdjust = value - mine.value - ((out.input.primaryAdjust ?? 0) - (req.primaryAdjust ?? 0));
    } else if (mine) {
      mine.value = value;
      // A + or − put on the die by an earlier change went with the face it had; one set before the roll still counts.
      if (die.primary && req.changes?.length) next.primaryAdjust = 0;
    } else {
      const extra = more[i - ownCount];
      if (extra) extra.value = value;
    }
    notes.push(`${die.label ? `${die.label} ` : ""}d${die.sides} ${die.value} → ${value}${to === "reroll" ? " (rerolled)" : ""}`);
  }
  if (notes.length) next.changes = [...(req.changes ?? []), ...notes];
  return { req: next, out: performRoll(sheet, next, rng, { own, more }) };
}

/** Rolls dice into a set-aside pool: drop the lowest of any extra ones, raise low rolls, then keep the highest up to the max. */
function gainDiceRoll(sheet: Sheet, req: RollRequest, gain: NonNullable<SheetAction["gainDice"]>, rng: Rng): RollOutcome {
  const res = sheet.resources.find((r) => r.def.id === gain.resource);
  const pool = res?.pool ?? { faces: [], sides: 6, min: 1, dropLowest: 0 };
  const { dice } = rollPlain({ groups: [{ count: gain.amount + pool.dropLowest, sides: pool.sides, tens: false }], flat: 0 }, rng);
  const left = [...dice].sort((a, b) => a.value - b.value).slice(0, pool.dropLowest);
  for (const d of dice) if (left.includes(d)) d.kept = false;
  const kept = dice.filter((d) => d.kept).map((d) => d.value);
  const fresh = kept.map((v) => Math.max(v, pool.min));
  const all = [...(gain.ifEmpty ? [] : pool.faces), ...fresh];
  const faces = keepHighest(all, res?.max ?? all.length);
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const raised = sum(fresh) - sum(kept);
  return {
    kind: "plain",
    dice,
    total: sum(fresh),
    formula: req.action?.roll?.formula ?? "",
    flat: raised ? [{ label: `Dice under ${pool.min} count as ${pool.min}`, value: raised }] : [],
    appliedOptions: [],
    appliedIds: [],
    pool: { resource: gain.resource, name: res?.def.name ?? gain.resource, faces, discarded: all.length - faces.length },
  };
}

export interface RollCosts {
  spend: { resource: string; amount: number | "all" }[];
  gain: { resource: string; amount: number }[];
  extraActions: number;
  wounds: number;
  damage: number;
  /** Uses to count, by `usesKey`. */
  uses: string[];
}

/** What the options on this roll cost and give, now that it's rolled (a missed attack still uses up Judgment Dice; Zealot's mana is only spent on a hit). */
export function rollCosts(sheet: Sheet, req: RollRequest, out: RollOutcome, group?: string, turns: { inCombat: boolean; offTurn: boolean } = { inCombat: true, offTurn: false }): RollCosts {
  const costs: RollCosts = { spend: [], gain: [], extraActions: 0, wounds: 0, damage: 0, uses: [] };
  const miss = out.kind === "attack" && out.result.miss;
  const has = (id: string) => id === HIT_DICE || sheet.resources.some((r) => r.def.id === id);
  const active = req.options.filter((v) => applies(v, req.toggles) || (v.how === "reminder" && req.toggles.includes(v.option.id)));
  for (const v of req.options) {
    const per = v.option.limit?.per;
    // Only what actually applied is used up (a crit for Sneak Attack, a hit for Vicious Opportunist…). 1/turn is fresh on
    // another creature's turn, and out of combat there are no turns.
    if (v.max !== null && out.appliedIds.includes(v.option.id) && !(turns.offTurn && per === "turn") && (turns.inCombat || (per !== "turn" && per !== "round"))) costs.uses.push(usesKey(v.option));
  }
  for (const v of active) {
    // An ability that changes the Primary Die costs nothing when there was nothing to change (Inerrant Strike on a hit).
    if ((v.option.change === "setPrimary" || v.option.primaryOn || v.option.onlyWith) && !out.appliedIds.includes(v.option.id)) continue;
    costs.extraActions += v.option.extraActions ?? 0;
    const units = unitsOf(v, req);
    costs.wounds += (v.option.hurts?.wounds ?? 0) * units;
    costs.damage += (v.option.hurts?.damage ?? 0) * units;
    const s = v.option.spend;
    if (!s || !has(s.resource) || (s.on === "hit" && miss)) continue;
    costs.spend.push({ resource: s.resource, amount: s.amount === "all" ? "all" : flatValue(sheet, s.amount) * units });
  }
  if (out.kind !== "attack") return costs;
  for (const g of active.flatMap((v) => v.option.gain ?? [])) {
    const happened = !out.result.miss && (g.on === "hit" || out.result.crit);
    // "Abilities that spend charges cannot generate new ones" (Hunter 3.0 PDF 4); two options about one Quarry give one charge.
    if (!happened || g.scope !== group || !has(g.resource) || costs.spend.some((s) => s.resource === g.resource) || costs.gain.some((x) => x.resource === g.resource)) continue;
    costs.gain.push({ resource: g.resource, amount: flatValue(sheet, g.amount) });
  }
  return costs;
}

/** What a changed roll costs on top of what was already paid; below 0 comes back (a crit turned into a hit keeps its Sneak Attack). */
export function costDifference(before: RollCosts, after: RollCosts): { spend: { resource: string; amount: number | "all" }[]; extraActions: number; wounds: number; damage: number; uses: { key: string; by: number }[] } {
  const total = (c: RollCosts, id: string) => c.spend.filter((s) => s.resource === id && s.amount !== "all").reduce((n, s) => n + Number(s.amount), 0) - c.gain.filter((g) => g.resource === id).reduce((n, g) => n + g.amount, 0);
  const all = (c: RollCosts, id: string) => c.spend.some((s) => s.resource === id && s.amount === "all");
  const list = [...new Set([...before.spend, ...before.gain, ...after.spend, ...after.gain].map((s) => s.resource))];
  const times = (c: RollCosts, key: string) => c.uses.filter((k) => k === key).length;
  return {
    spend: list.flatMap((resource): { resource: string; amount: number | "all" }[] => (all(after, resource) ? (all(before, resource) ? [] : [{ resource, amount: "all" }]) : [{ resource, amount: total(after, resource) - total(before, resource) }])).filter((s) => s.amount !== 0),
    extraActions: Math.max(0, after.extraActions - before.extraActions),
    wounds: Math.max(0, after.wounds - before.wounds),
    damage: Math.max(0, after.damage - before.damage),
    uses: [...new Set([...before.uses, ...after.uses])].map((key) => ({ key, by: times(after, key) - times(before, key) })).filter((u) => u.by !== 0),
  };
}

function evalFloor(formula: string, sheet: Sheet): number {
  try {
    const spec = toDice(formula, sheet.scope);
    return spec.groups.length ? NaN : spec.flat;
  } catch {
    return NaN;
  }
}

const dieText = (d: RolledDie) => `${d.value}${d.kept ? "" : "✗"}${d.primary ? "★" : ""}`;

/** Plain-language breakdown lines for the log and broadcast. Each bonus is named once (user request 2026-12-16): beside what it
 *  added, or under Applied when it has no line of its own (advantage, other dice). */
export function describe(outcome: RollOutcome, req: RollRequest): { summary: string; detail: string[]; total: number; crit: boolean; miss: boolean } {
  const detail: string[] = [];
  if (req.advantage || req.rushed) detail.push(`Advantage ${req.advantage >= 0 ? "+" : ""}${req.advantage}${req.rushed ? `, Rushed −${req.rushed}` : ""}`);
  const applied = (own: string[]) => {
    const rest = outcome.appliedOptions.filter((l) => !own.includes(l));
    if (rest.length) detail.push(`Applied: ${rest.join(", ")}`);
    if (req.changes?.length) detail.push(`Changed after the roll: ${req.changes.join(", ")}`);
  };
  /** One line for each bonus's dice on a check or healing. */
  const bonusLines = (dice: RolledDie[]) => {
    for (const label of new Set(dice.filter((d) => d.role === "bonus").map((d) => d.label ?? "Bonus"))) detail.push(`${label}: ${dice.filter((d) => d.role === "bonus" && (d.label ?? "Bonus") === label).map((d) => `+${dieText(d)}`).join(" ")}`);
  };
  const bonusNames = (dice: RolledDie[]) => dice.filter((d) => d.role === "bonus").map((d) => d.label ?? "Bonus");
  const own = (dice: RolledDie[]) => dice.filter((d) => d.role !== "bonus");
  /** A bonus of dice and a number ("2d8+15") is one line. */
  const flatLines = (parts: FlatPart[], dice: RolledDie[]) => {
    const names = bonusNames(dice);
    for (const f of parts) {
      const value = `${f.value >= 0 ? "+" : ""}${f.value}`;
      const i = names.includes(f.label) ? detail.findIndex((l) => l.startsWith(`${f.label}: `)) : -1;
      if (i >= 0) detail[i] += ` ${value}`;
      else detail.push(`${f.label}: ${value}`);
    }
  };
  if (outcome.kind === "attack") {
    const r = outcome.result;
    const changed = r.primaryRolled !== undefined && r.primary !== r.primaryRolled;
    const bonuses = new Set(r.dice.filter((d) => d.role === "bonus").map((d) => d.label ?? "Bonus"));
    applied([...bonuses, ...r.flat.map((f) => f.label), ...(changed && r.primarySetBy ? [r.primarySetBy.label] : [])]);
    const groups = new Map<string, RolledDie[]>();
    for (const d of r.dice) {
      const key = d.role === "bonus" ? (d.label ?? "Bonus") : d.role === "explosion" ? "Crit" : d.role === "vicious" ? "Vicious" : `d${d.sides}`;
      groups.set(key, [...(groups.get(key) ?? []), d]);
    }
    if (changed) {
      const adj = outcome.input.primaryAdjust ? `${outcome.input.primaryAdjust > 0 ? "+" : "−"}${Math.abs(outcome.input.primaryAdjust)}` : "";
      const why = [adj, r.primarySetBy ? `${r.primarySetBy.label} set it to ${r.primarySetBy.value}` : ""].filter(Boolean).join(", ");
      detail.push(`Primary Die: rolled ${r.primaryRolled}, changed to ${r.primary}${why ? ` (${why})` : ""}`);
    }
    for (const [k, ds] of groups) detail.push(`${k}: ${ds.map((d) => (bonuses.has(k) ? "+" : "") + dieText(d)).join(" ")}`);
    flatLines(r.flat, r.dice);
    const spec: DiceSpec = outcome.input.dice;
    const note = r.miss ? " (miss)" : r.crit ? ` (crit${r.explosions > 1 ? ` ×${r.explosions}` : ""})` : "";
    return { summary: `${diceText(spec)} → ${r.total}${note}`, detail, total: r.total, crit: r.crit, miss: r.miss };
  }
  if (outcome.kind === "d20") {
    const r = outcome.result;
    applied([...r.parts.map((p) => p.label), ...bonusNames(r.dice)]);
    detail.push(`d20: ${own(r.dice).map(dieText).join(" ")}`);
    bonusLines(r.dice);
    flatLines(r.parts, r.dice);
    const total = outcome.floorTo ?? r.total;
    if (outcome.floorTo !== undefined) detail.push(`Raised to ${outcome.floorTo}`);
    const note = r.autoSuccess ? " (natural 20)" : r.autoFail ? " (natural 1)" : "";
    return { summary: `d20${(req.modifier ?? 0) >= 0 ? "+" : ""}${req.modifier ?? 0} → ${total}${note}`, detail, total, crit: r.autoSuccess, miss: r.autoFail };
  }
  applied([...outcome.flat.map((f) => f.label), ...bonusNames(outcome.dice)]);
  if (own(outcome.dice).length) detail.push(`Dice: ${own(outcome.dice).map(dieText).join(" ")}`);
  bonusLines(outcome.dice);
  flatLines(outcome.flat, outcome.dice);
  if (outcome.pool) {
    const { name, faces, discarded } = outcome.pool;
    if (discarded) detail.push(`Over your max: the highest are kept, ${discarded} discarded`);
    detail.push(`${name} now: ${faces.join(" ")} (total ${faces.reduce((a, b) => a + b, 0)})`);
  }
  return { summary: `${outcome.formula} → ${outcome.total}`, detail, total: outcome.total, crit: false, miss: false };
}

export function toMessage(
  id: string,
  character: string,
  player: string,
  req: RollRequest,
  outcome: RollOutcome,
  privacy: RollMessage["privacy"],
  at: string,
): RollMessage {
  const d = describe(outcome, req);
  return { v: 1, id, character, player, label: req.label, summary: d.summary, total: d.total, detail: d.detail, crit: d.crit, miss: d.miss, privacy, at };
}

/** "1d12", "+5", "2d6+3": dice or a number the player types for a bonus the sheet doesn't know. Null when it isn't one. */
export function readExtra(text: string): DiceSpec | null {
  const t = text.replace(/\s+/g, "").toLowerCase().replace(/^\+/, "");
  if (!t) return { groups: [], flat: 0 };
  try {
    const spec = toDice(t, {});
    const count = spec.groups.reduce((s, g) => s + g.count, 0);
    return count > 50 || spec.groups.some((g) => g.sides < 2 || g.sides > 100) ? null : spec;
  } catch {
    return null;
  }
}

/** A small in-memory roll log with subscribers (newest first). */
export class RollLog {
  private entries: RollMessage[] = [];
  private readonly listeners = new Set<() => void>();
  private version = 0;
  /** `initial`: rolls kept from earlier in the session (newest first). */
  constructor(
    private readonly max = 100,
    initial: RollMessage[] = [],
  ) {
    this.entries = initial.slice(0, max);
  }
  add(m: RollMessage) {
    if (this.entries.some((e) => e.id === m.id)) return;
    this.entries = [m, ...this.entries].slice(0, this.max);
    this.version++;
    for (const l of this.listeners) l();
  }
  list(): RollMessage[] {
    return this.entries;
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;
}
