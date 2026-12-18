// What a Play card costs, as the bubbles at its foot (user request 2026-12-17: every card says its cost there, button or
// not, the same way for every class). Taken from what the sheet charges: the card's abilities and the bonuses ticked in the
// dialog box. Where the sheet charges nothing itself, the cost the rules text prints first ("(1 Action)", "(1+ Mana)") is used.
import type { RollOptionDefT } from "../data/schema";
import type { ActiveFeature, Sheet, SheetAction } from "../rules/derive";
import { flatValue, optionUses } from "./rolls";

export type CostChip =
  | { kind: "actions" | "mana" | "resource" | "needs" | "hurt" | "limit"; text: string; title: string }
  | { kind: "uses"; used: number; max: number; per: string; label?: string | undefined };

type TextChip = Exclude<CostChip, { kind: "uses" }>;
type UsesChip = Extract<CostChip, { kind: "uses" }>;

/** "1 action", "2 actions", or "free" for 0. */
export const actionsText = (n: number) => (n === 0 ? "free" : `${n} action${n === 1 ? "" : "s"}`);
const ACTIONS_TITLE = "What it costs on your turn";
const ORDER: CostChip["kind"][] = ["actions", "mana", "resource", "needs", "hurt", "limit", "uses"];

const resourceName = (sheet: Sheet, id: string) => (id === "hit-dice" ? "Hit Dice" : (sheet.resources.find((r) => r.def.id === id)?.def.name ?? id));
/** "1 Fury Die", "1 Burst of Speed", "1 Healing Salve": a currency's name when it's one of them. */
export function oneOf(name: string): string {
  if (/ Dice$/.test(name)) return name.replace(/ Dice$/, " Die");
  if (/^\w+s of /.test(name)) return name.replace(/s of /, " of ");
  return /[^s]s$/.test(name) ? name.slice(0, -1) : name;
}
const counted = (n: number | string, name: string) => `${n} ${n === 1 ? oneOf(name) : name}`;
const isMana = (sheet: Sheet, id: string) => sheet.mana?.def.id === id;

/** The cost the rules text prints before anything else: "(1 Action) (1/encounter) …", "Action: …", "(1+ Mana) …". */
export function printedCost(text: string): { actions?: number; mana?: string; limits: string[]; passive?: boolean } {
  const out: { actions?: number; mana?: string; limits: string[]; passive?: boolean } = { limits: [] };
  const part = (p: string) => {
    let m: RegExpMatchArray | null;
    if ((m = p.match(/^(\d+) Actions?$/))) out.actions ??= Number(m[1]);
    else if (/^Free Reaction$/.test(p)) out.actions ??= 0;
    else if ((m = p.match(/^([−–-]?\d+\+?) Mana$/i))) out.mana ??= (m[1] as string).replace(/^[–-]/, "−");
    else if ((m = p.match(/^((?:\d+|[A-Z]{3})\/(?:Safe Rest|encounter|round|turn))/))) out.limits.push(m[1] as string);
  };
  let rest = text.trimStart();
  for (let i = 0; i < 5; i++) {
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^\(([^)]*)\)[.:]?\s*/))) (m[1] as string).split(/,\s*/).forEach(part);
    else if ((m = rest.match(/^(\d+ Actions?)[.:]\s*/))) part(m[1] as string);
    else if ((m = rest.match(/^Action:\s*/))) out.actions ??= 1;
    else if ((m = rest.match(/^Free Reaction\.\s*/))) out.actions ??= 0;
    else if ((m = rest.match(/^Passive\.\s*/))) out.passive = true;
    else if ((m = rest.match(/^((?:\d+|[A-Z]{3})\/(?:Safe Rest|encounter|round|turn))\.\s*/))) part(m[1] as string);
    else break;
    rest = rest.slice(m[0].length);
  }
  return out;
}

const sort = (chips: CostChip[]) => [...chips].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));

