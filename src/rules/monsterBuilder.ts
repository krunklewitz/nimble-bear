// The GM's Guide monster builders (Lab, user request 2026-12-11: "an experimental monster builder wizard … following
// the GMG guidance"). Pure rules: no React, no storage.
//
// Sources, all NimbleGMG3.0.pdf v3.0, transcribed from the page images (the text layer's rows are offset):
// - Monster Builder table, die-size guide and d44/d66/d88: PDF 14, printed 26.
// - Flavorful Monster Abilities (1d20, two columns): PDF 14, printed 27.
// - Legendary Monster Builder table and advice: PDF 21, printed 40 (examples on printed 41: Pudge, level 2, 28/hero
//   and 7/hero Last Stand; a level 10 party of 4: 344 HP and 132 Last Stand, Heavy 256 and 80).
// - Default monster stats (medium, unarmored, Speed 6, Reach 1) and minions (no HP, a single damage die, can't crit,
//   miss on a 1, ignore dis/advantage): PDF 4, printed 6.
import type { Armor, Monster } from "./persistence/campaign";

export type BuilderLevel = "1/3" | "1/2" | `${number}`;

export interface BuilderRow {
  level: string;
  /** HP by armor; undefined where the table has "–". */
  hp: { none: number; medium?: number; heavy?: number };
  /** "*": not recommended (Medium Armor before level 3, Heavy Armor before level 8). */
  notRecommended: Armor[];
  /**
   * Damage of each attack for a monster with 1, 2 or 3 attacks a round, and the sample dice for it (level 5: 20 | 9 | 5
   * with 1d10+15 | 1d6+6 | 1d8). Undefined where "–".
   */
  damage: [number, number?, number?];
  dice: [string, string?, string?];
  /** 1/3 and 1/2: "can't crit". */
  canCrit: boolean;
  saveDc: number;
  /** Challenge rating it's roughly equivalent to, as printed. */
  cr: string;
}

const row = (level: string, hp: [number, number?, number?], star: Armor[], damage: [number, number?, number?], dice: [string, string?, string?], saveDc: number, cr: string, canCrit = true): BuilderRow => ({
  level,
  hp: { none: hp[0], ...(hp[1] !== undefined ? { medium: hp[1] } : {}), ...(hp[2] !== undefined ? { heavy: hp[2] } : {}) },
  notRecommended: star,
  damage,
  dice,
  canCrit,
  saveDc,
  cr,
});

/** GMG PDF 14, printed 26: Monster Builder. */
export const BUILDER_TABLE: readonly BuilderRow[] = [
  row("1/3", [10], [], [2.5], ["1d4"], 10, "1/8", false),
  row("1/2", [15], [], [4.5], ["1d6+1 or 1d8"], 11, "1/4", false),
  row("1", [21, 12], ["medium"], [7], ["2d6 or 1d12"], 11, "1/2"),
  row("2", [31, 19], ["medium"], [10, 4], ["3d6 or 1d6+6", "1d6"], 11, "1"),
  row("3", [41, 27], [], [14, 6], ["1d8+10", "1d10"], 12, "1"),
  row("4", [52, 37, 24], ["heavy"], [17, 8], ["2d6+10", "1d6+5"], 12, "2"),
  row("5", [64, 49, 30], ["heavy"], [20, 9, 5], ["1d10+15", "1d6+6", "1d8"], 13, "2"),
  row("6", [75, 60, 37], ["heavy"], [24, 10, 6], ["1d8+20", "3d6", "1d10"], 13, "3"),
  row("7", [87, 72, 44], ["heavy"], [27, 12, 7], ["1d12+20 or d44", "1d8+8", "1d12"], 13, "3"),
  row("8", [100, 84, 60], [], [30, 13, 7.5], ["2d8+20", "1d6+10", "2d6"], 13, "4"),
  row("9", [112, 95, 73], [], [33, 14, 8], ["1d6+30", "1d8+10", "1d6+5"], 14, "4"),
  row("10", [126, 107, 88], [], [37, 16, 9], ["2d6+30 or d44+10", "1d12+10", "2d8"], 14, "5"),
  row("11", [140, 121, 97], [], [40, 17, 10], ["2d8+30 or d66", "1d12+10", "1d10+5"], 14, "6"),
  row("12", [155, 135, 105], [], [43, 19, 11], ["2d12+30", "1d8+15", "1d20"], 15, "7"),
  row("13", [170, 150, 112], [], [46, 20, 12], ["1d20+35 or d66+10", "1d10+15", "1d8+8"], 15, "8"),
  row("14", [186, 165, 119], [], [49, 22, 13], ["1d20+40 or d88", "2d8+10", "1d6+10"], 15, "9"),
  row("15", [202, 180, 125], [], [52, 23, 13.5], ["2d10+40", "1d6+20", "1d6+10"], 15, "9"),
  row("16", [219, 196, 139], [], [55, 25, 14], ["1d10+50", "1d8+20", "1d8+10"], 16, "10"),
  row("17", [236, 212, 152], [], [58, 26, 15], ["2d8+50", "1d12+20", "1d10+10"], 16, "11"),
  row("18", [254, 230, 167], [], [61, 27, 16], ["2d10+50 or d88+10", "1d12+20", "1d10+10"], 16, "12"),
  row("19", [272, 247, 182], [], [64, 28, 17], ["1d8+60", "1d6+25", "1d12+10"], 17, "13"),
  row("20", [292, 266, 199], [], [68, 30, 18], ["2d10+60", "1d20+20", "1d12+12"], 18, "14"),
];

