// Rules texts are printed as they read when you first get an ability. On the Play tab the numbers your later features change
// (dice that grow, more uses) are filled in, so a card never contradicts its own roll. The Reference tab keeps the print.
import type { z } from "zod";
import type { NowDef } from "../data/schema";
import { expandVars, type ActiveFeature, type Sheet, type SheetAction } from "./derive";
import { diceText, toDice } from "./formula";

type Now = z.infer<typeof NowDef>;
type Source = Pick<Sheet, "vars" | "scope" | "features" | "actions" | "rollOptions">;

function valueOf(sheet: Source, what: string): string | undefined {
  if (what.startsWith("action.")) {
    const a = sheet.actions.find((x) => x.id === what);
    if (!a?.roll) return undefined;
    // Set-aside dice: how many you keep (Reliable Justice rolls one more and drops it).
    return a.gainDice ? `${a.gainDice.amount}d${a.roll.dice.groups[0]?.sides}` : diceText(a.roll.dice);
  }
  const die = what.startsWith("die:");
  const spec = toDice(expandVars(die ? what.slice(4) : what, sheet.vars), sheet.scope);
  return die ? `d${spec.groups[0]?.sides}` : diceText(spec);
}

/** `text` with its outdated numbers replaced. Nothing changes while the print is still right. */
export function currentText(sheet: Source, text: string, now: readonly Now[] | undefined): string {
  let out = text;
  for (const n of now ?? []) {
    if (n.with && !sheet.features.some((f) => f.def.id === n.with)) continue;
    const values = [...n.as.matchAll(/\{([^}]+)\}/g)].map((m) => valueOf(sheet, m[1] as string));
    // "0": a formula that comes to nothing (WIL d20 with WIL 0) reads better as printed.
    if (values.some((v) => v === undefined || v === "0")) continue;
    if (values.length && values.every((v) => n.print.includes(v as string))) continue;
    let i = 0;
    out = out.replace(n.print, () => n.as.replace(/\{[^}]+\}/g, () => values[i++] as string));
  }
  return out;
}

const PER: Record<string, string> = { encounter: "encounter", round: "round", turn: "turn", safeRest: "Safe Rest" };

/** "(1/encounter)" with the uses you have now (Apex Predator: twice), when the text names one limit and that's the one counted. */
export function currentUses(text: string, limits: { max: number; per: string }[]): string {
  const l = limits[0];
  const found = [...text.matchAll(/(\d+)\/(encounter|round|turn|Safe Rest)\b/g)];
  const printed = found[0];
  if (!l || limits.some((x) => x.max !== l.max || x.per !== l.per) || found.length !== 1 || !printed || printed[2] !== PER[l.per] || Number(printed[1]) === l.max) return text;
  return text.replace(printed[0], `${l.max}/${printed[2]}`);
}

/** An action's text for the Play tab. */
export function actionText(sheet: Source, a: SheetAction): string {
  return currentUses(currentText(sheet, a.text, a.now), a.limit ? [a.limit] : []);
}

/** A feature's text for the Play tab. */
export function featureText(sheet: Source, f: ActiveFeature): string {
  const limits = [
    ...sheet.actions.flatMap((a) => (a.sourceId === f.def.id && a.limit ? [a.limit] : [])),
    ...sheet.rollOptions.flatMap((o) => (o.sourceId === f.def.id && o.limit && /^\d+$/.test(o.limit.uses) ? [{ max: Number(o.limit.uses), per: o.limit.per }] : [])),
  ];
  return currentUses(currentText(sheet, f.def.text, f.def.now), limits);
}
