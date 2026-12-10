// Dice written in monster ability text ("Bite 2d6+2.", "(3×) 1d4+1") turned into rolls.
// Pure: finds dice in text, guesses whether each one is an attack, and rolls with the
// dice engine (rules/dice.ts). The GM can change the guesses before rolling.
import { resolveAttack, rollAttackDice, rollPlain, type AttackInput, type AttackResult, type RolledDie, type Rng } from "./dice";
import { diceText, type DiceSpec } from "./formula";

export interface DiceMention {
  /** Where it is in the text. */
  start: number;
  end: number;
  /** As printed: "2d6+2". */
  text: string;
  spec: DiceSpec;
  /** "(3×) 1d4": rolled 3 times. */
  repeat: number;
  /** Looks like an attack's damage (rolled with miss and crit), not a flat effect. */
  attack: boolean;
  canMiss: boolean;
  canCrit: boolean;
  vicious: boolean;
}

export type TextPart = string | DiceMention;

// 2d6+2, 1d8 + 3, d6, 1d10−2. Not "d8s" ("roll d8s instead of d6s").
const DICE = /(?<![\w/])(\d{0,2})d(\d{1,3})(?:\s*([+\-−–])\s*(\d{1,3})(?![\dd]))?(?![\w])/g;
// Damage that isn't an attack roll.
const EFFECT_BEFORE = /\b(suffers?|takes?|deals?|dealing|loses?|regains?|heals?|fall damage|rolls?|reduce|size|save or|instead|summons?)\b[^.]{0,40}$/i;
// "attacks for 1d6+6", "strike them for 2d8", "bite them: 1d10+30", and a Bloodied boost to its attacks: "damage increases to 2d8+2".
const ATTACK_BEFORE = /\b(attacks?|strikes?|bites?)\b[^.]{0,30}(\bfor|:)\s*$|\bdamage (?:increases|becomes) to\s*$/i;
// Area attacks can't miss or crit (Core Rules 3.2 PDF 6, printed 10: "AoE"). Cones and Lines are
// areas (Core Rules 3.2 PDF 28, printed 55, "Measuring AoEs"). Rolled as plain dice.
const AREA = /\bAoE\b|\barea\b|\d+\s*[x×]\s*\d+\b(?!\))|\b(?:cone|line)\s*\d/i;
// Damage that hits everyone around rather than one target is an area too: on-death bursts
// ("On death, (Reach 1) 2d8"), "2d8 to all enemies within Reach 2", "4d6 to ALL in Reach 1",
// "2d20 damage to any enemies within Reach 2", "(Reach 2) 3d6 damage to allies", "1d6 damage to
// any creature she walks over".
const ON_DEATH = /\b(?:on|upon) death\b/i;
const ALL_TARGETS = /\bto (?:all|each|every(?:one)?)\b|\ball (?:enemies|heroes|creatures|others|adjacent)\b|\beveryone\b|\b(?:you )?(?:move|moved|pass) through\b|\bin your path\b|\bwalks? over\b|\bto any (?:enemies|creatures|heroes)\b|\bdamage to (?:enemies|allies|creatures|others|heroes)\b/i;
// "this attack can crit" on an area ability: it still can't miss, but it can crit.
const CAN_CRIT = /\bcan crit\b/i;
// Not a condition ("Can't miss if a rat is next to your target": the GM decides, and can untick it).
const NO_CRIT = /(?:can['’]t crit|cannot crit|doesn['’]t crit)(?!\s+(?:if|vs\.?|against|when|while)\b)/i;
const NO_MISS = /(?:can['’]t miss|cannot miss|doesn['’]t miss|never miss|auto(?:matically)? hits?)(?!\s+(?:if|vs\.?|against|when|while)\b)/i;
// What happens after a hit, and "your attacks can't miss" (a state, e.g. while Latched On), are
// about later attacks: Stirge "1d4+2. Can't crit. On hit, Latched On: Riding; your attacks can't
// miss". Only that sentence: Zombie "1d4+2. On damage, Grapple (escape DC 10). Can't crit." still can't crit.
const AFTER_HIT = /\bOn (?:hit|damage|crit)\b[^.]*\.?|\b(?:your|its|their) attacks (?:can['’]t|cannot) miss\b/gi;
// A save the target makes against the effect ("half on save", "DEX save or Prone") makes the
// damage plain; a save for something else doesn't: "(Req: DC 12 WIL save to Interpose)",
// "save to escape", "WIL save required to Help".
const SAVE_AGAINST = /\bsave\b(?!\s+(?:to (?:help|interpose|target|escape)|required)\b)/i;
// Dice that count something other than damage: "move a target 1d10 spaces", "1d8 spiderling minions".
const NOT_DAMAGE_AFTER = /^\s*(?:spaces?\b|squares?\b|feet\b|ft\b|rounds?\b|turns?\b|minutes?\b|hours?\b|days?\b|times\b|targets?\b|actions?\b|per space\b|(?:[\w'’-]+\s+){0,2}minions?\b)/i;

/** Repeat count in a parenthesised list: "(2×)", "(2x, Reach 2)", "(Reach 2, 3×)". Not an area size like "(Line 3×6)". */
function repeatIn(s: string): number | undefined {
  let found: number | undefined;
  for (const g of s.matchAll(/\(([^()]*)\)/g)) {
    for (const item of (g[1] ?? "").split(/[,;]/)) {
      const m = /^\s*(\d{1,2})\s*[x×]\s*$/i.exec(item);
      if (m) found = Number(m[1]);
    }
  }
  return found;
}

/** `name` is the ability's name, which can carry the repeat ("Claws (2×)", "Slam (2x, Reach 2)") or an area ("Breath (Cone 5)"). */
export function findDice(text: string, name = ""): DiceMention[] {
  const out: DiceMention[] = [];
  const nameRepeat = repeatIn(name) ?? 1;
  const nameArea = AREA.test(name) || /^[•*\s]*(?:on|upon) death\b/i.test(name);
  let prevEnd = 0;
  for (const m of text.matchAll(DICE)) {
    const start = m.index;
    const sides = Number(m[2]);
    const count = m[1] ? Number(m[1]) : 1;
    // d44 / d66 / d88: two dice read as tens and ones (no Primary Die).
    const tens = !m[1] && [44, 66, 88].includes(sides);
    if (!sides || !count || (sides > 100 && !tens)) continue;
    const before = text.slice(0, start);
    const after = text.slice(start + m[0].length);
    // A minion's die size, not a roll, so no button: "10 tiny d4 minions", "(size:d6)",
    // "(size: d4; …)", "summon 1 blood bat minion (d10)", "1 wolf minion (d10, speed 10)".
    const bare = !m[1] && !tens;
    if (bare && (/^\)?\s*(?:[\w'’-]+\s+)?minions?\b/i.test(after) || /\bsize\s*:?\s*$/i.test(before) || (/\(\s*$/.test(before) && /^\s*[),;]/.test(after) && /\bminions?\b/i.test(before.slice(-60))))) continue;
    const sign = m[3] === "+" ? 1 : -1;
    const flat = m[4] ? sign * Number(m[4]) : 0;
    // The sentence it's in, and the bit just after it, for "Can't crit" / "Vicious".
    const dot = before.lastIndexOf(". ");
    const or = before.lastIndexOf("OR:");
    const sentenceStart = Math.max(dot < 0 ? 0 : dot + 1, or < 0 ? 0 : or + 3);
    // "Can't crit" / "Vicious" apply to the whole option, up to the next "OR:" or the next dice.
    const sentenceEnd = after.search(/OR:|\d*d\d|$/);
    const sentence = text.slice(sentenceStart, start + m[0].length + Math.max(0, sentenceEnd));
    const lead = before.slice(sentenceStart);
    // The rest of this sentence after the dice.
    const rest = after.slice(0, Math.max(0, after.search(/\.\s|\.$|OR:|$/)));
    // A repeat before the dice (since the previous dice in this sentence), or in the name for the ability's first dice.
    const repeat = repeatIn(before.slice(Math.max(sentenceStart, prevEnd))) ?? (out.length === 0 ? nameRepeat : 1);
    prevEnd = start + m[0].length;
    // Damage with a save after it ("2d20+10 damage, half on STR save") isn't an attack roll.
    // Same sentence only: "Bite 2d6. On damage, DC 12 STR save or Prone." is still an attack.
    const saveAfter = SAVE_AGAINST.test(rest);
    // Bonus dice added to another roll ("+1d10 damage", "+1d20 if beyond Reach 8") and counts
    // ("1d10 spaces", "1d8 spiderling minions") aren't rolled to hit.
    const bonus = /\+\s*$/.test(before);
    const notDamage = NOT_DAMAGE_AFTER.test(after);
    const area = nameArea || AREA.test(lead) || ON_DEATH.test(lead) || ALL_TARGETS.test(lead) || ALL_TARGETS.test(rest);
    // An attack's damage comes first in its sentence, after only a range/reach/target note:
    // "(Range 8) 1d6+2", "(Reach 2, 3×) 2d6", or straight after the ability name.
    const leadClean = lead.replace(/\([^)]*\)/g, "").replace(/[•*:,\s]/g, "");
    // "Deal 1d4+20 damage to up to 2 targets along the path. On hit, Prone." (Titan of the Deep
    // Woods, GMG PDF 26): "On hit" right after means it's rolled to hit.
    const onHitNext = /^[^.]*\.\s*On hit\b/i.test(after);
    let attack = !tens && !saveAfter && !bonus && !notDamage && !area && (ATTACK_BEFORE.test(lead) || onHitNext || (!EFFECT_BEFORE.test(lead) && leadClean.length <= 30));
    const own = sentence.replace(AFTER_HIT, "");
    let canMiss = attack && !NO_MISS.test(own);
    let canCrit = attack && !NO_CRIT.test(own);
    // An area that says it can crit: rolled for a crit, but it still can't miss.
    if (area && !tens && !saveAfter && !bonus && CAN_CRIT.test(sentence)) {
      attack = true;
      canMiss = false;
      canCrit = true;
    }
    out.push({
      start,
      end: start + m[0].length,
      text: m[0],
      spec: { groups: [tens ? { count: 1, sides: sides / 11, tens: true } : { count, sides, tens: false }], flat },
      repeat: Math.max(1, Math.min(10, repeat)),
      attack,
      canMiss,
      canCrit,
      vicious: /\bvicious\b/i.test(sentence),
    });
  }
  return out;
}

/**
 * Rules in a monster's text that change its own attack rolls: "Your attacks miss on 8",
 * "Ettins miss on 5 or less", "Crits on 5+ vs Grappled creatures". The dice engine doesn't
 * apply them (the GM does); the roll dialog shows them as a reminder. Rules for attacks
 * against the monster ("Attackers … miss on 2 or less") aren't included.
 */
export function ownRollRules(abilities: { name: string; text: string }[]): string[] {
  const out: string[] = [];
  for (const a of abilities) {
    for (const s of a.text.split(/(?<=[.!])\s+/)) {
      if (/\battack(?:er)?s?\s+(?:against|vs)\b|^\s*attackers\b/i.test(s)) continue;
      if (/^\s*(?:(?:your|its|their|[A-Z][\w'’-]*s)\s+)?(?:attacks\s+)?(?:miss|crit)(?:es|s)?\s+on\s+\d/i.test(s)) out.push(`${a.name.replace(/^[•\s]+/, "")}: ${s.trim()}`);
    }
  }
  return out;
}

/** The text cut into plain pieces and dice. */
export function splitDice(text: string, name = ""): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const d of findDice(text, name)) {
    if (d.start > at) parts.push(text.slice(at, d.start));
    parts.push(d);
    at = d.end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}

export interface MonsterRollInput {
  spec: DiceSpec;
  times: number;
  attack: boolean;
  canMiss: boolean;
  canCrit: boolean;
  vicious: boolean;
  /** Net advantage: + advantage, − disadvantage. */
  advantage: number;
}

export interface MonsterRollOne {
  dice: RolledDie[];
  total: number;
  miss: boolean;
  crit: boolean;
  explosions: number;
}

export function rollMonster(input: MonsterRollInput, rng: Rng): MonsterRollOne[] {
  const out: MonsterRollOne[] = [];
  // d44 / d66 / d88: the leftmost die is the tens, the next the ones; with advantage "Roll 1
  // extra, drop the lowest as usual" (GMG PDF 14, printed 26). They never miss or crit. (Not
  // rollPlain, which would add the two dice up.)
  const tens = input.spec.groups[0]?.tens === true;
  for (let i = 0; i < Math.max(1, input.times); i++) {
    if (tens) {
      const a: AttackInput = { dice: input.spec, advantage: input.advantage, canMiss: false, canCrit: false, vicious: false };
      const r: AttackResult = resolveAttack(rollAttackDice(a, rng), a, rng);
      out.push({ dice: r.dice, total: r.total, miss: false, crit: false, explosions: 0 });
      continue;
    }
    if (!input.attack) {
      const { dice, total } = rollPlain(input.spec, rng);
      out.push({ dice, total, miss: false, crit: false, explosions: 0 });
      continue;
    }
    const a: AttackInput = { dice: input.spec, advantage: input.advantage, canMiss: input.canMiss, canCrit: input.canCrit, vicious: input.vicious };
    const r: AttackResult = resolveAttack(rollAttackDice(a, rng), a, rng);
    out.push({ dice: r.dice, total: r.total, miss: r.miss, crit: r.crit, explosions: r.explosions });
  }
  return out;
}

const dieText = (d: RolledDie) => `${d.value}${d.kept ? "" : "✗"}${d.primary ? "★" : ""}${d.role === "explosion" ? "💥" : d.role === "vicious" ? "(vicious)" : ""}`;

/** Plain-language result for the roll log: a summary, one line per roll, and the total of all hits. */
export function describeMonsterRoll(input: MonsterRollInput, results: MonsterRollOne[]): { summary: string; detail: string[]; total: number; crit: boolean; miss: boolean } {
  const formula = diceText(input.spec);
  const total = results.reduce((s, r) => s + r.total, 0);
  const note = (r: MonsterRollOne) => (r.miss ? " (miss)" : r.crit ? ` (crit${r.explosions > 1 ? ` ×${r.explosions}` : ""})` : "");
  const detail: string[] = [];
  if (input.advantage) detail.push(input.advantage > 0 ? `Advantage ${input.advantage}` : `Disadvantage ${-input.advantage}`);
  if (!input.attack) detail.push("Rolled as plain dice (no miss or crit)");
  results.forEach((r, i) => {
    const flat = input.spec.flat ? ` ${input.spec.flat > 0 ? "+" : ""}${input.spec.flat}` : "";
    detail.push(`${results.length > 1 ? `#${i + 1}: ` : ""}${r.dice.map(dieText).join(" ")}${r.miss ? "" : flat} = ${r.total}${note(r)}`);
  });
  const summary = results.length > 1 ? `${results.length}× ${formula} → ${results.map((r) => `${r.total}${r.miss ? " miss" : r.crit ? " crit" : ""}`).join(", ")} (total ${total})` : `${formula} → ${total}${note(results[0] ?? { miss: false, crit: false, explosions: 0, dice: [], total: 0 })}`;
  return { summary, detail, total, crit: results.some((r) => r.crit), miss: results.every((r) => r.miss) };
}

/**
 * Minions attacking one target (GMG PDF 4, printed 6): each rolls a single damage die, can't
 * crit, misses on a 1 and ignores advantage; several minions on one target roll together and
 * add up their dice, ignoring 1s. A flat bonus in the text is added once per hit.
 */
export function rollMinions(spec: DiceSpec, minions: number, rng: Rng): { dice: RolledDie[]; hits: number; total: number } {
  const sides = spec.groups[0]?.sides ?? 0;
  const dice: RolledDie[] = Array.from({ length: Math.max(1, minions) }, () => {
    const value = rng(sides);
    return { sides, value, role: "base" as const, kept: value !== 1 };
  });
  const hits = dice.filter((d) => d.kept).length;
  return { dice, hits, total: dice.filter((d) => d.kept).reduce((s, d) => s + d.value, 0) + hits * spec.flat };
}

export function describeMinionRoll(spec: DiceSpec, r: { dice: RolledDie[]; hits: number; total: number }): { summary: string; detail: string[]; total: number; crit: boolean; miss: boolean } {
  const n = r.dice.length;
  const die = `d${spec.groups[0]?.sides ?? "?"}`;
  const detail = [`${n} minion${n === 1 ? "" : "s"}, ${die} each (1s miss): ${r.dice.map((d) => `${d.value}${d.kept ? "" : "✗"}`).join(" ")}`];
  if (spec.flat && r.hits) detail.push(`+${spec.flat} per hit × ${r.hits}`);
  return { summary: `${n}×${die} minions → ${r.total}${r.hits === 0 ? " (all miss)" : ""}`, detail, total: r.total, crit: false, miss: r.hits === 0 };
}

/** How a Bloodied ability changes the monster's damage dice: new die sides, or a whole new roll. */
export type BloodiedDice = { sides: number } | { spec: DiceSpec; text: string };

const BLOODIED_SIDES = /\bdamage (?:increases|becomes) to d(\d{1,2})s\b/i;
const BLOODIED_SPEC = /\bdamage (?:increases|becomes) to (\d{1,2})d(\d{1,2})(?:\s*([+\-−–])\s*(\d{1,3}))?(?![\dd])/i;

/**
 * A Bloodied ability that changes the monster's own damage dice (v0.8.12): "Krogg's damage
 * increases to d8s" (GMG 3.0, PDF 8, printed 14) and "Krogg's damage increases to 2d8+2"
 * (Monsters & More v0.1, PDF 4, printed 7). Other Bloodied abilities add something new and are
 * left alone.
 */
export function bloodiedDice(abilities: { name: string; text: string }[]): BloodiedDice | undefined {
  const a = abilities.find((x) => /\bbloodied\b/i.test(x.name));
  if (!a) return undefined;
  const sides = BLOODIED_SIDES.exec(a.text);
  if (sides) return { sides: Number(sides[1]) };
  const m = BLOODIED_SPEC.exec(a.text);
  if (!m) return undefined;
  const flat = m[4] ? (m[3] === "+" ? 1 : -1) * Number(m[4]) : 0;
  return { spec: { groups: [{ count: Number(m[1]), sides: Number(m[2]), tens: false }], flat }, text: diceText({ groups: [{ count: Number(m[1]), sides: Number(m[2]), tens: false }], flat }) };
}

/** A damage roll as it is while Bloodied; d44/d66/d88 and dice that aren't damage stay as printed. */
export function withBloodied(d: DiceMention, change: BloodiedDice): DiceMention {
  const g = d.spec.groups[0];
  if (!g || g.tens) return d;
  if ("spec" in change) return { ...d, spec: change.spec, text: change.text };
  const spec: DiceSpec = { ...d.spec, groups: d.spec.groups.map((x) => ({ ...x, sides: change.sides })) };
  return { ...d, spec, text: diceText(spec) };
}

/**
 * Ability text without the book's minion marker: a minion's attack ends in "*" ("Stab. 1d6.*"),
 * which the book explains as "*follows minion rules" (GMG 3.0, PDF 16, printed 30).
 */
export function withoutMinionMark(text: string, minion: boolean): string {
  return minion ? text.replace(/(?<=[\w.)])\*+\s*$/, "") : text;
}

/** How a stat block line is shown (Lab, user request 2026-12-10). */
export interface AbilityLine {
  name: string;
  text: string;
  /** lead: "Actions. After each hero's turn, choose one:" (the section is already called Actions, so no name);
   * option: one of the choices under it, written "• Manglemaul" in the book text; ability: anything else. */
  kind: "lead" | "option" | "ability";
  /** A Bloodied or Last Stand ability, highlighted while it is in effect. */
  phase?: "bloodied" | "last-stand";
}

const OPTION_MARK = /^\s*[•·◦*–-]\s*/;

/**
 * A monster's abilities ready to show: book bullets become indented options, an "Actions" lead loses its name, and the
 * Last Stand note from the monster's numbers is added only when no ability already describes its Last Stand.
 */
export function abilityLines(m: { abilities: { name: string; text: string }[]; lastStandHp?: number | undefined; lastStandHpPerHero?: number | undefined }): AbilityLine[] {
  const lines: AbilityLine[] = m.abilities.map((a) => {
    const option = OPTION_MARK.test(a.name) || (!a.name && OPTION_MARK.test(a.text));
    const name = a.name.replace(OPTION_MARK, "");
    const text = a.name ? a.text : a.text.replace(OPTION_MARK, "");
    const kind = option ? "option" : /^(?:actions?|choose (?:1|one)\b.*)$/i.test(name.trim()) ? "lead" : "ability";
    const phase = /\blast stand\b/i.test(name) ? "last-stand" : /\bbloodied\b/i.test(name) ? "bloodied" : undefined;
    return { name: kind === "lead" && /^actions?$/i.test(name.trim()) ? "" : name, text, kind, ...(phase ? { phase } : {}) };
  });
  if (!lines.some((l) => l.phase === "last-stand")) {
    if (m.lastStandHpPerHero !== undefined) lines.push({ name: "Last Stand", text: `Regains ${m.lastStandHpPerHero} HP per hero.`, kind: "ability", phase: "last-stand" });
    else if (m.lastStandHp !== undefined) lines.push({ name: "Last Stand", text: `At 0 HP it is dying, and dies after ${m.lastStandHp} more damage.`, kind: "ability", phase: "last-stand" });
  }
  return lines;
}