export const BUILDER_LEVELS = BUILDER_TABLE.map((r) => r.level);

export function builderRow(level: string): BuilderRow {
  return BUILDER_TABLE.find((r) => r.level === level) ?? (BUILDER_TABLE[2] as BuilderRow);
}

/** One step up the table (the "+1 step" for a monster with no ability), capped at level 20. */
export function stepUp(level: string): string {
  const i = BUILDER_LEVELS.indexOf(level);
  return BUILDER_LEVELS[Math.min(BUILDER_LEVELS.length - 1, i + 1)] ?? level;
}

export interface LegendaryRow {
  heroLevel: number;
  /** HP per hero and Last Stand HP per hero, by armor; undefined where "–". */
  hp: { none: [number, number]; medium?: [number, number]; heavy?: [number, number] };
  /** "*": may be more challenging than intended for unprepared parties. */
  harder: Armor[];
  saveDc: number;
  small: number;
  big: number;
}

const leg = (heroLevel: number, none: [number, number], medium: [number, number] | null, heavy: [number, number] | null, harder: Armor[], saveDc: number, small: number, big: number): LegendaryRow => ({
  heroLevel,
  hp: { none, ...(medium ? { medium } : {}), ...(heavy ? { heavy } : {}) },
  harder,
  saveDc,
  small,
  big,
});

/** GMG PDF 21, printed 40: Legendary Monster Builder (per hero in the party). */
export const LEGENDARY_TABLE: readonly LegendaryRow[] = [
  leg(1, [22, 3], null, null, [], 10, 5, 8),
  leg(2, [28, 7], null, null, [], 11, 6, 10),
  leg(3, [40, 10], null, null, [], 11, 8, 14),
  leg(4, [44, 13], [28, 7], null, ["medium"], 12, 10, 15),
  leg(5, [48, 17], [40, 11], null, ["medium"], 12, 11, 18),
  leg(6, [56, 20], [50, 14], null, [], 13, 13, 21),
  leg(7, [64, 23], [58, 17], [42, 10], ["heavy"], 13, 14, 22),
  leg(8, [71, 27], [64, 19], [50, 14], ["heavy"], 14, 16, 25),
  leg(9, [79, 30], [71, 22], [58, 17], ["heavy"], 14, 17, 27),
  leg(10, [86, 33], [77, 24], [64, 20], [], 15, 19, 30),
  leg(11, [94, 37], [85, 27], [70, 22], [], 15, 20, 32),
  leg(12, [102, 40], [92, 29], [76, 24], [], 16, 22, 34),
  leg(13, [109, 43], [98, 31], [82, 26], [], 16, 23, 36),
  leg(14, [117, 47], [105, 34], [88, 28], [], 17, 24, 39),
  leg(15, [125, 50], [112, 36], [94, 30], [], 17, 26, 41),
  leg(16, [132, 53], [119, 38], [99, 32], [], 18, 28, 44),
  leg(17, [140, 57], [126, 41], [105, 34], [], 18, 30, 48),
  leg(18, [147, 60], [133, 43], [110, 36], [], 19, 32, 50),
  leg(19, [155, 63], [141, 46], [116, 38], [], 19, 34, 53),
  leg(20, [166, 67], [151, 49], [124, 40], [], 20, 37, 58),
];

