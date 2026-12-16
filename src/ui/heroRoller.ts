// Makes a hero's roll: works out its options and cost, rolls, pays in one undoable change, logs it and sends it to the
// room. Used by one-tap rolls (HeroRolls) and the full roll window (RollDialog), so both do exactly the same.
import { attackTags, canBeThrown, optionsFor, performRoll, rollCosts, toMessage, type OptionView, type RollOutcome, type RollRequest } from "../app/rolls";
import { getContent } from "../data/content";
import type { RollMessage } from "../platform/types";
import type { Sheet, SheetAction } from "../rules/derive";
import type { Character } from "../rules/persistence/character";
import { checkUse, gainResource, isOffTurn, payUse, setPoolFaces, spendActions, spendResource, startCombat } from "../rules/play";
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
  /** "Spend any amount" (Lay on Hands), or which set-aside dice. */
  amount?: number | undefined;
  picked?: number[] | undefined;
}

export interface HeroRollDone {
  req: RollRequest;
  out: RollOutcome;
  /** Something on the sheet changed (a cost, a charge…), so there is something to undo. */
  changed: boolean;
}

const costs = (t: RollTarget): boolean => {
  const a = t.action;
  return a !== undefined && (a.actions !== undefined || t.manaCost !== undefined || a.manaCost !== undefined || a.resourceCost !== undefined || a.limit !== undefined);
};

/** Everything about a roll that follows from the sheet, before the player's choices. */
export function rollSetup(sheet: Sheet, character: Character, target: RollTarget, thrown: boolean) {
  const a = target.action;
  const offTurn = isOffTurn(character);
  const optionsAs = (g: string | undefined): OptionView[] => optionsFor(sheet, target.kind, { skill: target.skill, stat: target.stat, group: g, action: a?.id, tags: attackTags(a, g) }, character.play.uses, offTurn);
  const ids = (list: OptionView[]) => list.map((v) => v.option.id).join();
  /** Throwing it changes which bonuses apply. */
  const canThrow = canBeThrown(a) && (ids(optionsAs("melee")) !== ids(optionsAs("ranged")) || optionsAs(target.group).some((v) => v.option.gain));
  const group = thrown && canThrow ? "ranged" : target.group;
  const spendAny = a?.spendAny;
  const check = a ? checkUse(character, sheet, a, { mana: target.manaCost, creature: target.creature }) : { ok: true, problems: [], rushed: 0 };
  return {
    group,
    options: optionsAs(group),
    canThrow,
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
      advantage: s.advantage, rushed: 0, toggles: s.toggles, options, units: s.units, amount, dicePicked: picked,
      ...(primarySides ? { primaryValue: s.primaryValue ?? primarySides, primaryAdjust: s.primaryAdjust ?? 0 } : {}),
    };
    const out = await tray.roll((rng) => performRoll(sheet, req, rng), s.privacy, `${character.name}: ${target.label}`);
    const inCombat = character.play.combat.active;
    const extra = rollCosts(sheet, req, out, group);
    // Only what actually applied is used up (a crit for Sneak Attack, a hit for Vicious Opportunist…).
    const usedUp = options.filter((v) => {
      const freeOffTurn = offTurn && v.option.limit?.per === "turn";
      // Out of combat there are no turns, so 1/turn and 1/round limits don't apply.
      const noTurns = !inCombat && (v.option.limit?.per === "turn" || v.option.limit?.per === "round");
      return out.appliedIds.includes(v.option.id) && !freeOffTurn && !noTurns && v.max !== null;
    });
    const starts = target.kind === "initiative" && out.kind === "d20";
    const changed = costs(target) || target.pay !== undefined || (out.kind === "plain" && out.pool !== undefined) || spendAny !== undefined || extra.extraActions > 0 || extra.spend.length > 0 || extra.gain.length > 0 || usedUp.length > 0 || starts;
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
          for (const x of extra.spend) spendResource(d, sheet, x.resource, x.amount);
          for (const g of extra.gain) gainResource(d, sheet, g.resource, g.amount);
          for (const v of usedUp) d.play.uses[v.option.id] = (d.play.uses[v.option.id] ?? 0) + 1;
          if (target.kind === "initiative" && out.kind === "d20") startCombat(d, sheet, getContent().core, out.floorTo ?? out.result.total, out.result.natural);
        },
        target.label,
      );
    const m = toMessage(library.newId(), character.name, await platform.getPlayerName().catch(() => "Player"), req, out, s.privacy, new Date().toISOString());
    log.add(m);
    void platform.sendRoll(m).catch(() => void platform.notify("This roll couldn't be shared with the table.", "WARNING").catch(() => undefined));
    announce(rollAnnouncement(m));
    return { req, out, changed };
  };

  return { roll, use, tray };
}
