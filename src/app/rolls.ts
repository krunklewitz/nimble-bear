// Turns a sheet + a chosen action/check into a roll, and a roll into a shareable message.
// No React. Uses the dice engine (rules/dice.ts) and the character's roll options.
import type { RollOptionDefT } from "../data/schema";
import { resolveAttack, rollAttackDice, rollD20, rollPlain, type AttackInput, type AttackResult, type D20Result, type FlatPart, type PrimarySet, type RolledDie, type Rng } from "../rules/dice";
import type { Sheet, SheetAction } from "../rules/derive";
import { expandVars } from "../rules/derive";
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
}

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
  return { used: offTurn && o.limit.per === "turn" ? 0 : (uses[o.id] ?? 0), max };
}

export function optionsFor(
  sheet: Sheet,
  kind: RollKind,
  scope: { skill?: string | undefined; stat?: string | undefined; group?: string | undefined; action?: string | undefined },
  uses: Record<string, number>,
  offTurn = false,
): OptionView[] {
  const on = kind === "attack" ? ["attack", "damage", "any"] : kind === "heal" ? ["heal", "any"] : kind === "plain" ? ["any"] : [kind, "any"];
  return sheet.rollOptions
    .filter((o) => on.includes(o.on))
    .filter((o) => !o.scope || o.scope === scope.skill || o.scope === scope.stat || o.scope === scope.group)
    .filter((o) => !o.action || (scope.action !== undefined && [o.action].flat().includes(scope.action)))
    // A condition the sheet thinks is false (not at full HP, not Dying) doesn't hide the bonus: the
    // tracker can be wrong, so it's offered unticked and the player can tick it.
    .map((o) => {
      const onCrit = (o.change === "addDice" || o.change === "add") && typeof o.when === "object" && CRIT_SITUATION.test(o.when.situation);
      const automatic = ["advantage", "disadvantage", "addDice", "add", "floor", "setPrimary", "critRange"].includes(o.change);
      const fixed = conditionHolds(sheet, o.when) === true;
      const lim = optionUses(sheet, o, uses, offTurn);
      const max = lim ? lim.max : null;
      const used = lim ? lim.used : 0;
      // Used up: never blocked (the tracker can be wrong), but no longer applied by itself; the player ticks it.
      const spent = max !== null && used >= max;
      const autoHow: OptionView["how"] = !automatic ? "reminder" : o.mode === "auto" && (!o.when || onCrit || fixed) ? "auto" : "toggle";
      const how: OptionView["how"] = spent && autoHow === "auto" ? "toggle" : autoHow;
      return { option: o, how, onCrit, critAuto: o.autoOnCrit === true && !spent, used, max };
    });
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
}

export type RollOutcome =
  | { kind: "attack"; input: AttackInput; rolled: RolledDie[]; result: AttackResult; appliedOptions: string[]; appliedIds: string[] }
  | { kind: "d20"; result: D20Result; appliedOptions: string[]; appliedIds: string[]; floorTo: number | undefined }
  | { kind: "plain"; dice: RolledDie[]; total: number; formula: string; flat: FlatPart[]; appliedOptions: string[]; appliedIds: string[] };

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

function applies(view: OptionView, toggles: string[]): boolean {
  if (view.how === "reminder") return false;
  return view.how === "auto" || toggles.includes(view.option.id);
}

