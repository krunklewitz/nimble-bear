// Heroes for a class (level 20 unless asked): one per subclass per pass, rotating through every option pick.
import { getContent } from "../../src/data/content";
import { STAT_IDS } from "../../src/data/schema";
import { applyLevelUp, createCharacter, levelChoices, levelUpPlan } from "../../src/rules/build";
import type { Character } from "../../src/rules/persistence/character";

export const CLASSES = ["class.berserker", "class.cheat", "class.commander", "class.hexbinder", "class.hunter", "class.mage", "class.oathsworn", "class.shepherd", "class.songweaver", "class.zephyr"];

export function heroes(cls: string, passes = 4, maxLevel = 20): Character[] {
  const content = getContent();
  const out: Character[] = [];
  const subs = [...content.subclasses.keys()].filter((k) => k.startsWith(`subclass.${cls.slice(6)}.`));
  const assign = Object.fromEntries(STAT_IDS.map((s, i) => [s, [2, 2, 0, -1][i] ?? 0]));
  for (const sub of subs) {
    for (let pass = 0; pass < passes; pass++) {
      const c = createCharacter(content, { name: "A", classId: cls, ancestryId: "ancestry.human", ancestryChoices: {}, backgroundId: "background.acrobat", backgroundChoices: {}, statArrayId: "standard", assign, skillPoints: { perception: 4 }, languages: [], kit: "class" }, "a", "2026-11-29T00:00:00Z");
      for (let l = 2; l <= maxLevel; l++) {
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
      out.push(c);
    }
  }
  return out;
}
