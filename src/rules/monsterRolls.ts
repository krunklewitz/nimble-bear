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
const REPEAT = /\((\d{1,2})\s*[x×]\)\s*$/i;
// Damage that isn't an attack roll.
const EFFECT_BEFORE = /\b(suffers?|takes?|deals?|loses?|regains?|heals?|fall damage|rolls?|reduce|size|save or|instead)\b[^.]{0,40}$/i;
// "attacks for 1d6+6", "strike them for 2d8", "bite them: 1d10+30", and a Bloodied boost to its attacks: "damage increases to 2d8+2".
const ATTACK_BEFORE = /\b(attacks?|strikes?|bites?)\b[^.]{0,30}(\bfor|:)\s*$|\bdamage (?:increases|becomes) to\s*$/i;
// Area attacks can't miss or crit (Core p.14): rolled as plain dice.
const AREA = /\bAoE\b|\barea\b|\d+\s*[x×]\s*\d+\b(?!\))/i;
const NO_CRIT = /can['’]t crit|cannot crit|doesn['’]t crit/i;
const NO_MISS = /can['’]t miss|cannot miss|doesn['’]t miss|never miss|auto(?:matically)? hits?/i;

/** `name` is the ability's name, which can carry the repeat: "Claws (2×)". */
export function findDice(text: string, name = ""): DiceMention[] {
  const out: DiceMention[] = [];
  const nameRepeat = Number(/\((\d{1,2})\s*[x×]\)/i.exec(name)?.[1] ?? 1);
  for (const m of text.matchAll(DICE)) {
    const start = m.index;
    const sides = Number(m[2]);
    const count = m[1] ? Number(m[1]) : 1;
    // d44 / d66 / d88: two dice read as tens and ones (no Primary Die).
    const tens = !m[1] && [44, 66, 88].includes(sides);
    if (!sides || !count || (sides > 100 && !tens)) continue;
    const sign = m[3] === "+" ? 1 : -1;
    const flat = m[4] ? sign * Number(m[4]) : 0;
    const before = text.slice(0, start);
    // The sentence it's in, and the bit just after it, for "Can't crit" / "Vicious".
    const dot = before.lastIndexOf(". ");
    const or = before.lastIndexOf("OR:");
    const sentenceStart = Math.max(dot < 0 ? 0 : dot + 1, or < 0 ? 0 : or + 3);
    const after = text.slice(start + m[0].length);
    // "Can't crit" / "Vicious" apply to the whole option, up to the next "OR:" or the next dice.
    const sentenceEnd = after.search(/OR:|\d*d\d|$/);
    const sentence = text.slice(sentenceStart, start + m[0].length + Math.max(0, sentenceEnd));
    const lead = before.slice(sentenceStart);
    // "(2×)" just before the dice, or in the name for the ability's first dice.
    const repeat = Number(REPEAT.exec(lead)?.[1] ?? (out.length === 0 ? nameRepeat : 1));
    // A minion's die size ("10 tiny d4 minions", "a d4 minion"), not a roll.
    const minionSize = /^\)?\s*minions?\b/i.test(after);
    // Damage with a save after it ("2d20+10 damage, half on STR save") isn't an attack roll.
    // Same sentence only: "Bite 2d6. On damage, DC 12 STR save or Prone." is still an attack.
    const saveAfter = /\bsave\b/i.test(after.slice(0, Math.max(0, after.search(/\.\s|\.$|OR:|$/))));
    // An attack's damage comes first in its sentence, after only a range/reach/target note:
    // "(Range 8) 1d6+2", "(Reach 2, 3×) 2d6", or straight after the ability name.
    const leadClean = lead.replace(/\([^)]*\)/g, "").replace(/[•*:,\s]/g, "");
    const attack = !tens && !minionSize && !saveAfter && !AREA.test(lead) && (ATTACK_BEFORE.test(lead) || (!EFFECT_BEFORE.test(lead) && leadClean.length <= 30));
    out.push({
      start,
      end: start + m[0].length,
      text: m[0],
      spec: { groups: [tens ? { count: 1, sides: sides / 11, tens: true } : { count, sides, tens: false }], flat },
      repeat: Math.max(1, Math.min(10, repeat)),
      attack,
      canMiss: attack && !NO_MISS.test(sentence),
      canCrit: attack && !NO_CRIT.test(sentence),
      vicious: /\bvicious\b/i.test(sentence),
    });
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
  for (let i = 0; i < Math.max(1, input.times); i++) {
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
