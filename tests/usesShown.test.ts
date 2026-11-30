// Every limited ability in the four classes shows "Uses (x/y)" somewhere on the sheet, so players
// can see what's left and override the tracker. Levels each class to 20 once per subclass, rotating
// through every option pick.
import { describe, expect, it } from "vitest";
import { getContent } from "../src/data/content";
import { STAT_IDS } from "../src/data/schema";
import { applyLevelUp, createCharacter, levelChoices, levelUpPlan } from "../src/rules/build";
import { combatFeatures } from "../src/rules/combat";
import { derive } from "../src/rules/derive";
import { isAttack } from "../src/rules/play";

const content = getContent();
const LIMIT = /\b(\d+|once)\s*(\/|per|times? per)\s*(turn|round|encounter|safe rest|field rest|rest|day)/i;
/** Limits that change something the sheet doesn't count (Iron Body's 2/round is Tempered's). */
const BY_HAND = new Set(["feature.zephyr.iron.iron-body"]);

function heroes(cls: string): ReturnType<typeof derive>[] {
  const out: ReturnType<typeof derive>[] = [];
  const subs = [...content.subclasses.keys()].filter((k) => k.startsWith(`subclass.${cls.slice(6)}.`));
  const assign = Object.fromEntries(STAT_IDS.map((s, i) => [s, [2, 2, 0, -1][i] ?? 0]));
  for (const sub of subs) {
    for (let pass = 0; pass < 4; pass++) {
      const c = createCharacter(content, { name: "A", classId: cls, ancestryId: "ancestry.human", ancestryChoices: {}, backgroundId: "background.acrobat", backgroundChoices: {}, statArrayId: "standard", assign, skillPoints: { perception: 4 }, languages: [], kit: "class" }, "a", "2026-11-29T00:00:00Z");
      for (let l = 2; l <= 20; l++) {
        const plan = levelUpPlan(content, c);
        if (!plan) break;
        const choices: Record<string, string[]> = {};
        for (let k = 0; k < 8; k++) {
          let added = false;
          for (const pc of levelChoices(content, c, plan, choices)) {
            if (choices[pc.choice.id]) continue;
            if (pc.choice.from.kind === "subclass") choices[pc.choice.id] = [sub];
            else if (pc.options.length) {
              const n = Math.min(pc.choice.count, pc.options.length);
              choices[pc.choice.id] = Array.from({ length: n }, (_, i) => pc.options[(pass * n + i) % pc.options.length]?.id ?? "");
            } else continue;
            added = true;
          }
          if (!added) break;
        }
        applyLevelUp(content, c, plan, { hp: { method: "average", value: plan.average ?? 3 }, addSkill: "perception", choices });
      }
      out.push(derive(content, c));
    }
  }
  return out;
}

describe("use counters are shown for every limited ability", () => {
  for (const cls of ["class.cheat", "class.hexbinder", "class.shepherd", "class.zephyr"]) {
    it(cls, () => {
      const missing: string[] = [];
      for (const sheet of heroes(cls)) {
        const cf = combatFeatures(sheet);
        const offCombat = new Set(sheet.features.filter((f) => f.def.combat === false).map((f) => f.def.id));
        // Attack rows, ability rows (Combat tab), spell rows, or the off-combat feature rows (Character tab).
        for (const a of sheet.actions.filter((x) => x.limit)) if (!isAttack(a) && !cf.some((x) => x.actions.includes(a)) && !offCombat.has(a.sourceId)) missing.push(`action ${a.name}`);
        for (const o of sheet.rollOptions.filter((x) => x.limit)) if (!cf.some((x) => x.options.includes(o))) missing.push(`bonus ${o.label}`);
        // A limit printed in the text needs a counter.
        for (const f of sheet.features.filter((x) => !x.replacedBy && LIMIT.test(x.def.text) && !BY_HAND.has(x.def.id))) {
          const counted = sheet.actions.some((a) => a.sourceId === f.def.id && a.limit) || sheet.rollOptions.some((o) => o.sourceId === f.def.id && o.limit) || f.def.effects.some((e) => e.type === "resource" || e.type === "limitChange");
          if (!counted) missing.push(`no counter: ${f.def.name}`);
        }
      }
      expect([...new Set(missing)]).toEqual([]);
    });
  }
});
