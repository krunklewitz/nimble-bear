// Manual override (user request, v0.7.3): the tracker never stops a player. With every limit used up,
// no mana, resources, Hit Dice, actions or reactions left, and HP that doesn't match a bonus's
// condition, every ability of every class and subclass still rolls or can be used, every bonus is
// still offered, and a ticked bonus applies.
import { describe, expect, it } from "vitest";
import { describe as describeRoll, optionsFor, performRoll, type RollKind, type RollRequest } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { STAT_IDS } from "../src/data/schema";
import { derive, type Sheet } from "../src/rules/derive";
import type { Character } from "../src/rules/persistence/character";
import { payUse, REACTIONS, spendReaction } from "../src/rules/play";
import { rollTargetFor } from "../src/ui/sheet/PlayTab";
import { CLASSES, heroes } from "./helpers/heroes";

const content = getContent();

/** Everything used up: the worst case a forgotten "End turn" or a wrong tracker can leave behind. */
function exhausted(c: Character, sheet: Sheet): Character {
  const d = structuredClone(c);
  for (const a of sheet.actions) d.play.uses[a.id] = 9;
  for (const o of sheet.rollOptions) d.play.uses[o.id] = 9;
  for (const r of sheet.resources) d.play.resources[r.def.id] = { current: 0 };
  if (sheet.mana) d.play.resources[sheet.mana.def.id] = { current: 0 };
  d.play.hitDiceSpent = sheet.hitDice.max;
  d.play.hp = 1;
  d.play.inventory = d.play.inventory.map((i) => ({ ...i, qty: 0 }));
  d.play.combat = { active: true, round: 3, actions: 0, attacks: { hero: 3, companion: 3 }, reactionsUsed: [...REACTIONS] };
  return d;
}

function lcg(seed: number) {
  let s = seed;
  return (sides: number) => {
    s = (s * 48271) % 2147483647;
    return (s % sides) + 1;
  };
}

describe("manual override: nothing blocks a player", () => {
  for (const cls of CLASSES) {
    it(cls, () => {
      const problems: string[] = [];
      let rolls = 0;
      // Level 3 and 11 too: some bonuses are replaced by level 20 (Leave No Trace).
      for (const c of [3, 11, 20].flatMap((lvl) => heroes(cls, 2, lvl))) {
        const fresh = derive(content, c);
        const ex = exhausted(c, fresh);
        const sheet = derive(content, ex);
        const roll = (kind: RollKind, label: string, scope: Parameters<typeof optionsFor>[2], extra: Partial<RollRequest>) => {
          const before = optionsFor(fresh, kind, scope, c.play.uses).map((v) => v.option.id);
          const options = optionsFor(sheet, kind, scope, ex.play.uses);
          const now = options.map((v) => v.option.id);
          if (before.join() !== now.join()) problems.push(`${label}: bonuses differ when used up (${before.join()} → ${now.join()})`);
          // Every bonus for this roll is offered, whatever HP or Dying say (the tracker can be wrong).
          const on = kind === "attack" ? ["attack", "damage", "any"] : kind === "heal" ? ["heal", "any"] : kind === "plain" ? ["any"] : [kind, "any"];
          for (const o of sheet.rollOptions.filter((x) => on.includes(x.on) && (!x.scope || [scope.skill, scope.stat, scope.group].includes(x.scope)) && (!x.action || [x.action].flat().includes(scope.action ?? ""))))
            if (!now.includes(o.id)) problems.push(`${label}: ${o.label} not offered`);
          // A used-up bonus is offered unticked, never applied by itself.
          for (const v of options) if (v.max !== null && v.used >= v.max && (v.how === "auto" || v.critAuto)) problems.push(`${label}: used-up ${v.option.label} still applies by itself`);
          const toggles = options.filter((v) => v.how !== "reminder").map((v) => v.option.id);
          const req: RollRequest = { kind, label, advantage: 0, rushed: 0, toggles, options, ...extra };
          try {
            const out = performRoll(sheet, req, lcg(rolls + 7));
            rolls++;
            if (!Number.isFinite(describeRoll(out, req).total)) problems.push(`${label}: total isn't a number`);
            // Every ticked bonus applies, used up or not.
            const ticked = options.filter((v) => toggles.includes(v.option.id));
            if (out.kind === "attack") {
              const want = ticked.filter((v) => v.option.change === "addDice" && v.option.value).map((v) => v.option.label);
              const got = (out.input.bonus ?? []).map((b) => b.label);
              for (const w of want) if (!got.includes(w)) problems.push(`${label}: ticked ${w} not applied`);
              const adv = ticked.filter((v) => v.option.change === "advantage").length - ticked.filter((v) => v.option.change === "disadvantage").length;
              if (out.input.advantage !== adv) problems.push(`${label}: advantage ${out.input.advantage}, expected ${adv}`);
            } else if (out.kind === "d20") {
              for (const v of ticked) if (v.option.change !== "floor" && !out.appliedIds.includes(v.option.id)) problems.push(`${label}: ticked ${v.option.label} not applied`);
            }
          } catch (e) {
            problems.push(`${label}: ${(e as Error).message}`);
          }
        };

        for (const a of sheet.actions.filter((x) => x.kind !== "passive")) {
          const t = rollTargetFor(a);
          // Paying for it never fails and never goes below 0; a limit counts past its max.
          const d = structuredClone(ex);
          try {
            payUse(d, sheet, a, { creature: t.creature });
            if (Object.values(d.play.resources).some((r) => r.current < 0) || d.play.combat.actions < 0) problems.push(`${a.name}: went below 0`);
            if (a.limit && (d.play.uses[a.countsAs ?? a.id] ?? 0) <= 9) problems.push(`${a.name}: use not counted past the max`);
          } catch (e) {
            problems.push(`${a.name}: paying failed: ${(e as Error).message}`);
          }
          if (t.kind === "plain" && !a.roll) continue;
          roll(t.kind, a.name, { group: t.group, action: a.id }, { action: a });
        }
        for (const sk of sheet.skills) roll("check", `${sk.name} check`, { skill: sk.id, stat: sk.stat }, { modifier: sk.total, skill: sk.id, stat: sk.stat });
        for (const s of STAT_IDS) roll("save", `${s} save`, { stat: s }, { modifier: sheet.saves[s].mod, stat: s });
        roll("initiative", "Initiative", {}, { modifier: sheet.initiative.mod });

        for (const r of REACTIONS) {
          const d = structuredClone(ex);
          try {
            spendReaction(d, sheet, r);
          } catch (e) {
            problems.push(`${r}: ${(e as Error).message}`);
          }
        }
      }
      expect(rolls).toBeGreaterThan(50);
      expect([...new Set(problems)]).toEqual([]);
    });
  }
});