/** One ability's cost: actions, mana, what it spends or needs, Wounds, and its uses. */
export function actionChips(sheet: Sheet, a: SheetAction): CostChip[] {
  const out: CostChip[] = [];
  if (a.actions !== undefined) out.push({ kind: "actions", text: actionsText(a.actions), title: ACTIONS_TITLE });
  else if (a.kind === "reaction" && /\bReaction\b/.test(a.text)) out.push({ kind: "actions", text: "reaction", title: "Used on another creature's turn" });
  else if (a.kind === "free") out.push({ kind: "actions", text: "free", title: ACTIONS_TITLE });
  if (a.manaCost) out.push({ kind: "mana", text: `${a.manaCost} mana`, title: "Mana it costs" });
  if (a.resourceCost && a.resourceCost.amount > 0) {
    const pool = sheet.resources.some((r) => r.pool && r.def.id === a.resourceCost?.id);
    out.push({ kind: "resource", text: pool && a.resourceCost.amount > 1 ? `All your ${resourceName(sheet, a.resourceCost.id)}` : counted(a.resourceCost.amount, resourceName(sheet, a.resourceCost.id)), title: "What it spends" });
  }
  if (a.spendAny) out.push({ kind: "resource", text: `1+ ${resourceName(sheet, a.spendAny.resource)}`, title: "You choose how much to spend" });
  if (a.hitDiceCost) out.push({ kind: "resource", text: `${a.hitDiceCost} Hit ${a.hitDiceCost === 1 ? "Die" : "Dice"}`, title: "Your own Hit Dice it spends" });
  if (a.needs && a.needs.amount > 0) out.push({ kind: "needs", text: `Needs ${counted(a.needs.amount, resourceName(sheet, a.needs.resource))}`, title: "You need this many; they aren't spent" });
  if (a.wounds) out.push({ kind: "hurt", text: `${a.wounds} Wound${a.wounds === 1 ? "" : "s"}`, title: "Wounds you take" });
  if (a.limit) out.push({ kind: "uses", used: a.limit.used, max: a.limit.max, per: a.limit.per });
  return out;
}

/** What a bonus ticked in the dialog box costs. Bonuses that apply by themselves only show their uses. */
function optionChips(sheet: Sheet, o: RollOptionDefT, uses: Record<string, number>, offTurn: boolean): CostChip[] {
  const out: CostChip[] = [];
  if (o.mode === "toggle") {
    if (o.extraActions) out.push({ kind: "actions", text: `+${actionsText(o.extraActions)}`, title: "On top of what the attack costs" });
    if (o.spend) {
      const name = resourceName(sheet, o.spend.resource);
      const n = o.spend.amount === "all" ? 0 : flatValue(sheet, o.spend.amount);
      const amount = o.spend.amount === "all" ? "All your" : `${n}${o.perUnit ? "+" : ""}`;
      out.push({ kind: isMana(sheet, o.spend.resource) ? "mana" : "resource", text: isMana(sheet, o.spend.resource) && o.spend.amount !== "all" ? `${amount} mana` : `${amount} ${n === 1 && !o.perUnit ? oneOf(name) : name}`, title: o.perUnit ? "You choose how much to spend, in the dialog box" : "Spent when you tick it in the dialog box" });
    }
    if (o.hurts?.wounds) out.push({ kind: "hurt", text: `${o.hurts.wounds} Wound${o.hurts.wounds === 1 ? "" : "s"}`, title: "Wounds you take" });
    if (o.hurts?.damage) out.push({ kind: "hurt", text: `${o.hurts.damage} damage to you`, title: "Damage you take" });
  }
  const l = optionUses(sheet, o, uses, offTurn);
  if (l && o.limit) out.push({ kind: "uses", used: l.used, max: l.max, per: o.limit.per, label: o.label });
  return out;
}

const isText = (c: CostChip): c is TextChip => c.kind !== "uses";
const isUses = (c: CostChip): c is UsesChip => c.kind === "uses";

export interface CostCard {
  feature: ActiveFeature;
  /** The abilities with a button on the card. */
  actions: SheetAction[];
  options: RollOptionDefT[];
}

/**
 * A feature card's bubbles. Abilities that cost the same are said once; ones that differ are named. A bonus's cost is
 * added unless an ability already says it (Twist the Blade is one action either way).
 */
