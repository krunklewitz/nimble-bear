// Loads and validates all bundled content once. Player-safe data only: no monsters
// (those stay in the GM's own file, DESIGN.md §7).
import ancestries from "./content/core/ancestries.json";
import armor from "./content/core/armor.json";
import backgrounds from "./content/core/backgrounds.json";
import boons from "./content/core/boons.json";
import conditions from "./content/core/conditions.json";
import equipmentRules from "./content/core/equipment-rules.json";
import gear from "./content/core/gear.json";
import rules from "./content/core/rules.json";
import shields from "./content/core/shields.json";
import weapons from "./content/core/weapons.json";
import cheat from "./content/classes/cheat.json";
import cheatSubclasses from "./content/classes/cheat-subclasses.json";
import shepherd from "./content/classes/shepherd.json";
import shepherdSubclasses from "./content/classes/shepherd-subclasses.json";
import hexbinder from "./content/classes/hexbinder.json";
import hexbinderSubclasses from "./content/classes/hexbinder-subclasses.json";
import zephyr from "./content/classes/zephyr.json";
import zephyrSubclasses from "./content/classes/zephyr-subclasses.json";
import commander from "./content/classes/commander.json";
import commanderSubclasses from "./content/classes/commander-subclasses.json";
import mage from "./content/classes/mage.json";
import mageSubclasses from "./content/classes/mage-subclasses.json";
import berserker from "./content/classes/berserker.json";
import berserkerSubclasses from "./content/classes/berserker-subclasses.json";
import hunter from "./content/classes/hunter.json";
import hunterSubclasses from "./content/classes/hunter-subclasses.json";
import oathsworn from "./content/classes/oathsworn.json";
import oathswornSubclasses from "./content/classes/oathsworn-subclasses.json";
import songweaver from "./content/classes/songweaver.json";
import songweaverSubclasses from "./content/classes/songweaver-subclasses.json";
import fireSpells from "./content/spells/fire.json";
import iceSpells from "./content/spells/ice.json";
import lightningSpells from "./content/spells/lightning.json";
import windSpells from "./content/spells/wind.json";
import hexbinderSpells from "./content/spells/hexbinder.json";
import necroticSpells from "./content/spells/necrotic.json";
import radiantSpells from "./content/spells/radiant.json";
import shepherdSpells from "./content/spells/shepherd.json";
import songweaverSpells from "./content/spells/songweaver.json";
import {
  AncestryDef,
  ArmorDef,
  BackgroundDef,
  ClassDef,
  ConditionDef,
  CoreRulesDef,
  EquipmentRuleDef,
  GearDef,
  ShieldDef,
  SpellDef,
  SubclassDef,
  WeaponDef,
  type AncestryDefT,
  type ArmorDefT,
  type BackgroundDefT,
  type ClassDefT,
  type ConditionDefT,
  type CoreRulesDefT,
  type EquipmentRuleDefT,
  type FeatureDefT,
  BoonsDef,
  type GearDefT,
  type ShieldDefT,
  type SpellDefT,
  type SubclassDefT,
  type WeaponDefT,
} from "./schema";

export interface Content {
  core: CoreRulesDefT;
  ancestries: Map<string, AncestryDefT>;
  backgrounds: Map<string, BackgroundDefT>;
  conditions: Map<string, ConditionDefT>;
  classes: Map<string, ClassDefT>;
  subclasses: Map<string, SubclassDefT>;
  armor: Map<string, ArmorDefT>;
  shields: Map<string, ShieldDefT>;
  weapons: Map<string, WeaponDefT>;
  gear: Map<string, GearDefT>;
  equipmentRules: EquipmentRuleDefT[];
  /** Every option pool by id: class/subclass optionPools plus boons.minor/major/epic. */
  pools: Map<string, FeatureDefT[]>;
  spells: Map<string, SpellDefT>;
  /** Content versions, recorded in saved characters. */
  versions: Record<string, string>;
}

const byId = <T extends { id: string }>(list: T[]): Map<string, T> => new Map(list.map((x) => [x.id, x]));

/** Builds the content set from raw JSON (exported for tests with custom data). */
export function buildContent(raw: {
  rules: unknown;
  ancestries: unknown;
  backgrounds: unknown;
  conditions: unknown;
  armor: unknown;
  shields: unknown;
  weapons: unknown;
  gear: unknown;
  equipmentRules?: unknown;
  boons?: unknown;
  classes: unknown[];
  subclasses: unknown[];
  spells: unknown[];
}): Content {
  const classes = raw.classes.map((c) => ClassDef.parse(c));
  const subclasses = raw.subclasses.flatMap((s) => SubclassDef.array().parse(s));
  const pools = new Map<string, FeatureDefT[]>();
  for (const holder of [...classes, ...subclasses]) for (const [k, v] of Object.entries(holder.optionPools ?? {})) pools.set(k, [...(pools.get(k) ?? []), ...v]);
  if (raw.boons) {
    const b = BoonsDef.parse(raw.boons);
    pools.set("boons.minor", b.minor);
    pools.set("boons.major", b.major);
    pools.set("boons.epic", b.epic);
  }
  return {
    core: CoreRulesDef.parse(raw.rules),
    ancestries: byId(AncestryDef.array().parse(raw.ancestries)),
    backgrounds: byId(BackgroundDef.array().parse(raw.backgrounds)),
    conditions: byId(ConditionDef.array().parse(raw.conditions)),
    armor: byId(ArmorDef.array().parse(raw.armor)),
    shields: byId(ShieldDef.array().parse(raw.shields)),
    weapons: byId(WeaponDef.array().parse(raw.weapons)),
    gear: byId(GearDef.array().parse(raw.gear)),
    equipmentRules: EquipmentRuleDef.array().parse(raw.equipmentRules ?? []),
    classes: byId(classes),
    subclasses: byId(subclasses),
    pools,
    spells: byId(raw.spells.flatMap((s) => SpellDef.array().parse(s))),
    versions: Object.fromEntries([["core", "3.2"], ...classes.map((c) => [c.id.replace(/^class\./, ""), c.source.version])]),
  };
}

let cached: Content | null = null;

/** The bundled content, validated on first use. */
export function getContent(): Content {
  cached ??= buildContent({
    rules,
    ancestries,
    backgrounds,
    conditions,
    armor,
    shields,
    weapons,
    gear,
    equipmentRules,
    boons,
    classes: [berserker, cheat, commander, hexbinder, hunter, mage, oathsworn, shepherd, songweaver, zephyr],
    subclasses: [berserkerSubclasses, cheatSubclasses, commanderSubclasses, hexbinderSubclasses, hunterSubclasses, mageSubclasses, oathswornSubclasses, shepherdSubclasses, songweaverSubclasses, zephyrSubclasses],
    spells: [radiantSpells, necroticSpells, fireSpells, iceSpells, lightningSpells, windSpells, hexbinderSpells, shepherdSpells, songweaverSpells],
  });
  return cached;
}
