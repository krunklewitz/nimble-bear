// Checks for data that comes from other clients in the Owlbear room (player and room metadata,
// broadcasts). Any player can write these, so nothing is trusted: bad entries and fields are
// dropped, strings and lists are capped. Pure functions (no SDK), so they can be tested.
import type { HeroSummary, RevealBoard, RollMessage } from "./types";

type Obj = Record<string, unknown>;
const isObj = (d: unknown): d is Obj => typeof d === "object" && d !== null && !Array.isArray(d);
const str = (v: unknown, max: number): string | undefined => (typeof v === "string" ? v.slice(0, max) : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const int = (v: unknown, min: number, max: number): number | undefined => {
  const n = num(v);
  return n === undefined ? undefined : Math.min(max, Math.max(min, Math.round(n)));
};
const strings = (v: unknown, maxItems: number, maxLength: number): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, maxItems).map((x) => x.slice(0, maxLength)) : []);

/** A shared hero, or undefined when it isn't one. Optional details fall back to empty values. */
export function parseHeroSummary(d: unknown): HeroSummary | undefined {
  if (!isObj(d) || d["v"] !== 1) return undefined;
  const characterId = str(d["characterId"], 100);
  const name = str(d["name"], 80);
  const level = int(d["level"], 0, 99);
  const hp = int(d["hp"], -9999, 99999);
  const hpMax = int(d["hpMax"], 0, 99999);
  if (!characterId || name === undefined || level === undefined || hp === undefined || hpMax === undefined) return undefined;
  return {
    v: 1,
    characterId,
    name,
    level,
    className: str(d["className"], 60) ?? "",
    ancestry: str(d["ancestry"], 60) ?? "",
    hp,
    hpMax,
    tempHp: int(d["tempHp"], 0, 99999) ?? 0,
    wounds: int(d["wounds"], 0, 99) ?? 0,
    woundsMax: int(d["woundsMax"], 0, 99) ?? 0,
    dying: d["dying"] === true,
    dead: d["dead"] === true,
    conditions: strings(d["conditions"], 30, 60),
    ...(isObj(d["combat"]) && int(d["combat"]["actions"], 0, 99) !== undefined
      ? { combat: { round: int(d["combat"]["round"], 0, 9999) ?? 0, actions: int(d["combat"]["actions"], 0, 99) ?? 0, offTurn: d["combat"]["offTurn"] === true } }
      : {}),
    updatedAt: str(d["updatedAt"], 40) ?? "",
  };
}

/** What the GM revealed, or null when it isn't a reveal board. Bad creatures and fields are dropped. */
export function parseRevealBoard(d: unknown): RevealBoard | null {
  if (!isObj(d) || d["v"] !== 1 || !Array.isArray(d["creatures"])) return null;
  const creatures: RevealBoard["creatures"] = [];
  for (const c of d["creatures"].slice(0, 100)) {
    if (!isObj(c)) continue;
    const id = str(c["id"], 100);
    const name = str(c["name"], 80);
    if (!id || name === undefined) continue;
    const status = str(c["status"], 30);
    const abilities = Array.isArray(c["abilities"])
      ? c["abilities"]
          .filter(isObj)
          .flatMap((a) => {
            const an = str(a["name"], 80);
            return an === undefined ? [] : [{ name: an, text: str(a["text"], 2000) ?? "" }];
          })
          .slice(0, 40)
      : undefined;
    creatures.push({
      id,
      name,
      ...(status !== undefined ? { status } : {}),
      ...(Array.isArray(c["conditions"]) ? { conditions: strings(c["conditions"], 30, 60) } : {}),
      ...(abilities ? { abilities } : {}),
    });
  }
  const hidden = int(d["hidden"], 0, 1000);
  return {
    v: 1,
    round: int(d["round"], 0, 9999) ?? 0,
    creatures,
    ...(d["trimmed"] === true ? { trimmed: true } : {}),
    ...(hidden ? { hidden } : {}),
    updatedAt: str(d["updatedAt"], 40) ?? "",
  };
}

const PRIVACY = new Set(["public", "gm", "self"]);

/** A roll from another player, or undefined when it isn't one. */
export function parseRollMessage(d: unknown): RollMessage | undefined {
  if (!isObj(d) || d["v"] !== 1) return undefined;
  const id = str(d["id"], 100);
  const label = str(d["label"], 200);
  const total = num(d["total"]);
  const privacy = d["privacy"];
  if (!id || label === undefined || total === undefined || typeof privacy !== "string" || !PRIVACY.has(privacy) || !Array.isArray(d["detail"])) return undefined;
  return {
    v: 1,
    id,
    character: str(d["character"], 80) ?? "",
    player: str(d["player"], 80) ?? "",
    label,
    summary: str(d["summary"], 400) ?? "",
    total,
    detail: strings(d["detail"], 40, 400),
    crit: d["crit"] === true,
    miss: d["miss"] === true,
    privacy: privacy as RollMessage["privacy"],
    at: str(d["at"], 40) ?? "",
  };
}