export function performRoll(sheet: Sheet, req: RollRequest, rng: Rng): RollOutcome {
  const active = req.options.filter((v) => applies(v, req.toggles));
  const applied = active.map((v) => v.option.label);
  let adv = req.advantage - req.rushed;
  for (const v of active) {
    if (v.option.change === "advantage") adv += 1;
    if (v.option.change === "disadvantage") adv -= 1;
  }
  // Flat adds: always, or only on a crit (Cunning Strike; Hex's +LVL when not picked on a hit).
  const addOf = (v: OptionView) => ({ label: v.option.label, value: flatValue(sheet, v.option.value) });
  const adds = req.options.filter((v) => v.option.change === "add" && v.option.value && v.how !== "reminder");
  const flat = adds.filter((v) => active.includes(v) && !v.onCrit).map(addOf);
  const critFlat = adds.filter((v) => (active.includes(v) && v.onCrit) || (v.critAuto && !active.includes(v))).map(addOf);
  const ids = (list: OptionView[]) => list.map((v) => v.option.id);

  if ((req.kind === "attack" || req.kind === "heal") && req.action?.roll) {
    const r = req.action.roll;
    if (req.kind === "heal" || r.kind === "heal" || (r.kind !== "damage" && r.kind !== "aoe")) {
      const { dice, total } = rollPlain(r.dice, rng);
      return { kind: "plain", dice, total: total + flat.reduce((s, f) => s + f.value, 0), formula: r.formula, flat: [...(r.dice.flat ? [{ label: "Modifier", value: r.dice.flat }] : []), ...flat], appliedOptions: applied, appliedIds: ids(active) };
    }
    const bonus = active
      .filter((v) => v.option.change === "addDice" && v.option.value)
      .map((v) => ({ label: v.option.label, spec: toDice(expandVars(v.option.value as string, sheet.vars), sheet.scope), onCrit: v.onCrit, ...(v.option.onlyWith ? { onlyIfSet: v.option.onlyWith } : {}) }));
    const maxPrimary = r.dice.groups[0]?.sides ?? 1;
    const primarySet: PrimarySet[] = active
      .filter((v) => v.option.change === "setPrimary")
      .map((v) => ({ id: v.option.id, label: v.option.label, value: req.primaryValue ?? maxPrimary, on: v.option.primaryOn ?? "hit" }));
    const critOnOne = active.some((v) => v.option.change === "critRange" && v.option.value === "1");
    const input: AttackInput = {
      dice: r.dice,
      advantage: adv,
      canMiss: r.canMiss,
      canCrit: r.canCrit,
      vicious: r.vicious,
      bonus,
      flat,
      ...(critFlat.length ? { critFlat } : {}),
      ...(critOnOne ? { critOnOne } : {}),
      ...(req.primaryAdjust ? { primaryAdjust: req.primaryAdjust } : {}),
      primarySet,
    };
    const rolled = rollAttackDice(input, rng);
    const result = resolveAttack(rolled, input, rng);
    // Count only what actually applied: on-crit options on a crit, a set-the-Primary-Die ability
    // when it was used, options tied to it likewise, and crit-auto toggles on a crit.
    const used = req.options.filter((v) => {
      const picked = active.includes(v);
      const available = v.how !== "reminder";
      if (!picked && !(v.critAuto && available)) return false;
      if (v.onCrit || (v.critAuto && !picked)) return result.crit;
      if (v.option.change === "setPrimary") return result.primarySetBy?.id === v.option.id;
      if (v.option.onlyWith) return result.primarySetBy?.id === v.option.onlyWith;
      // Damage bonuses aren't used on a miss; advantage and the like are.
      if ((v.option.change === "add" || v.option.change === "addDice") && result.miss) return false;
      return true;
    });
    return { kind: "attack", input, rolled, result, appliedOptions: used.map((v) => v.option.label), appliedIds: ids(used) };
  }

  if (req.kind === "plain" && req.action?.roll) {
    const { dice, total } = rollPlain(req.action.roll.dice, rng);
    return { kind: "plain", dice, total, formula: req.action.roll.formula, flat: req.action.roll.dice.flat ? [{ label: "Modifier", value: req.action.roll.dice.flat }] : [], appliedOptions: applied, appliedIds: ids(active) };
  }

  const result = rollD20({ modifier: req.modifier ?? 0, advantage: adv, parts: [{ label: req.label, value: req.modifier ?? 0 }, ...flat] }, rng);
  result.total += flat.reduce((s, f) => s + f.value, 0);
  const floors = active.filter((v) => v.option.change === "floor" && v.option.value).map((v) => Number(sheet.scope[v.option.value as string] ?? NaN) || evalFloor(v.option.value as string, sheet));
  const floorTo = floors.length ? Math.max(...floors) : undefined;
  const raised = floorTo !== undefined && result.total < floorTo ? floorTo : undefined;
  // A floor only counts as used when it raised the total.
  const usedD20 = active.filter((v) => v.option.change !== "floor" || raised !== undefined);
  return { kind: "d20", result, appliedOptions: usedD20.map((v) => v.option.label), appliedIds: ids(usedD20), floorTo: raised };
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

/** Plain-language breakdown lines for the log and broadcast. */
export function describe(outcome: RollOutcome, req: RollRequest): { summary: string; detail: string[]; total: number; crit: boolean; miss: boolean } {
  const detail: string[] = [];
  if (req.advantage || req.rushed) detail.push(`Advantage ${req.advantage >= 0 ? "+" : ""}${req.advantage}${req.rushed ? `, Rushed −${req.rushed}` : ""}`);
  if (outcome.appliedOptions.length) detail.push(`Applied: ${outcome.appliedOptions.join(", ")}`);
  if (outcome.kind === "attack") {
    const r = outcome.result;
    const groups = new Map<string, RolledDie[]>();
    for (const d of r.dice) {
      const key = d.role === "bonus" ? (d.label ?? "Bonus") : d.role === "explosion" ? "Crit" : d.role === "vicious" ? "Vicious" : `d${d.sides}`;
      groups.set(key, [...(groups.get(key) ?? []), d]);
    }
    if (r.primaryRolled !== undefined && r.primary !== r.primaryRolled) {
      const adj = outcome.input.primaryAdjust ? `${outcome.input.primaryAdjust > 0 ? "+" : "−"}${Math.abs(outcome.input.primaryAdjust)}` : "";
      const why = [adj, r.primarySetBy ? `${r.primarySetBy.label} set it to ${r.primarySetBy.value}` : ""].filter(Boolean).join(", ");
      detail.push(`Primary Die: rolled ${r.primaryRolled}, changed to ${r.primary}${why ? ` (${why})` : ""}`);
    }
    for (const [k, ds] of groups) detail.push(`${k}: ${ds.map(dieText).join(" ")}`);
    for (const f of r.flat) detail.push(`${f.label}: ${f.value >= 0 ? "+" : ""}${f.value}`);
    const spec: DiceSpec = outcome.input.dice;
    const note = r.miss ? " (miss)" : r.crit ? ` (crit${r.explosions > 1 ? ` ×${r.explosions}` : ""})` : "";
    return { summary: `${diceText(spec)} → ${r.total}${note}`, detail, total: r.total, crit: r.crit, miss: r.miss };
  }
  if (outcome.kind === "d20") {
    const r = outcome.result;
    detail.push(`d20: ${r.dice.map(dieText).join(" ")}`);
    for (const p of r.parts) detail.push(`${p.label}: ${p.value >= 0 ? "+" : ""}${p.value}`);
    const total = outcome.floorTo ?? r.total;
    if (outcome.floorTo !== undefined) detail.push(`Raised to ${outcome.floorTo}`);
    const note = r.autoSuccess ? " (natural 20)" : r.autoFail ? " (natural 1)" : "";
    return { summary: `d20${(req.modifier ?? 0) >= 0 ? "+" : ""}${req.modifier ?? 0} → ${total}${note}`, detail, total, crit: r.autoSuccess, miss: r.autoFail };
  }
  detail.push(`Dice: ${outcome.dice.map(dieText).join(" ")}`);
  for (const f of outcome.flat) detail.push(`${f.label}: ${f.value >= 0 ? "+" : ""}${f.value}`);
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