export function legendaryRow(heroLevel: number): LegendaryRow {
  return LEGENDARY_TABLE.find((r) => r.heroLevel === heroLevel) ?? (LEGENDARY_TABLE[0] as LegendaryRow);
}

export interface FlavorAbility {
  name: string;
  text: string;
}

const fa = (name: string, text: string): FlavorAbility => ({ name, text });

/** GMG PDF 14, printed 27: Flavorful Monster Abilities. Roll 1d20, then choose a column. */
export const FLAVOR_ABILITIES: readonly (readonly [FlavorAbility, FlavorAbility])[] = [
  [fa("Acid Blood", "Melee attackers take half the HP lost in return as acid splashes them."), fa("Hypnotic Gaze", "Forces enemies to make a WIL save or be confused for 1 round (GM spends 1 action for them).")],
  [fa("Aggressive", "+X Speed if moving toward enemies."), fa("Hates the Light", "Attacks the hero holding light.")],
  [fa("Brawler", "Extra damage, can only attack in melee."), fa("Invulnerable", "Immune to damage until crit.")],
  [fa("Bloodthirsty", "Has advantage on attacks against damaged targets."), fa("Mounted", "Faster movement and deals extra damage after moving toward an enemy.")],
  [fa("Brute", "Attacks also Knockback a number of spaces equal to the Primary Die rolled."), fa("Obstinate", "When attacking a target with disadvantage, treat the roll as if it had advantage instead.")],
  [fa("Blinding Spit", "Spits a blinding substance at a target within range. The target must make a save or be Blind for 1 round."), fa("Standard Bearer", "Buffs nearby allies, reducing the damage they take or increasing the damage they do (see Kobold Clanger or Doomsayer Cultist).")],
  [fa("Burning Aura", "Creatures that start their turn adjacent to this monster take 1d6 fire damage."), fa("Silencer", "Attacks Silence the target for the round.")],
  [fa("Webslinger", "Can immobilize a target with webs when hit or crit."), fa("Formation", "Armor increases 1 step for each adjacent ally (None, Medium, Heavy).")],
  [fa("Controlling", "Creates/immune to Difficult Terrain."), fa("Savage", "Always crits Grappled creatures.")],
  [fa("Disgusting/Venomous/Heavy Blows", "Attacks also Daze the target."), fa("Retaliate", "Attacks the first creature who attacks them in melee each round.")],
  [fa("Disintegrating Armor", "Starts with Heavy Armor, on crit degrades to Medium, then to none."), fa("Shifty", "Can move after being attacked.")],
  [fa("Doom", "Attacks also Wound the target."), fa("Parry", "Attacks against them miss on a 1 and 2.")],
  [fa("Gravity Manipulator", "Can pull or push enemies."), fa("Sneak", "Invisible until they attack.")],
  [fa("FAST", "(1/round) Reaction (when attacked): It is rerolled with disadvantage."), fa("Spiked", "When attacked in melee, deal X damage in return.")],
  [fa("Fearsome", "Frighten enemies within Range on a failed WIL save. 1/encounter."), fa("Pack Tactics", "Advantage on attacks when an ally is adjacent to the target.")],
  [fa("Flying", "Flying Speed and immune to Opportunity Attacks. May FALL when crit (1d6 damage/10 ft. fallen, and lands Prone)."), fa("Sturdy/Undying", "The first time the monster would die, they have 1 HP instead.")],
  [fa("Ranged", "Extra damage; can ONLY attack at range."), fa("Summoner", "Calls minions to their aid each round.")],
  [fa("Frenzied", "Deals extra damage or has faster Speed while damaged."), fa("Explosive Death", "Explode on death, dealing 2d6 damage to creatures within reach.")],
  [fa("Grappler", "On hit, Grapple."), fa("Vicious", "Crits are Vicious (roll 1 additional die).")],
  [fa("Tricky", "Can swap places with allies or enemies."), fa("Warping Touch", "On hit, teleport target X spaces.")],
];

