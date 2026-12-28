// Derives the full sheet from content + a character's choices and play state.
// Pure: no React, storage or SDK. Rules sources (Core Rules 3.2):
// stats/skills p.6–7, saves & save DC p.8, HP/Wounds/Hit Dice p.9, character sheet defaults p.20,
// leveling p.21, starting skill points p.56 (Glossary), armor & Defense p.32–33, weapons p.34–35,
// magic p.44–45. Class and ancestry rules come from their own data (with source notes).
import type { Content } from "../data/content";
import type {
  ActionDefT,
  AncestryDefT,
  BackgroundDefT,
  ChoiceDefT,
  ClassDefT,
  Effect,
  FeatureDefT,
  ResourceDefT,
  RollOptionDefT,
  SpellDefT,
  StatId,
  SubclassDefT,
} from "../data/schema";
import { STAT_IDS } from "../data/schema";
import { evalNumber, parseFormula, toDice, type DiceSpec, type Scope } from "./formula";
import type { Character } from "./persistence/character";

export type FeatureSource = "class" | "subclass" | "ancestry" | "background" | "option" | "boon";
type Predicate = NonNullable<Extract<Effect, { type: "modifier" }>["when"]>;

export interface ActiveFeature {
  def: FeatureDefT;
  source: FeatureSource;
  /** Level gained (class/subclass features). */
  level?: number;
  /** Removed by another feature (e.g. Honorseeker). Its setVar effects still apply. */
  replacedBy?: string;
  /** The option pool it came from (chosen or granted options, e.g. "hexbinder.afflictions"). */
  pool?: string;
  /** The feature whose pick (or grant) gave this option. */
  from?: string;
}

export interface PendingChoice {
  choice: ChoiceDefT;
  featureId: string;
  /** Where the selection is stored: "ancestry", "background", or a level number. */
  where: "ancestry" | "background" | number;
  selected: string[];
  /** Valid options right now (ids). Empty for free text. */
  options: { id: string; label: string; detail?: string | undefined }[];
}

export interface SheetAction {
  id: string;
  name: string;
  kind: ActionDefT["kind"] | "weapon";
  actions: number | undefined;
  /** Rollable dice, if any. */
  roll?: { kind: string; dice: DiceSpec; formula: string; damageType?: string | undefined; ignoresArmor?: boolean | undefined; canCrit: boolean; canMiss: boolean; vicious: boolean } | undefined;
  manaCost?: number | undefined;
  resourceCost?: { id: string; amount: number } | undefined;
  limit?: { max: number; per: string; used: number } | undefined;
  reach?: string | undefined;
  range?: string | undefined;
  /** Pressing it opens another roll with these options ticked (ActionDef.opens). */
  opens?: { action?: string | undefined; group?: string | undefined; options?: string[] | undefined; skill?: string | undefined; label?: string | undefined; damagePlus?: string | undefined } | undefined;
  /** Using it uses up one of this item (potions). */
  consumes?: string | undefined;
  /** Your own Hit Dice it spends (Life Bloom). */
  hitDiceCost?: number | undefined;
  /** Its uses are counted with this action's (a free Rage is that turn's Rage). */
  countsAs?: string | undefined;
  /** Rolls dice into a set-aside pool (Rage, Radiant Judgment). */
  gainDice?: { resource: string; amount: number; ifEmpty: boolean } | undefined;
  /** Needs this much of a resource, without spending it. */
  needs?: { resource: string; amount: number } | undefined;
  /** Spend any amount (or any dice) of a resource; see ActionDef.spendAny. */
  spendAny?: { resource: string; per: number; addFaces: number } | undefined;
  /** What using it gives, and the Wounds it costs. */
  gives?: { resource: string; amount: number } | undefined;
  wounds?: number | undefined;
  /** Verbatim; rules/currentText fills in the numbers your features changed (`now`). */
  text: string;
  now?: ActionDefT["now"];
  sourceId: string;
  /** Who makes it, for Rushed Attacks (default: the hero). */
  creature?: "hero" | "companion" | undefined;
}

export interface SheetSpell {
  def: SpellDefT;
  cost: number;
  castable: boolean;
  /** Known (from a pick) but above the highest tier this hero can cast yet. */
  aboveTier?: boolean;
}

export interface SheetResource {
  def: ResourceDefT;
  max: number;
  current: number;
  /** Dice rolled when gained and set aside (Fury Dice, Judgment Dice): their values, and how new ones are rolled. */
  pool?: { faces: number[]; sides: number; min: number; dropLowest: number };
}

export interface SheetToggle {
  id: string;
  label: string;
  on: boolean;
  /** What switching it on changes. */
  describes: string;
}

export interface Sheet {
  level: number;
  cls: ClassDefT | undefined;
  subclass: SubclassDefT | undefined;
  ancestry: AncestryDefT | undefined;
  background: BackgroundDefT | undefined;
  stats: Record<StatId, number>;
  key: number;
  saveDc: number;
  saves: Record<StatId, { mod: number; advantage: number }>;
  skills: { id: string; name: string; stat: StatId; total: number; points: number }[];
  hp: { current: number; max: number; temp: number };
  wounds: { current: number; max: number };
  dying: boolean;
  /** Actions each turn (3, more with e.g. Windborne) and the most while Dying (1, +1 with Windborne). */
  actionsPerTurn: number;
  actionsWhileDying: number;
  dead: boolean;
  bloodied: boolean;
  hitDice: { die: string; max: number; remaining: number };
  defense: { value: number; parts: { label: string; value: number }[]; armorProficient: boolean; shield: number };
  initiative: { mod: number; advantage: number };
  speed: number;
  size: string;
  inventorySlots: { max: number; used: number };
  languages: string[];
  extraLanguageSlots: number;
  mana: SheetResource | undefined;
  resources: SheetResource[];
  features: ActiveFeature[];
  actions: SheetAction[];
  spells: { schools: string[]; maxTier: number; known: SheetSpell[] };
  rollOptions: (RollOptionDefT & { sourceId: string })[];
  toggles: SheetToggle[];
  hooks: { on: string; text: string; sourceId: string; handler?: string | undefined; resetUse?: string | undefined; oncePerEncounter?: boolean | undefined }[];
  choices: PendingChoice[];
  vars: Record<string, string>;
  scope: Scope;
  warnings: string[];
  overridden: string[];
}