export function featureChips(sheet: Sheet, card: CostCard, uses: Record<string, number>, offTurn = false): CostChip[] {
  const acts = card.actions.filter((a) => a.kind !== "passive");
  const perAction = acts.map((a) => ({ a, chips: actionChips(sheet, a) }));
  const key = (chips: CostChip[]) => chips.filter(isText).map((c) => c.text).join();
  const same = perAction.every((x) => key(x.chips) === key(perAction[0]?.chips ?? []));
  const out: CostChip[] = [];
  const has = (text: string) => out.some((c) => isText(c) && c.text === text);
  if (same) {
    for (const c of (perAction[0]?.chips ?? []).filter(isText)) out.push(c);
  } else {
    for (const { a, chips } of perAction) {
      const texts = chips.filter(isText).map((c) => c.text);
      if (texts.length) out.push({ kind: "actions", text: `${a.name}: ${texts.join(", ")}`, title: `What ${a.name} costs` });
    }
  }
  // A count's name without the card's own: "Cheat: change skill check to 10+INT" is "change skill check to 10+INT" on Cheat.
  const short = (label: string) => {
    const own = card.feature.def.name;
    const s = label.split(own).join("").replace(/\(\s*\)/g, "").replace(/^[\s:]+|[\s:]+$/g, "");
    return s.replace(/^\((.*)\)$/, "$1");
  };
  const usesChips: UsesChip[] = perAction.flatMap(({ a, chips }) => chips.filter(isUses).map((c) => ({ ...c, label: short(a.name) })));
  const ownCounts = usesChips.length;

  const printed = printedCost(card.feature.def.text);
  const actionCost = () => out.some((c) => c.kind === "actions");
  for (const o of card.options) {
    for (const c of optionChips(sheet, o, uses, offTurn)) {
      if (isUses(c)) {
        // The same count as an ability's (Showstopping Strike's button and its bonus).
        if (!usesChips.some((u) => u.max === c.max && u.per === c.per)) usesChips.push({ ...c, label: short(c.label ?? "") });
      } else if (c.kind === "actions") {
        // The rules text gives the whole cost ("(2 Actions)"): that reads better than "+1 action".
        if (!actionCost() && printed.actions === undefined) out.push(c);
      } else if (!has(c.text)) out.push(c);
    }
  }
  if (!actionCost() && printed.actions !== undefined) out.push({ kind: "actions", text: actionsText(printed.actions), title: ACTIONS_TITLE });
  if (printed.mana && !out.some((c) => c.kind === "mana")) out.push({ kind: "mana", text: `${printed.mana} mana`, title: "Mana it costs" });
  // Costs the text states in its sentences (FeatureDef.costs).
  for (const text of card.feature.def.costs ?? []) {
    if (has(text)) continue;
    const kind = /\/(round|turn|encounter|Safe Rest)$/.test(text) ? "limit" : /\b(actions?|free|reaction)$/.test(text) ? "actions" : /\bmana$/i.test(text) ? "mana" : /\b(Wounds?|damage to you)$/.test(text) ? "hurt" : "resource";
    out.push({ kind, text, title: kind === "actions" ? ACTIONS_TITLE : kind === "limit" ? "How often you can use it" : "What it costs, from its text" });
  }
  // A printed limit nothing on the sheet counts: said as printed.
  const tracked = usesChips.length > 0 || sheet.resources.some((r) => card.feature.def.effects.some((e) => e.type === "resource" && e.resource.id === r.def.id));
  if (!tracked) for (const l of printed.limits) out.push({ kind: "limit", text: l, title: "How often you can use it" });
  // "Passive.": nothing to pay, so "free" says nothing.
  const paid = printed.passive ? out.filter((c) => !isText(c) || c.text !== "free") : out;
  // A count says what it counts when that isn't the card itself.
  return sort([...paid, ...usesChips.map((u, i) => ({ ...u, label: (i < ownCounts && usesChips.length === 1 && acts.length <= 1 ? "" : u.label) || undefined }))]);
}