/** GMG PDF 14, printed 26: "What die size to use? Default to d8 for custom monsters". */
export const DIE_GUIDE: readonly { sides: number; note: string }[] = [
  { sides: 4, note: "Undead (slow, with BIG bonus damage)" },
  { sides: 6, note: "Goblins (small, chaotic, likely to miss or crit)" },
  { sides: 8, note: "Humans (balanced and reliable attackers)" },
  { sides: 10, note: "Beasts (stronger than humans)" },
  { sides: 12, note: "Giants (superhumanly strong/accurate)" },
  { sides: 20, note: "The mightiest creatures (massive damage)" },
];

const average = (count: number, sides: number, flat: number) => (count * (sides + 1)) / 2 + flat;

/**
 * Dice with a chosen die size whose average is close to a target ("Any die size is fine as long as overall damage
 * per round stays consistent", GMG printed 26): up to 3 dice plus a flat bonus, or a smaller die if even 1 die is too
 * much. Returns e.g. { text: "1d8+10", average: 14.5 }.
 */
export function diceFor(target: number, sides: number): { text: string; average: number } {
  const die = (sides + 1) / 2;
  if (die > target) {
    // One die is near enough (a d20 for 10): use it.
    if (die - target <= Math.max(1, target * 0.15)) return { text: `1d${sides}`, average: die };
    // Otherwise the largest die that fits, plus what's missing.
    const fit = [...DIE_GUIDE].reverse().find((g) => (g.sides + 1) / 2 <= target)?.sides ?? 4;
    const extra = Math.round(target - (fit + 1) / 2);
    return { text: `1d${fit}${extra > 0 ? `+${extra}` : ""}`, average: (fit + 1) / 2 + extra };
  }
  // About a third of the damage from dice, the rest flat (as the table's samples do), at most 3 dice.
  const count = Math.max(1, Math.min(3, Math.round(target / 3 / die)));
  const flat = Math.round(target - count * die);
  const text = `${count}d${sides}${flat > 0 ? `+${flat}` : flat < 0 ? `-${-flat}` : ""}`;
  return { text, average: average(count, sides, flat) };
}

/** Average of a dice text like "1d8+10", "d44", "2d6-1" (d44/d66/d88 read as tens and ones). */
export function diceAverage(text: string): number {
  const m = /^(\d*)d(\d+)\s*(?:([+-])\s*(\d+))?$/.exec(text.trim());
  if (!m) return 0;
  const sides = Number(m[2]);
  const flat = m[4] ? (m[3] === "-" ? -1 : 1) * Number(m[4]) : 0;
  if (!m[1] && [44, 66, 88].includes(sides)) {
    const d = sides / 11;
    return ((d + 1) / 2) * 11 + flat;
  }
  return average(m[1] ? Number(m[1]) : 1, sides, flat);
}

/**
 * What a kept attack becomes on a legendary monster: its small or big action, with its dice re-sized to the
 * table's damage and its effects kept (as the book's legendaries do: Pudge's Move & Smack is 1d8 and Prone,
 * GMG printed 41), or kept as written.
 */
export type KeepRole = "small" | "big" | "asis";
export interface KeptAbility {
  name: string;
  text: string;
  role?: KeepRole | undefined;
}

const DICE_TERM = /(\d*)d(4|6|8|10|12|20)\b(\s*[+−-]\s*\d+)?/i;

/**
 * An attack's text with its first dice term re-sized to about `target` damage a hit, keeping its die size and
 * everything else (range, uses, Prone…). A repeated attack ("Claws (2x)") shares the target between its hits.
 */
