// Makes a hero's roll: works out its options and cost, rolls, pays in one undoable change, logs it and sends it to the
// room. Used by the roll window (RollDialog) and Change this roll.
import { attackTags, canBeThrown, changeRoll, costDifference, optionsFor, performRoll, rollCosts, toMessage, type OptionView, type RollChange, type RollCosts, type RollOutcome, type RollRequest } from "../app/rolls";
import { getContent } from "../data/content";
import type { RollMessage } from "../platform/types";
import type { Sheet, SheetAction } from "../rules/derive";
import type { DiceSpec } from "../rules/formula";
import type { Character } from "../rules/persistence/character";
import { adjustWounds, applyDamage, checkUse, gainResource, isOffTurn, payResource, payUse, setPoolFaces, spendActions, spendResource, startCombat } from "../rules/play";
import { announce, rollAnnouncement } from "./announce";
import { useDiceTray } from "./DiceTray";
import { useLibrary } from "./LibraryContext";
import { usePlatform } from "./PlatformContext";
import type { RollTarget } from "./RollDialog";
import { useRollLog } from "./RollContext";

/** What the player chose for a roll. */
export interface HeroRollSettings {
  /** The total: the player's own, plus what the rules give, minus Rushed Attacks. */
  advantage: number;
  toggles: string[];
  units: Record<string, number>;
  /** A thrown melee weapon counts as Ranged (Core 3.2 PDF 18, p.34 "Thrown"): bonuses for melee or ranged attacks change with it. */
  thrown: boolean;
  privacy: RollMessage["privacy"];
  primaryValue?: number | undefined;
  primaryAdjust?: number | undefined;
  /** Typed in by the player: an ally's +1d12, a +5. */
  extra?: DiceSpec | undefined;
  /** "Spend any amount" (Lay on Hands), or which set-aside dice. */
  amount?: number | undefined;
  picked?: number[] | undefined;
}

export interface HeroRollDone {
  req: RollRequest;
  out: RollOutcome;
  /** Something on the sheet changed (a cost, a charge…), so there is something to undo. */
  changed: boolean;
  /** The sheet the roll was made with and what it has cost so far, so the roll can still be changed. */
  sheet: Sheet;
  paid: RollCosts;
  group: string | undefined;
  turns: { inCombat: boolean; offTurn: boolean };
  privacy: RollMessage["privacy"];
  /** Undo steps this roll has made. */
  steps: number;
}

/** A changed roll's name in the log and on Undo. */
export const changedLabel = (label: string) => `${label} (changed)`;

const costs = (t: RollTarget): boolean => {
  const a = t.action;
  return a !== undefined && (a.actions !== undefined || t.manaCost !== undefined || a.manaCost !== undefined || a.resourceCost !== undefined || a.limit !== undefined || a.gives !== undefined || a.wounds !== undefined);
};

/** Everything about a roll that follows from the sheet, before the player's choices. */
export function rollSetup(sheet: Sheet, character: Character, target: RollTarget, thrown: boolean) {
  const a = target.action;
  const offTurn = isOffTurn(character);
  const optionsAs = (g: string | undefined): OptionView[] => optionsFor(sheet, target.kind, { skill: target.skill, stat: target.stat, group: g, action: a?.id, tags: attackTags(a, g) }, character.play.uses, offTurn);
  /** Throwing it changes which bonuses apply. */
  const group = thrown && canBeThrown(a) ? "ranged" : target.group;
  const spendAny = a?.spendAny;
  const check = a ? checkUse(character, sheet, a, { mana: target.manaCost, creature: target.creature }) : { ok: true, problems: [], rushed: 0 };
  return {
    group,
    options: optionsAs(group),
    check,
    offTurn,
    /** What the rules give (▲ save, Lithe Initiative) less Rushed Attacks. */
    ownAdvantage: (target.baseAdvantage ?? 0) - check.rushed,
    spendAny,
    spendFrom: spendAny ? sheet.resources.find((r) => r.def.id === spendAny.resource) : undefined,
    // Nothing to roll (Windstep, Twist the Blade…): just pay the cost.
    useOnly: target.kind === "plain" && !a?.roll && !a?.gainDice && !spendAny,
    primarySides: target.kind === "attack" && a?.roll && !a.roll.dice.groups[0]?.tens ? a.roll.dice.groups[0]?.sides : undefined,
  };
}