/**
 * How many picks a choice still needs. A pick limited to schools you know can run out of options (an Invoker of Flame
 * knows only fire after level 3, so Elemental Mastery 2/3 give nothing: GM ruling 2026-12-11, RQ-055).
 */
export function picksNeeded(pc: Pick<PendingChoice, "choice" | "options">): number {
  return pc.choice.knownSchoolsOnly ? Math.min(pc.choice.count, pc.options.length) : pc.choice.count;
}

/** A spell choice's tier ("cantrip" is tier 0 in the spell data). `orLower`: tier N or lower (incl. cantrips). */
export function spellHasTier(s: { tier: number | "utility" }, tier: number | "utility" | "cantrip", orLower = false): boolean {
  if (orLower && typeof tier === "number") return typeof s.tier === "number" && s.tier <= tier;
  return s.tier === (tier === "cantrip" ? 0 : tier);
}

/** The `n` highest of these set-aside dice, in the order they were rolled ("decide which ones to keep", Berserker 3.0 PDF 3). */
export function keepHighest(faces: number[], n: number): number[] {
  const keep = new Set(faces.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v || a.i - b.i).slice(0, Math.max(0, n)).map((x) => x.i));
  return faces.filter((_, i) => keep.has(i));
}

const stepDie = (die: string, steps: number, ladder: string[]): string => {
  const i = ladder.indexOf(die);
  if (i < 0) return die;
  return ladder[Math.min(ladder.length - 1, Math.max(0, i + steps))] ?? die;
};

/** A die some sizes larger: d4 » d6 » d8 » d10 » d12 » d20 (Core 3.2 PDF 29, printed 56, "Increment"). */
export function stepSides(sides: number, steps: number): number {
  return Number(stepDie(`d${sides}`, steps, ["d4", "d6", "d8", "d10", "d12", "d20"]).slice(1));
}

/** Replaces var.<name> with its (possibly dice) formula in parentheses. */
export function expandVars(formula: string, vars: Record<string, string>): string {
  let out = formula;
  // A variable may be written in terms of another one (Burning Rage's dice per Rage), so repeat a few times.
  for (let i = 0; i < 5 && out.includes("var."); i++)
    out = out.replace(/var\.([a-zA-Z]+)/g, (_, name: string) => {
      const v = vars[name];
      if (v === undefined) throw new Error(`Unknown variable var.${name}`);
      return `(${v})`;
    });
  return out;
}

/** A class variable's value on this sheet (0 when the class has none by that name). */
export function varNumber(sheet: Pick<Sheet, "vars" | "scope">, name: string): number {
  return sheet.vars[name] === undefined ? 0 : evalNumber(expandVars(`var.${name}`, sheet.vars), sheet.scope);
}

function nestedEffects(effects: Effect[], selections: (choiceId: string) => string[]): Effect[] {
  const out: Effect[] = [];
  for (const e of effects) {
    out.push(e);
    if (e.type === "choice" && e.choice.from.kind === "options") {
      const picked = new Set(selections(e.choice.id));
      for (const opt of e.choice.from.options) if (picked.has(opt.id)) out.push(...nestedEffects(opt.effects ?? [], selections));
    }
  }
  return out;
}

/** Which classes/levels this character has (all levels are one class: no multiclassing). */
export function classOf(content: Content, c: Character): ClassDefT | undefined {
  const id = c.build.levels[0]?.classId;
  return id ? content.classes.get(id) : undefined;
}