export function rediceAttack(a: { name: string; text: string }, target: number): { text: string; dice: string; average: number } | undefined {
  const m = DICE_TERM.exec(a.text);
  if (!m) return undefined;
  const repeat = Number(/\((\d)\s*[x×]/i.exec(a.name)?.[1] ?? 1) || 1;
  const each = Math.max(1, Math.round(target / repeat));
  const sides = Number(m[2]);
  // Keep its number of dice (2d10 stays 2d10) and make up the rest with a flat bonus; fewer dice if they'd overshoot.
  let count = Math.max(1, Number(m[1] || 1));
  while (count > 1 && (count * (sides + 1)) / 2 > each) count--;
  const flat = Math.max(0, Math.round(each - (count * (sides + 1)) / 2));
  const dice = `${count}d${sides}${flat ? `+${flat}` : ""}`;
  return { text: a.text.slice(0, m.index) + dice + a.text.slice(m.index + m[0].length), dice, average: diceAverage(dice) };
}

export const BREATHE_IN = { name: "Wind Up / Breathe In", text: "Instead of attacking: regain the use of a single-use ability." } as const;
/** "(1 use, Cone 4)" */
export const isSingleUse = (text: string) => /\b1 use\b/i.test(text);

export type BuildKind = "monster" | "minion" | "legendary";

export interface BuildInput {
  kind: BuildKind;
  name: string;
  size: string;
  type: string;
  /** Monster/minion: a table level ("1/2", "5"). Legendary: the party's average level ("1"…"20"). */
  level: string;
  armor: Armor;
  /** "Mix and match": the table level used for HP and for damage (monster only). Defaults to `level`. */
  hpLevel?: string;
  damageLevel?: string;
  /** Monster: attacks per round (1–3, where the table has them). */
  attacks: 1 | 2 | 3;
  attackName: string;
  /** "Reach 1", "Range 8"… shown before the dice. */
  reach: string;
  /** Die size, or "book" for the table's sample dice. */
  die: number | "book";
  /** Picked from the flavor table (or written by the GM); undefined for none. */
  ability?: FlavorAbility | undefined;
  /** With no ability, "increase the HP or damage 1 step" (GMG printed 26). */
  noAbilityBoost: "hp" | "damage";
  /** Legendary: the two actions (small: moves/utility and some damage; big: damage when in position). */
  smallName: string;
  bigName: string;
  bloodied: string;
  lastStand: string;
  speed: string;
  /** Building from an existing monster: its name, and the abilities and saves it keeps. */
  basedOn?: string | undefined;
  keep?: KeptAbility[] | undefined;
  /** Legendary: add the optional "Wind Up / Breathe In" action (regain a single-use ability; GMG printed 38). */
  breatheIn?: boolean | undefined;
  saves?: string | undefined;
  /** The original's notes and tactics, and its book family, kept as they were. */
  baseNotes?: string | undefined;
  group?: string | undefined;
}

export interface BuildPreview {
  monster: Omit<Monster, "id">;
  /** What the numbers came from, for the GM. */
  notes: string[];
  warnings: string[];
}

/** The builder's notes after the original's own (cut to fit the 4000-character limit). */
const withBase = (input: BuildInput, notes: string[]) => [input.baseNotes?.trim(), ...notes].filter(Boolean).join("\n\n").slice(0, 4000);

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The monster the wizard's answers make (without an id: the campaign gives it one when saved). */
export function buildMonster(input: BuildInput): BuildPreview {
  const notes: string[] = [];
  const warnings: string[] = [];
  const name = input.name.trim() || "New monster";
  const base = {
    name,
    ...(input.size.trim() ? { size: input.size.trim() } : {}),
    ...(input.type.trim() ? { type: input.type.trim() } : {}),
    ...(input.speed.trim() && input.speed.trim() !== "6" ? { speed: input.speed.trim() } : {}),
    ...(input.saves?.trim() ? { saves: input.saves.trim() } : {}),
    ...(input.group?.trim() ? { group: input.group.trim() } : {}),
    source: input.basedOn ? `Monster Builder (GMG p.26), from ${input.basedOn}` : "Monster Builder (GMG p.26)",
  };
  const kept = input.keep ?? [];
  const asWritten = kept.filter((a) => a.text.trim() && a.role !== "small" && a.role !== "big");
  if (input.basedOn && asWritten.length) notes.push(`Kept as written from ${input.basedOn}: ${asWritten.map((a) => cleanName(a.name)).join(", ")}. Their numbers are as they were: check them against this level.`);
  const abilities: Monster["abilities"] = [];
  const reach = input.reach.trim() ? `(${input.reach.trim()}) ` : "";

  if (input.kind === "legendary") {
    const hero = Math.max(1, Math.min(20, Number(input.level) || 1));
    const r = legendaryRow(hero);
    const hp = r.hp[input.armor] ?? r.hp.none;
    if (!r.hp[input.armor]) warnings.push(`The table has no ${input.armor} armor at an average party level of ${hero}: unarmored HP used.`);
    if (r.harder.includes(input.armor)) warnings.push(`${capitalise(input.armor)} armor at an average party level of ${hero} may be more challenging than intended for unprepared parties (GMG p.40).`);
    const sides = input.die === "book" ? 8 : input.die;
    const small = diceFor(r.small, sides);
    const big = diceFor(r.big, sides);
    // Kept attacks given the small or big role take the builder's place, re-diced to the table's damage.
    const fitted = (role: KeepRole, target: number) =>
      kept
        .filter((k) => k.role === role)
        .map((k) => {
          const r = rediceAttack(k, target);
          const hits = Number(/\((\d)\s*[x×]/i.exec(k.name)?.[1] ?? 1) || 1;
          if (r) notes.push(`${cleanName(k.name)} is its ${role} action: ${hits > 1 ? `${hits} hits of ${r.dice} (about ${Math.round(hits * r.average)} in all)` : `${r.dice} (average ${r.average})`}, for the table's ${target}; its other effects are as they were.`);
          const name = k.name.replace(/^[•*\s]+/, "");
          const text = r?.text ?? k.text;
          // "One that allows them to move … and deals a small amount of damage" (GMG printed 40).
          return { name, text: role === "small" && !/\bmove\b/i.test(text) ? `Move ${input.speed.trim() || "6"}, then ${text}` : text };
        });
    const smallKept = fitted("small", r.small);
    const bigKept = fitted("big", r.big);
    if (smallKept.length) abilities.push(...smallKept);
    else abilities.push({ name: input.smallName.trim() || "Move & Strike", text: `Move ${input.speed.trim() || "6"}, then attack for ${small.text}.` });
    if (bigKept.length) abilities.push(...bigKept);
    else abilities.push({ name: input.bigName.trim() || "Big Attack", text: `${reach}${big.text}.` });
    if (input.ability) abilities.push({ name: input.ability.name, text: input.ability.text });
    // A legendary monster already chooses one action after each hero's turn, so "Choose 1" headings and bullets go.
    abilities.push(...kept.filter((k) => k.role !== "small" && k.role !== "big" && k.text.trim()).map(({ name, text }) => ({ name: name.replace(/^[•*\s]+/, ""), text })));
    if (input.breatheIn) abilities.push({ ...BREATHE_IN });
    if (input.bloodied.trim()) abilities.push({ name: "Bloodied", text: input.bloodied.trim() });
    if (input.lastStand.trim()) abilities.push({ name: "Last Stand", text: input.lastStand.trim() });
    notes.push(`Legendary Monster Builder (GMG p.40), average party level ${hero}: ${hp[0]} HP per hero (${hp[1]} per hero at the Last Stand), Save DC ${r.saveDc}, small attack about ${r.small} damage (${small.text}, average ${small.average}), big attack about ${r.big} (${big.text}, average ${big.average}).`);
    notes.push("After each hero's turn it takes one of its actions (alternating is recommended).");
    return {
      monster: { ...base, level: String(hero), minion: false, armor: input.armor, legendary: "Legendary", hpPerHero: hp[0], lastStandHpPerHero: hp[1], abilities, notes: withBase(input, notes) },
      notes,
      warnings,
    };
  }

  const level = BUILDER_LEVELS.includes(input.level) ? input.level : "1";
  const levelRow = builderRow(level);

  if (input.kind === "minion") {
    // "Each minion attacks with a single damage die, cannot crit, misses on a roll of 1" (GMG printed 6).
    const target = levelRow.damage[0];
    const sides = input.die === "book" ? (DIE_GUIDE.reduce((best, g) => (Math.abs((g.sides + 1) / 2 - target) < Math.abs((best.sides + 1) / 2 - target) ? g : best)).sides) : input.die;
    abilities.push({ name: input.attackName.trim() || "Attack", text: `${reach}1d${sides}. Can't crit.` });
    if (input.ability) abilities.push({ name: input.ability.name, text: input.ability.text });
    abilities.push(...kept.map(({ name, text }) => ({ name, text })));
    notes.push(`Minion built from the level ${level} row (GMG p.26): no HP (any damage kills it), one d${sides} (average ${(sides + 1) / 2}; the table's damage for one attack is ${target}), Save DC ${levelRow.saveDc}. Minions can't crit, miss on a 1 and ignore dis/advantage (GMG p.6).`);
    return { monster: { ...base, level, minion: true, armor: input.armor, abilities, notes: withBase(input, notes) }, notes, warnings };
  }

  let hpLevel = input.hpLevel && BUILDER_LEVELS.includes(input.hpLevel) ? input.hpLevel : level;
  let damageLevel = input.damageLevel && BUILDER_LEVELS.includes(input.damageLevel) ? input.damageLevel : level;
  // Abilities kept from the monster it's built from count as its ability.
  const noAbility = !input.ability && !kept.some((k) => k.text.trim());
  if (noAbility) {
    // "For monsters with no ability, increase the HP or damage 1 step."
    if (input.noAbilityBoost === "hp") hpLevel = stepUp(hpLevel);
    else damageLevel = stepUp(damageLevel);
  }
  const hpRow = builderRow(hpLevel);
  const dmgRow = builderRow(damageLevel);
  const hp = hpRow.hp[input.armor];
  if (hp === undefined) warnings.push(`The table has no ${input.armor} armor HP at level ${hpLevel}: unarmored HP used.`);
  if (hpRow.notRecommended.includes(input.armor) || (input.armor === "medium" && BUILDER_LEVELS.indexOf(level) < BUILDER_LEVELS.indexOf("3")) || (input.armor === "heavy" && BUILDER_LEVELS.indexOf(level) < BUILDER_LEVELS.indexOf("8")))
    warnings.push("Not recommended to introduce Medium Armor before level 3, or Heavy Armor before level 8 (GMG p.26).");
  let attacks = input.attacks;
  while (attacks > 1 && dmgRow.damage[attacks - 1] === undefined) attacks = (attacks - 1) as 1 | 2;
  if (attacks !== input.attacks) warnings.push(`Level ${damageLevel} damage has no column for ${input.attacks} attacks: ${attacks} used.`);
  const perAttack = dmgRow.damage[attacks - 1] ?? dmgRow.damage[0];
  const bookDice = (dmgRow.dice[attacks - 1] ?? dmgRow.dice[0]).split(" or ")[0]?.trim() ?? "1d8";
  const dice = input.die === "book" ? { text: bookDice, average: diceAverage(bookDice) } : diceFor(perAttack, input.die);
  const repeat = attacks > 1 ? ` (${attacks}×)` : "";
  abilities.push({ name: `${input.attackName.trim() || "Attack"}${repeat}`, text: `${reach}${dice.text}.${dmgRow.canCrit ? "" : " Can't crit."}` });
  if (input.ability) abilities.push({ name: input.ability.name, text: input.ability.text });
  abilities.push(...kept.map(({ name, text }) => ({ name, text })));
  notes.push(
    `Monster Builder (GMG p.26), level ${level}${hpLevel !== level || damageLevel !== level ? ` (HP of level ${hpLevel}, damage of level ${damageLevel})` : ""}: ${hp ?? hpRow.hp.none} HP, ${attacks > 1 ? `${attacks} attacks of about ${perAttack} damage each (${dice.text}, average ${dice.average})` : `one attack of about ${perAttack} damage (${dice.text}, average ${dice.average})`}, Save DC ${levelRow.saveDc}, about CR ${levelRow.cr}.`,
  );
  if (noAbility) notes.push(`No special ability, so its ${input.noAbilityBoost === "hp" ? "HP" : "damage"} is one step higher (GMG p.26).`);
  return { monster: { ...base, level, minion: false, hp: hp ?? hpRow.hp.none, armor: input.armor, abilities, notes: withBase(input, notes) }, notes, warnings };
}

/** An ability name without the list bullet and repeat: "• Claws (2x)" → "Claws". */
export function cleanName(name: string): string {
  return name.replace(/^[•*\s]+/, "").replace(/\s*\([^)]*\d\s*[x×][^)]*\)\s*$/i, "").trim();
}