export function useHeroRoller(character: Character, sheet: Sheet) {
  const { library } = useLibrary();
  const { platform } = usePlatform();
  const log = useRollLog();
  const tray = useDiceTray();

  /** Pays for an ability with nothing to roll. Returns whether anything changed. */
  const use = (target: RollTarget): boolean => {
    if (!target.action || !costs(target)) return false;
    library.update(character.id, (d) => payUse(d, sheet, target.action as SheetAction, { mana: target.manaCost, creature: target.creature }), target.label);
    return true;
  };

  const roll = async (target: RollTarget, s: HeroRollSettings): Promise<HeroRollDone> => {
    const { options, group, offTurn, spendAny, spendFrom, primarySides } = rollSetup(sheet, character, target, s.thrown);
    const picked = s.picked ?? [];
    const amount = s.amount ?? 1;
    const req: RollRequest = {
      kind: target.kind, label: target.label, action: target.action, modifier: target.modifier, skill: target.skill, stat: target.stat,
      advantage: s.advantage, rushed: 0, toggles: s.toggles, options, units: s.units, amount, dicePicked: picked, extra: s.extra,
      ...(primarySides ? { primaryValue: s.primaryValue ?? primarySides, primaryAdjust: s.primaryAdjust ?? 0 } : {}),
    };
    const out = await tray.roll((rng) => performRoll(sheet, req, rng), s.privacy, `${character.name}: ${target.label}`);
    const inCombat = character.play.combat.active;
    const turns = { inCombat, offTurn };
    const extra = rollCosts(sheet, req, out, group, turns);
    const starts = target.kind === "initiative" && out.kind === "d20";
    const changed = costs(target) || target.pay !== undefined || (out.kind === "plain" && out.pool !== undefined) || spendAny !== undefined || extra.extraActions > 0 || extra.spend.length > 0 || extra.gain.length > 0 || extra.uses.length > 0 || extra.wounds > 0 || extra.damage > 0 || starts;
    // Pay costs and mark limited options used, as one undoable change.
    if (changed)
      library.update(
        character.id,
        (d) => {
          if (target.action && costs(target)) payUse(d, sheet, target.action, { mana: target.manaCost, creature: target.creature });
          target.pay?.(d);
          if (out.kind === "plain" && out.pool) setPoolFaces(d, sheet, out.pool.resource, out.pool.faces);
          if (spendAny) {
            if (spendFrom?.pool) setPoolFaces(d, sheet, spendAny.resource, spendFrom.pool.faces.filter((_, i) => !picked.includes(i)));
            else spendResource(d, sheet, spendAny.resource, amount);
          }
          spendActions(d, extra.extraActions);
          for (const x of extra.spend) payResource(d, sheet, x.resource, x.amount);
          for (const g of extra.gain) gainResource(d, sheet, g.resource, g.amount);
          for (const k of extra.uses) d.play.uses[k] = (d.play.uses[k] ?? 0) + 1;
          if (extra.wounds) adjustWounds(d, sheet, extra.wounds);
          if (extra.damage) applyDamage(d, sheet, extra.damage);
          if (target.kind === "initiative" && out.kind === "d20") startCombat(d, sheet, getContent().core, out.floorTo ?? out.result.total, out.result.natural);
        },
        target.label,
      );
    await share(req, out, s.privacy);
    return { req, out, changed, sheet, paid: extra, group, turns, privacy: s.privacy, steps: changed ? 1 : 0 };
  };

  const share = async (req: RollRequest, out: RollOutcome, privacy: RollMessage["privacy"], label = req.label) => {
    const m = toMessage(library.newId(), character.name, await platform.getPlayerName().catch(() => "Player"), { ...req, label }, out, privacy, new Date().toISOString());
    log.add(m);
    void platform.sendRoll(m).catch(() => void platform.notify("This roll couldn't be shared with the table.", "WARNING").catch(() => undefined));
    announce(rollAnnouncement(m));
  };

  /** Pays what a changed roll costs more than before, logs the new result and shows it to the same people. */
  const settle = async (before: HeroRollDone, r: { req: RollRequest; out: RollOutcome }): Promise<HeroRollDone> => {
    const paid = rollCosts(before.sheet, r.req, r.out, before.group, before.turns);
    const more = costDifference(before.paid, paid);
    const changed = more.spend.length > 0 || more.extraActions > 0 || more.wounds > 0 || more.damage > 0 || more.uses.length > 0;
    const label = changedLabel(r.req.label);
    if (changed)
      library.update(
        character.id,
        (d) => {
          spendActions(d, more.extraActions);
          for (const x of more.spend) payResource(d, sheet, x.resource, x.amount);
          for (const u of more.uses) d.play.uses[u.key] = Math.max(0, (d.play.uses[u.key] ?? 0) + u.by);
          if (more.wounds) adjustWounds(d, sheet, more.wounds);
          if (more.damage) applyDamage(d, sheet, more.damage);
        },
        label,
      );
    await share(r.req, r.out, before.privacy, label);
    return { ...before, req: r.req, out: r.out, paid, changed: before.changed || changed, steps: before.steps + (changed ? 1 : 0) };
  };

  /** Changes a roll already made: dice set or rerolled, abilities used after seeing it. */
  const change = async (before: HeroRollDone, c: RollChange): Promise<HeroRollDone> =>
    settle(before, await tray.roll((rng) => changeRoll(before.sheet, before.req, before.out, c, rng), before.privacy, `${character.name}: ${before.req.label}`));

  /** Rolls the same thing again, without paying for it again ("you may reroll"); `toggles` adds what allows it. */
  const again = async (before: HeroRollDone, advantage: number, c: RollChange): Promise<HeroRollDone> => {
    const req: RollRequest = { ...before.req, advantage, toggles: c.toggles ?? before.req.toggles, units: { ...before.req.units, ...c.units }, extra: c.extra ?? before.req.extra, primaryAdjust: before.req.changes?.length ? 0 : before.req.primaryAdjust, changes: ["all dice rerolled"] };
    return settle(before, { req, out: await tray.roll((rng) => performRoll(before.sheet, req, rng), before.privacy, `${character.name}: ${before.req.label}`) });
  };

  /** Hands back one counted use (Weak Mind, Easy Prey recharges Tormented Mind; a mis-tap). */
  const giveBack = (target: RollTarget) => {
    const a = target.action;
    if (!a?.limit) return;
    const key = a.countsAs ?? a.id;
    library.update(character.id, (d) => void (d.play.uses[key] = Math.max(0, (d.play.uses[key] ?? 0) - 1)), `${target.label}: give back a use`);
  };

  return { roll, change, again, use, giveBack, tray };
}