export function derive(content: Content, c: Character): Sheet {
  const warnings: string[] = [];
  const level = Math.max(1, c.build.levels.length);
  const cls = classOf(content, c);
  const ancestry = c.build.ancestry ? content.ancestries.get(c.build.ancestry.id) : undefined;
  const background = c.build.background ? content.backgrounds.get(c.build.background.id) : undefined;
  if (c.build.ancestry && !ancestry) warnings.push(`Unknown ancestry ${c.build.ancestry.id}.`);
  if (c.build.background && !background) warnings.push(`Unknown background ${c.build.background.id}.`);

  // ---- selections (choice id → picked ids) ----
  const selectionMap = new Map<string, string[]>();
  for (const [k, v] of Object.entries(c.build.ancestry?.choices ?? {})) selectionMap.set(k, v);
  for (const [k, v] of Object.entries(c.build.background?.choices ?? {})) selectionMap.set(k, v);
  for (const rec of c.build.levels) for (const [k, v] of Object.entries(rec.choices)) selectionMap.set(k, v);
  const selections = (id: string) => selectionMap.get(id) ?? [];

  const subclassId = cls ? selections(`choice.${cls.id.replace(/^class\./, "")}.subclass`)[0] : undefined;
  const subclass = subclassId ? content.subclasses.get(subclassId) : undefined;

  // ---- active features ----
  const features: ActiveFeature[] = [];
  const featureLevel = new Map<string, number | "ancestry" | "background">();
  if (cls) {
    const byId = new Map(cls.features.map((f) => [f.id, f]));
    for (let l = 1; l <= level; l++) {
      for (const id of cls.levels[String(l)] ?? []) {
        const def = byId.get(id);
        if (def) {
          features.push({ def, source: "class", level: l });
          featureLevel.set(def.id, l);
        } else warnings.push(`Missing class feature ${id}.`);
      }
    }
  }
  if (subclass) {
    const byId = new Map(subclass.features.map((f) => [f.id, f]));
    for (let l = 1; l <= level; l++) {
      for (const id of subclass.levels[String(l)] ?? []) {
        const def = byId.get(id);
        if (def) {
          features.push({ def, source: "subclass", level: l });
          featureLevel.set(def.id, l);
        }
      }
    }
  }
  for (const def of ancestry?.features ?? []) {
    features.push({ def, source: "ancestry" });
    featureLevel.set(def.id, "ancestry");
  }
  for (const def of background?.features ?? []) {
    features.push({ def, source: "background" });
    featureLevel.set(def.id, "background");
  }

  // ---- option pools (Underhanded Abilities, Sacred Graces, Epic Boons…) ----
  // Pool swaps from active features: choices from `from` offer `to` instead (Honorseeker).
  const poolSwaps: { from: string; to: string; except: Set<string> }[] = [];
  for (const f of features) for (const e of f.def.effects) if (e.type === "replacePool") poolSwaps.push({ from: e.from, to: e.to, except: new Set(e.except ?? []) });
  const resolvePool = (pool: string, choiceId: string): string => {
    for (const s of poolSwaps) if (s.from === pool && !s.except.has(choiceId)) return s.to;
    return pool;
  };
  const poolFeature = (pool: string, id: string): FeatureDefT | undefined => content.pools.get(pool)?.find((p) => p.id === id);
  for (let pass = 0; pass < 3; pass++) {
    let added = false;
    for (const f of [...features]) {
      for (const e of nestedEffects(f.def.effects, selections)) {
        const granted = e.type === "grantOptions" ? { pool: e.pool, ids: e.ids } : null;
        if (!granted && (e.type !== "choice" || e.choice.from.kind !== "pool")) continue;
        const pool = granted ? granted.pool : e.type === "choice" && e.choice.from.kind === "pool" ? resolvePool(e.choice.from.pool, e.choice.id) : "";
        for (const pid of granted ? granted.ids : e.type === "choice" ? selections(e.choice.id) : []) {
          if (features.some((x) => x.def.id === pid)) continue;
          const def = poolFeature(pool, pid);
          if (!def) {
            warnings.push(`Chosen option ${pid} isn't in ${pool}.`);
            continue;
          }
          const where = featureLevel.get(f.def.id);
          features.push({ def, source: pool.startsWith("boons.") ? "boon" : "option", pool, from: f.def.id, ...(typeof where === "number" ? { level: where } : {}) });
          featureLevel.set(def.id, where ?? "ancestry");
          added = true;
        }
      }
    }
    if (!added) break;
  }

  // Replacements (e.g. Honorseeker gives up Sneak Attack).
  for (const f of features) {
    for (const e of nestedEffects(f.def.effects, selections)) {
      if (e.type !== "replace") continue;
      for (const target of e.features) for (const x of features) if (x.def.id === target || (e.picks && x.from === target)) x.replacedBy = f.def.id;
    }
  }

  const effectsOf = (f: ActiveFeature): Effect[] => {
    const all = nestedEffects(f.def.effects, selections);
    return f.replacedBy ? all.filter((e) => e.type === "setVar") : all;
  };

  // ---- vars (class scaling numbers): defaults, then setVar in level order ----
  const vars: Record<string, string> = { ...(cls?.vars ?? {}) };
  // A value may build on the earlier one ("var.futuresightDice+1", Hand of Fate).
  for (const f of features) for (const e of effectsOf(f)) if (e.type === "setVar") vars[e.var] = e.value.split(`var.${e.var}`).join(`(${vars[e.var] ?? "0"})`);

  // Other features may change an action's or option's uses.
  const limitChanges = new Map<string, string>();
  for (const f of features) for (const e of effectsOf(f)) if (e.type === "limitChange") limitChanges.set(e.target, e.uses);
  // Permanent extra actions (Zephyr Windborne, Zephyr 3.1 PDF 3: "while Dying, you have a max of 2").
  const extraActions = Math.max(0, Number(vars.extraActions ?? 0) || 0);

  // ---- stats ----
  const stats = Object.fromEntries(STAT_IDS.map((s) => [s, c.build.stats?.assign[s] ?? 0])) as Record<StatId, number>;
  const choices: PendingChoice[] = [];
  for (const f of features) {
    if (f.replacedBy) continue;
    for (const e of effectsOf(f)) {
      if (e.type !== "choice") continue;
      const where = featureLevel.get(f.def.id) ?? "ancestry";
      const picked = selections(e.choice.id);
      if (e.choice.from.kind === "stat") for (const s of picked) if ((STAT_IDS as readonly string[]).includes(s)) stats[s as StatId] += e.choice.from.amount;
      choices.push({ choice: e.choice, featureId: f.def.id, where, selected: picked, options: [] });
    }
  }
  const key = cls ? Math.max(stats[cls.keyStats[0]], stats[cls.keyStats[1]]) : 0;
  const baseScope: Scope = { LVL: level, KEY: key, ...stats };
  const scope: Scope = { ...baseScope };

  // ---- predicates & toggles ----
  const hpMaxPre = c.build.levels.reduce((s, l) => s + l.hp.value, 0);
  const equipped = c.play.inventory.filter((i) => i.equipped && i.itemId);
  const wornArmor = equipped.map((i) => (i.itemId ? content.armor.get(i.itemId) : undefined)).find(Boolean);
  const heldShield = equipped.map((i) => (i.itemId ? content.shields.get(i.itemId) : undefined)).find(Boolean);
  const toggles: SheetToggle[] = [];
  const toggleKey = (p: Predicate & { situation: string }, sourceId: string) => `toggle:${sourceId}:${p.situation}`;
  const holds = (p: Predicate | undefined, sourceId: string, describes: string, hpMax: number): boolean => {
    if (p === undefined) return true;
    if (typeof p === "object") {
      const id = toggleKey(p, sourceId);
      const on = c.play.flags[id] === true;
      if (!toggles.some((t) => t.id === id)) toggles.push({ id, label: p.situation, on, describes });
      return on;
    }
    switch (p) {
      case "self.unarmored":
        return !wornArmor;
      case "self.noShield":
        return !heldShield;
      case "self.shield":
        return !!heldShield;
      case "self.dying":
        return c.play.hp <= 0;
      case "self.bloodied":
        return c.play.hp <= Math.floor(hpMax / 2);
      case "self.fullHp":
        return c.play.hp >= hpMax;
      case "self.wieldingBlade":
        // Blades: daggers and swords (table ruling, RQ-008), tagged "blade".
        return equipped.some((i) => content.weapons.get(i.itemId as string)?.tags.includes("blade") === true);
    }
  };

  // ---- modifiers ----
  interface Mod { op: "add" | "set" | "max" | "min" | "stepDie"; value: string; label: string }
  const mods = new Map<string, Mod[]>();
  const nameOf = new Map(features.map((f) => [f.def.id, f.def.name]));
  for (const f of features) {
    for (const e of effectsOf(f)) {
      if (e.type !== "modifier") continue;
      if (!holds(e.when, f.def.id, `${e.target} ${e.op} ${e.value}`, hpMaxPre)) continue;
      const list = mods.get(e.target) ?? [];
      list.push({ op: e.op, value: e.value, label: nameOf.get(f.def.id) ?? f.def.id });
      mods.set(e.target, list);
    }
  }
  const evalIn = (formula: string) => evalNumber(expandVars(formula, vars), scope);
  const apply = (target: string, base: number, parts?: { label: string; value: number }[]): number => {
    const list = mods.get(target) ?? [];
    let value = base;
    const sets = list.filter((m) => m.op === "set").map((m) => ({ v: evalIn(m.value), label: m.label }));
    if (sets.length) {
      const best = sets.reduce((a, b) => (b.v > a.v ? b : a));
      if (best.v > value || list.some((m) => m.op === "set")) {
        value = best.v;
        if (parts) parts.splice(0, parts.length, { label: best.label, value: best.v });
      }
    }
    for (const m of list) {
      if (m.op === "add") {
        const v = evalIn(m.value);
        value += v;
        parts?.push({ label: m.label, value: v });
      } else if (m.op === "max") value = Math.max(value, evalIn(m.value));
      else if (m.op === "min") value = Math.min(value, evalIn(m.value));
    }
    return value;
  };

  // Stat modifiers, then recompute KEY, and apply any conditional var.* modifiers (e.g. Shield Expert's freeDefend).
  for (const s of STAT_IDS) stats[s] = apply(`stat.${s}`, stats[s]);
  const keyFinal = cls ? Math.max(stats[cls.keyStats[0]], stats[cls.keyStats[1]]) : 0;
  Object.assign(scope, stats, { KEY: keyFinal });
  for (const k of mods.keys()) {
    if (!k.startsWith("var.")) continue;
    const name = k.slice(4);
    const n = apply(k, Number(vars[name] ?? 0));
    vars[name] = String(n);
    scope[k] = n;
  }

  // ---- overrides ----
  const overridden: string[] = [];
  const ov = (path: string, value: number): number => {
    const o = c.overrides[path];
    if (typeof o === "number") {
      overridden.push(path);
      return o;
    }
    return value;
  };

  // ---- skills (Core p.20: stat value; p.56: 4 points at L1; p.21: +1 per level) ----
  const points = new Map<string, number>();
  for (const rec of c.build.levels) for (const [k, v] of Object.entries(rec.skillPoints)) points.set(k, (points.get(k) ?? 0) + v);
  const skillsAll = apply("skills.all", 0);
  const skills = content.core.skills.map((sk) => {
    const p = points.get(sk.id) ?? 0;
    const total = ov(`skill.${sk.id}`, apply(`skill.${sk.id}`, stats[sk.stat] + p) + skillsAll);
    return { id: sk.id, name: sk.name, stat: sk.stat, total, points: p };
  });

  // ---- saves (p.8): class ▲/▼, then ancestry/feature changes ----
  const saves = Object.fromEntries(STAT_IDS.map((s) => [s, { mod: stats[s], advantage: 0 }])) as Sheet["saves"];
  if (cls) {
    saves[cls.saves.advantaged].advantage = 1;
    saves[cls.saves.disadvantaged].advantage = -1;
  }
  for (const f of features) {
    for (const e of effectsOf(f)) if (e.type === "save") saves[e.stat].advantage = e.set === "advantaged" ? 1 : e.set === "disadvantaged" ? -1 : 0;
  }
  for (const pc of choices) {
    if (pc.choice.from.kind !== "save") continue;
    const fromState = pc.choice.from.from === "neutral" ? 0 : -1;
    const toState = pc.choice.from.to === "advantaged" ? 1 : 0;
    const candidates = STAT_IDS.filter((s) => saves[s].advantage === fromState);
    pc.options = candidates.map((s) => ({ id: s, label: s }));
    // Only one possible save (e.g. "Your disadvantaged save is neutral"): no need to ask.
    const picks = pc.selected.length ? pc.selected : candidates.length === pc.choice.count ? [...candidates] : [];
    pc.selected = picks;
    for (const s of picks) if ((STAT_IDS as readonly string[]).includes(s)) saves[s as StatId].advantage = toState;
  }
  for (const s of STAT_IDS) saves[s].mod = ov(`save.${s}`, saves[s].mod);
  const saveDc = ov("saveDc", apply("saveDc", evalIn(content.core.defaults.saveDc)));

  // ---- HP, Wounds, Hit Dice (p.9, p.20–21) ----
  const hpMax = ov("maxHp", apply("maxHp", hpMaxPre));
  const woundsMax = ov("maxWounds", apply("maxWounds", content.core.defaults.maxWounds));
  let die: string = cls?.hitDie ?? "d6";
  for (const m of mods.get("hitDieSize") ?? []) if (m.op === "stepDie") die = stepDie(die, evalIn(m.value), content.core.hitDieSteps);
  const hdMax = ov("maxHitDice", apply("maxHitDice", evalIn(content.core.defaults.hitDiceMax)));

  // ---- Defense (p.32–33) ----
  const defenseParts: { label: string; value: number }[] = [];
  let baseDefense: number;
  if (wornArmor) {
    baseDefense = evalIn(wornArmor.defense);
    defenseParts.push({ label: wornArmor.name, value: baseDefense });
  } else {
    baseDefense = evalIn(content.core.defaults.unarmoredDefense);
    defenseParts.push({ label: "DEX (unarmored)", value: baseDefense });
  }
  const shieldValue = heldShield ? apply("shieldDefense", heldShield.defense) : 0;
  let defense = apply("defense", baseDefense, defenseParts);
  if (heldShield) {
    defense += shieldValue;
    defenseParts.push({ label: heldShield.name, value: shieldValue });
  }
  defense = ov("defense", defense);
  const profArmor = new Set<string>(cls?.proficiency.armor ?? []);
  let profShields = cls?.proficiency.shields ?? false;
  for (const f of features) {
    for (const e of effectsOf(f)) {
      if (e.type !== "proficiency") continue;
      for (const a of e.armor ?? []) profArmor.add(a);
      if (e.shields) profShields = true;
    }
  }
  const armorProficient = !wornArmor || profArmor.has(wornArmor.category);
  if (!armorProficient) warnings.push(`Not proficient with ${wornArmor?.name}: Defending costs 1 additional action (Core p.32).`);
  if (heldShield && cls && !profShields) warnings.push(`Not proficient with shields.`);

  // ---- Initiative, Speed, size, slots, languages ----
  const initMod = ov("initiative", apply("initiative", evalIn(content.core.defaults.initiative)));
  const rollOptions: Sheet["rollOptions"] = [];
  const hooks: Sheet["hooks"] = [];
  for (const f of features) {
    for (const e of effectsOf(f)) {
      if (e.type === "rollOption") {
        const uses = limitChanges.get(e.option.id);
        rollOptions.push({ ...e.option, ...(uses && e.option.limit ? { limit: { ...e.option.limit, uses } } : {}), sourceId: f.def.id });
      }
      if (e.type === "hook") hooks.push({ on: e.on, text: e.text, sourceId: f.def.id, ...(e.handler ? { handler: e.handler } : {}), ...(e.resetUse ? { resetUse: e.resetUse } : {}), ...(e.oncePerEncounter ? { oncePerEncounter: e.oncePerEncounter } : {}) });
    }
  }
  const initAdvantage = rollOptions.filter((o) => o.on === "initiative" && o.mode === "auto" && o.change === "advantage" && !o.when).length;
  const speed = ov("speed", apply("speed", content.core.defaults.speed));
  const sizeChoice = choices.find((pc) => pc.choice.from.kind === "size")?.selected[0];
  const size = sizeChoice ?? ancestry?.sizes[0] ?? "medium";
  const slotsMax = ov("inventorySlots", apply("inventorySlots", evalIn(content.core.defaults.inventorySlots)));
  let slotsUsed = 0;
  for (const it of c.play.inventory) {
    const w = it.itemId ? content.weapons.get(it.itemId) : undefined;
    const a = it.itemId ? content.armor.get(it.itemId) : undefined;
    const sh = it.itemId ? content.shields.get(it.itemId) : undefined;
    if (it.itemId === "weapon.unarmed-strike") continue;
    // Core p.20: 1 slot holds a 1-handed weapon, shield, worn armor, stack of javelins, 500 gp, or 2 potions;
    // 2 slots hold a 2-handed weapon or unworn armor.
    const per = w ? (w.properties.twoHanded ? 2 : 1) : a ? (it.equipped ? 1 : 2) : sh ? 1 : 1;
    const potion = !!it.itemId && it.itemId.startsWith("gear.") && /potion/i.test(it.itemId);
    slotsUsed += w?.properties.stack ? Math.ceil(it.qty / w.properties.stack) * per : potion ? Math.ceil(it.qty / 2) : per * it.qty;
  }
  slotsUsed += Math.ceil(c.play.gold / 500);
  const languages = new Set<string>(["common", ...c.build.languages]);
  // Ancestry languages need INT that isn't negative (Core 3.2 PDF 12–14, e.g. Dwarf "Stout").
  for (const f of features) for (const e of effectsOf(f)) if (e.type === "proficiency" && (!e.languagesNeedInt || stats.INT >= 0)) for (const l of e.languages ?? []) languages.add(l);
  const extraLanguageSlots = Math.max(0, stats.INT * content.core.defaults.extraLanguagesPerInt);

  // ---- resources & mana ----
  const resources: SheetResource[] = [];
  for (const f of features) {
    for (const e of effectsOf(f)) {
      if (e.type !== "resource") continue;
      const baseMax = Math.max(0, evalIn(e.resource.max));
      const dice = e.resource.dice;
      // Set-aside dice without a limit (Futuresight Dice gained in a fight): as many as are rolled.
      const max = e.resource.id === "resource.mana" ? Math.max(0, apply("maxMana", baseMax)) : e.resource.uncapped && dice?.rolled === "gained" ? 20 : baseMax;
      // Set-aside dice: the saved values are what counts, at most `max` of them (the highest).
      const faces = dice?.rolled === "gained" ? keepHighest(c.play.resources[e.resource.id]?.faces ?? [], max) : undefined;
      const stored = c.play.resources[e.resource.id]?.current ?? (e.resource.startsEmpty ? 0 : max);
      const current = faces ? faces.length : e.resource.uncapped ? Math.max(0, stored) : Math.min(max, stored);
      // Other features may change this resource (e.g. stop it being lost on damage).
      const changes = features.flatMap((g) => effectsOf(g)).filter((x) => x.type === "resourceChange" && x.resource === e.resource.id);
      const dropped = new Set(changes.flatMap((x) => (x.type === "resourceChange" ? (x.removeLose ?? []) : [])));
      const added = changes.flatMap((x) => (x.type === "resourceChange" ? (x.addRecover ?? []) : []));
      const def = dropped.size || added.length ? { ...e.resource, lose: (e.resource.lose ?? []).filter((t) => !dropped.has(t)), recover: [...e.resource.recover, ...added] } : e.resource;
      if (e.resource.currentVar) vars[e.resource.currentVar] = String(current);
      let pool: SheetResource["pool"];
      if (faces && dice) {
        pool = { faces, sides: stepSides(toDice(expandVars(dice.die, vars), scope).groups[0]?.sides ?? 6, dice.steps ? evalIn(dice.steps) : 0), min: dice.min ? evalIn(dice.min) : 1, dropLowest: dice.dropLowest ? evalIn(dice.dropLowest) : 0 };
        if (dice.totalVar) vars[dice.totalVar] = String(faces.reduce((a, b) => a + b, 0));
        if (dice.countVar) vars[dice.countVar] = String(faces.length);
      }
      resources.push({ def, max: ov(`resource.${e.resource.id}`, max), current, ...(pool ? { pool } : {}) });
    }
  }
  const mana = resources.find((r) => r.def.id === "resource.mana");

  // ---- spells (p.44–45) ----
  let schools = new Set<string>();
  let maxTier = -1;
  const extraSpells = new Set<string>();
  const replaceSchools: { from: string; to: string }[] = [];
  let allUtility = false;
  const knowsSchools = new Set<string>();
  const removedSpells = new Set<string>();
  const alsoUtility = new Set<string>();
  for (const f of features) {
    for (const e of effectsOf(f)) {
      if (e.type !== "spells") continue;
      if (e.knowsSchool) knowsSchools.add(e.knowsSchool);
      for (const x of e.remove ?? []) removedSpells.add(x);
      if (e.alsoUtility) alsoUtility.add(e.alsoUtility);
      for (const s of e.schools ?? []) schools.add(s);
      if (e.list) schools.add(e.list);
      if (e.maxTier !== undefined) maxTier = Math.max(maxTier, e.maxTier);
      if (e.cantrips) maxTier = Math.max(maxTier, 0);
      for (const x of e.extra ?? []) extraSpells.add(x);
      if (e.replaceSchool) replaceSchools.push(e.replaceSchool);
      if (e.utility === "all") allUtility = true;
    }
  }
  // Schools from choices; Coven-style choices give tiered spells only (no cantrips).
  const tieredOnlySchools = new Set<string>();
  for (const pc of choices) {
    if (pc.choice.from.kind !== "school") continue;
    for (const sc of pc.selected) {
      if (pc.choice.from.tieredOnly && !schools.has(sc)) tieredOnlySchools.add(sc);
      schools.add(sc);
    }
  }
  for (const r of replaceSchools) if (schools.delete(r.from)) schools.add(r.to);
  schools = new Set([...schools].sort());
  const chosenUtility = new Set<string>();
  for (const pc of choices) {
    if (pc.choice.from.kind !== "spell") continue;
    let school = pc.choice.from.school;
    for (const r of replaceSchools) if (school === r.from) school = r.to; // RQ-011
    const tier = pc.choice.from.tier;
    const orLower = pc.choice.from.orLower === true;
    const notSchool = pc.choice.from.notSchool;
    // A spell another spell pick already took isn't offered again (Songweaver: a 2nd Utility Spell from each school).
    const takenElsewhere = new Set(choices.filter((o) => o !== pc && o.choice.from.kind === "spell").flatMap((o) => o.selected));
    const mine = new Set(pc.selected);
    pc.options = [...content.spells.values()]
      .filter((s) => (school === undefined || s.school === school || (tier === "utility" && alsoUtility.has(s.school))) && spellHasTier(s, tier, orLower))
      .filter((s) => mine.has(s.id) || ((notSchool === undefined || s.school !== notSchool) && (!pc.choice.knownSchoolsOnly || schools.has(s.school)) && !takenElsewhere.has(s.id)))
      .map((s) => ({ id: s.id, label: s.name }));
    // Picked utility spells, cantrips and tiered spells are all known (audit 2026-12-11: only utility ones were).
    for (const id of pc.selected) (tier === "utility" ? chosenUtility : extraSpells).add(id);
  }
  const known: SheetSpell[] = [];
  for (const s of content.spells.values()) {
    if (removedSpells.has(s.id)) continue;
    const inSchool = schools.has(s.school);
    const tiered = typeof s.tier === "number" && s.tier <= maxTier && inSchool && !(s.tier === 0 && tieredOnlySchools.has(s.school));
    const utility = s.tier === "utility" && (chosenUtility.has(s.id) || (allUtility && inSchool));
    if (tiered || utility || extraSpells.has(s.id)) {
      const cost = typeof s.tier === "number" ? s.tier : 0;
      // A spell from a pick (Fireshaper, Electrical Dedication…) above the tiers this hero can cast yet. Classes with no
      // tiers of their own (Commander Spellblade) are not held back (audit 2026-12-11).
      const aboveTier = maxTier >= 1 && typeof s.tier === "number" && s.tier > maxTier;
      known.push({ def: s, cost, castable: !aboveTier && (cost === 0 || (mana?.current ?? 0) >= cost), ...(aboveTier ? { aboveTier } : {}) });
    }
  }
  known.sort((a, b) => (a.cost - b.cost) || a.def.name.localeCompare(b.def.name));

  for (const s of known) if (!s.aboveTier) for (const o of s.def.options ?? []) rollOptions.push({ ...o, sourceId: s.def.id });
  // For roll options: Juggernaut adds your Defense, Infuse Strength your Hit Dice.
  vars.defense = String(defense);
  vars.bloodied = c.play.hp <= Math.floor(hpMax / 2) ? "1" : "0";
  vars.hitDie = `1${die}`;
  vars.hitDiceLeft = String(Math.max(0, hdMax - c.play.hitDiceSpent));

  // ---- other choices' options ----
  for (const pc of choices) {
    const from = pc.choice.from;
    if (from.kind === "stat") pc.options = from.stats.map((s) => ({ id: s, label: s }));
    if (from.kind === "options") pc.options = from.options.map((o) => ({ id: o.id, label: o.label }));
    if (from.kind === "subclass" && cls) pc.options = [...content.subclasses.values()].filter((s) => s.classId === cls.id).map((s) => ({ id: s.id, label: s.name }));
    if (from.kind === "size") pc.options = from.sizes.map((s) => ({ id: s, label: s }));
    if (from.kind === "pool") {
      const pool = resolvePool(from.pool, pc.choice.id);
      // Options already taken by other choices from the same pool are hidden.
      const taken = new Set(choices.filter((o) => o !== pc && o.choice.from.kind === "pool" && resolvePool(o.choice.from.pool, o.choice.id) === pool).flatMap((o) => o.selected));
      // Also hide options you already have from elsewhere (granted outright, e.g. known Afflictions).
      const mine = new Set(pc.selected);
      const have = new Set(features.map((f) => f.def.id));
      pc.options = (content.pools.get(pool) ?? []).filter((p) => !taken.has(p.id) && (mine.has(p.id) || !have.has(p.id))).map((p) => ({ id: p.id, label: p.name, detail: p.text }));
    }
    // Spell picks: only what you can cast now, only from schools you know, and not a spell another pick already took.
    if (from.kind === "options" || from.kind === "pool") {
      const spellsOf = (id: string): string[] => {
        const effects = from.kind === "options" ? from.options.find((o) => o.id === id)?.effects : content.pools.get(resolvePool(from.pool, pc.choice.id))?.find((p) => p.id === id)?.effects;
        return (effects ?? []).flatMap((e) => (e.type === "spells" ? (e.extra ?? []) : []));
      };
      const knownSchools = new Set([...schools, ...knowsSchools]);
      const mine = new Set(pc.selected);
      const pickedElsewhere = new Set(choices.filter((o) => o !== pc).flatMap((o) => o.selected.flatMap(spellsOf)));
      pc.options = pc.options.filter((o) => {
        if (mine.has(o.id)) return true;
        const ids = spellsOf(o.id);
        if (!ids.length) return true;
        const defs = ids.map((id) => content.spells.get(id)).filter((s) => s !== undefined);
        if (pc.choice.castableTiersOnly && defs.some((s) => typeof s.tier === "number" && s.tier > maxTier)) return false;
        if (pc.choice.knownSchoolsOnly && defs.some((s) => !knownSchools.has(s.school))) return false;
        return !ids.some((id) => pickedElsewhere.has(id));
      });
    }
    if (from.kind === "school") {
      const coreSchools = [...new Set([...content.spells.values()].map((sp) => sp.school))].filter((sc) => !content.classes.has(`class.${sc}`));
      pc.options = (from.schools ?? coreSchools).map((sc) => ({ id: sc, label: sc[0]?.toUpperCase() + sc.slice(1) }));
    }
  }

  // ---- actions ----
  const actions: SheetAction[] = [];
  const losesWeapons = features.some((f) => effectsOf(f).some((e) => e.type === "proficiency" && e.loseWeapons));
  const profWeapons = new Set(losesWeapons ? [] : (cls?.proficiency.weapons ?? []));
  let unarmedProficient = false;
  for (const f of features) for (const e of effectsOf(f)) if (e.type === "proficiency" && e.unarmedCrit) unarmedProficient = true;
  // "melee+str" needs both tags (Oathsworn: Melee STR Weapons).
  // "Heroes not proficient in Unarmed Strikes cannot crit" (Core p.34): only an explicit proficiency counts.
  const proficientWith = (w: { id: string; tags: string[] }) =>
    w.id === "weapon.unarmed-strike" ? unarmedProficient : [...profWeapons].some((p) => p.split("+").every((t) => w.tags.includes(t)));
  // Everyone can make an Unarmed Strike (Core p.34), carried or not.
  const unarmed = content.weapons.get("weapon.unarmed-strike");
  const weaponIds = new Set(c.play.inventory.filter((i) => i.itemId && content.weapons.has(i.itemId)).map((i) => i.itemId as string));
  if (unarmed) weaponIds.add(unarmed.id);
  for (const wid of weaponIds) {
    const w = content.weapons.get(wid);
    if (!w) continue;
    // Always-on new dice for this weapon (Wrathful Grip: Unarmed Strikes are 1d6+STR).
    const newDice = rollOptions.find((o) => o.change === "setDice" && o.mode === "auto" && !o.when && o.value && [o.action].flat().includes(`attack.${w.id}`))?.value;
    const best = newDice ?? w.damage.reduce((a, b) => (evalNumber(b.replace(/^\d*d\d+/, "0"), scope) > evalNumber(a.replace(/^\d*d\d+/, "0"), scope) ? b : a));
    const prof = proficientWith(w);
    actions.push({
      id: `attack.${w.id}`,
      name: w.name,
      kind: "weapon",
      // Load X: extra actions to load before each shot (Core 3.2 PDF 18, printed 34–35).
      actions: 1 + (w.properties.load ?? 0),
      roll: { kind: "damage", dice: toDice(best, scope), formula: best, damageType: w.damageType.join("/"), canCrit: prof, canMiss: true, vicious: w.properties.vicious === true },
      reach: w.properties.reach !== undefined ? String(w.properties.reach) : w.group === "melee" ? "1" : undefined,
      range: w.properties.range !== undefined ? String(w.properties.range) : w.properties.thrown !== undefined ? `${w.properties.thrown} (thrown)` : undefined,
      text: `${w.propertiesText}${prof ? "" : " Not proficient: can't crit (Core p.32)."}`,
      sourceId: w.id,
    });
  }
  // Potions you carry can be drunk: "(action) Heal 2d4+4 HP." (Core 3.2 PDF 19, printed 37).
  for (const it of c.play.inventory) {
    const g = it.itemId ? content.gear.get(it.itemId) : undefined;
    const heal = g?.text.match(/^\(action\) Heal (\S+) HP\.$/);
    if (!g || !heal?.[1] || it.qty < 1 || actions.some((a) => a.id === `use.${g.id}`)) continue;
    try {
      actions.push({
        id: `use.${g.id}`,
        name: `Drink: ${g.name}`,
        kind: "ability",
        actions: 1,
        roll: { kind: "heal", dice: toDice(heal[1], scope), formula: heal[1], canCrit: false, canMiss: false, vicious: false },
        consumes: g.id,
        text: g.text,
        sourceId: g.id,
      });
    } catch {
      /* unreadable formula: no button */
    }
  }
  const limitOf = (id: string, l: ActionDefT["limit"], counted = id) => (l ? { max: Math.max(0, evalIn(limitChanges.get(id) ?? l.uses)), per: l.per, used: c.play.uses[counted] ?? 0 } : undefined);
  for (const f of features) {
    for (const e of effectsOf(f)) {
      if (e.type !== "grant") continue;
      const a = e.action;
      let roll: SheetAction["roll"];
      if (a.roll) {
        const formula = expandVars(a.roll.dice, vars);
        parseFormula(formula);
        roll = {
          kind: a.roll.kind,
          dice: toDice(formula, scope),
          formula,
          damageType: a.roll.damageType,
          ignoresArmor: a.roll.ignoresArmor,
          // AoE abilities don't miss or crit (Core 3.2 PDF 6, printed 10).
          canCrit: a.roll.kind === "damage" && !a.roll.noCrit && a.aoe !== true,
          canMiss: a.roll.kind === "damage" && a.aoe !== true && !a.roll.cantMiss,
          vicious: a.roll.vicious === true,
        };
      }
      const gainPool = a.gainDice ? resources.find((r) => r.def.id === a.gainDice?.resource)?.pool : undefined;
      const gainDice = a.gainDice && gainPool ? { resource: a.gainDice.resource, amount: Math.max(0, evalIn(a.gainDice.amount)), ifEmpty: a.gainDice.ifEmpty === true } : undefined;
      if (gainDice && gainPool)
        roll = { kind: "other", dice: { groups: [{ count: gainDice.amount + gainPool.dropLowest, sides: gainPool.sides, tens: false }], flat: 0 }, formula: `${gainDice.amount + gainPool.dropLowest}d${gainPool.sides}`, canCrit: false, canMiss: false, vicious: false };
      actions.push({
        ...(gainDice ? { gainDice } : {}),
        ...(a.needs ? { needs: { resource: a.needs.resource, amount: Math.max(0, evalIn(a.needs.amount)) } } : {}),
        ...(a.spendAny ? { spendAny: { resource: a.spendAny.resource, per: evalIn(a.spendAny.per), addFaces: a.spendAny.addFaces ? evalIn(a.spendAny.addFaces) : 0 } } : {}),
        id: a.id,
        name: a.name,
        kind: a.kind,
        actions: a.actions,
        roll,
        manaCost: a.cost?.mana !== undefined ? evalIn(a.cost.mana) : undefined,
        resourceCost: a.cost?.resource ? { id: a.cost.resource.id, amount: evalIn(a.cost.resource.amount) } : undefined,
        limit: limitOf(a.id, a.limit, a.countsAs),
        ...(a.countsAs ? { countsAs: a.countsAs } : {}),
        ...(a.opens ? { opens: a.opens } : {}),
        reach: a.reach,
        range: a.range,
        text: a.text,
        ...(a.now ? { now: a.now } : {}),
        sourceId: f.def.id,
        ...(a.creature ? { creature: a.creature } : {}),
        ...(a.gives ? { gives: { resource: a.gives.resource, amount: Math.max(0, evalIn(a.gives.amount)) } } : {}),
        ...(a.wounds ? { wounds: a.wounds } : {}),
      });
    }
  }

  // ---- state ----
  const hpCurrent = Math.min(c.play.hp, hpMax);
  return {
    level,
    cls,
    subclass,
    ancestry,
    background,
    stats,
    key: keyFinal,
    saveDc,
    saves,
    skills,
    hp: { current: hpCurrent, max: hpMax, temp: c.play.tempHp },
    wounds: { current: c.play.wounds, max: woundsMax },
    dying: hpCurrent <= 0 && c.play.wounds < woundsMax,
    actionsPerTurn: 3 + extraActions,
    // Berserker Enduring Rage: "have a max of 2 actions instead of 1"; Oath of Refuge: none lost from Dying.
    actionsWhileDying: Math.max(1 + extraActions, Number(vars.dyingActions ?? 0) || 0),
    dead: c.play.wounds >= woundsMax,
    bloodied: hpCurrent <= Math.floor(hpMax / 2),
    hitDice: { die, max: hdMax, remaining: Math.max(0, hdMax - c.play.hitDiceSpent) },
    defense: { value: defense, parts: defenseParts, armorProficient, shield: shieldValue },
    initiative: { mod: initMod, advantage: initAdvantage },
    speed,
    size,
    inventorySlots: { max: slotsMax, used: slotsUsed },
    languages: [...languages],
    extraLanguageSlots,
    mana,
    resources,
    features,
    actions,
    spells: { schools: [...schools], maxTier, known },
    rollOptions,
    toggles,
    hooks,
    choices,
    vars,
    scope,
    warnings,
    overridden,
  };
}