/** Has dice to roll: an attack the builder's own attacks can replace. */
const hasDice = (text: string) => /\b\d*d(4|6|8|10|12|20)\b/i.test(text);

export interface StartingPoint {
  input: Partial<BuildInput>;
  /** The monster's abilities, each marked as kept unless the builder's attacks replace it. */
  abilities: { name: string; text: string; keep: boolean; attack: boolean; role?: KeepRole | undefined }[];
}

/**
 * The wizard's answers taken from one of the GM's monsters, to rebuild it at another level or as a different kind
 * (user request 2026-12-11: "load up the yeti and make it legendary"). Its abilities with dice are offered for
 * replacement by the builder's attacks; the rest are kept. Bloodied and Last Stand fill the legendary boxes.
 */
export function startFrom(m: Monster): StartingPoint {
  const isLeg = !!m.legendary;
  const level = isLeg ? String(Math.max(1, Math.min(20, Number.parseInt(m.level, 10) || 1))) : BUILDER_LEVELS.includes(m.level) ? m.level : "1";
  const abilities: StartingPoint["abilities"] = [];
  let bloodied = "";
  let lastStand = "";
  for (const a of m.abilities) {
    const n = cleanName(a.name);
    if (/^bloodied$/i.test(n)) bloodied = a.text;
    else if (/^last stand\b/i.test(n)) lastStand = a.text;
    else abilities.push({ name: a.name, text: a.text, attack: hasDice(a.text), keep: !hasDice(a.text) });
  }
  // The builder's attack takes its name from a plain attack (Claws), not an area or limited-use one (a breath).
  const firstAttack = abilities.find((a) => a.attack && !/\b(cone|line|blast|aura|burst|\d+ uses?)\b/i.test(a.text)) ?? abilities.find((a) => a.attack);
  const repeat = firstAttack ? /\((\d)\s*[x×]/i.exec(firstAttack.name) : null;
  const reach = firstAttack ? /^\((?:[^)]*?\b)?((?:Reach|Range) \d+)/i.exec(firstAttack.text) : null;
  const attacks = Math.max(1, Math.min(3, Number(repeat?.[1] ?? 1))) as 1 | 2 | 3;
  return {
    input: {
      kind: isLeg ? "legendary" : m.minion ? "minion" : "monster",
      name: m.name,
      size: m.size ?? "medium",
      type: m.type ?? "",
      speed: m.speed ?? "6",
      armor: m.armor,
      level,
      hpLevel: level,
      damageLevel: level,
      attacks,
      ...(firstAttack ? { attackName: cleanName(firstAttack.name), bigName: cleanName(firstAttack.name) } : {}),
      reach: reach?.[1] ?? "Reach 1",
      bloodied,
      lastStand,
      basedOn: m.name,
      ...(m.saves ? { saves: m.saves } : {}),
      ...(m.notes ? { baseNotes: m.notes } : {}),
      ...(m.group ? { group: m.group } : {}),
    },
    abilities,
  };
}

/** The kept abilities, dropping list headings ("Choose 1") left with nothing under them. */
export function keptAbilities(list: StartingPoint["abilities"], legendary = false): KeptAbility[] {
  const out: KeptAbility[] = [];
  // On a legendary monster a kept attack can become its small or big action (moved out of any "Choose 1" list).
  const roleOf = (a: StartingPoint["abilities"][number]) => (legendary && a.attack ? (a.role ?? "asis") : "asis");
  const listed = (a: StartingPoint["abilities"][number] | undefined) => !!a?.keep && roleOf(a) === "asis";
  list.forEach((a, i) => {
    if (!a.keep) return;
    if (!a.text.trim()) {
      // A heading: keep it only if a bulleted ability under it stays listed under it.
      for (let j = i + 1; j < list.length && /^\s*[•*]/.test(list[j]?.name ?? ""); j++) if (listed(list[j])) return void out.push({ name: a.name, text: a.text });
      return;
    }
    const role = roleOf(a);
    out.push(role === "asis" ? { name: a.name, text: a.text } : { name: a.name, text: a.text, role });
  });
  return out;
}
