// Every limited ability in the four classes shows "Uses (x/y)" somewhere on the sheet, so players
// can see what's left and override the tracker. Levels each class to 20 once per subclass, rotating
// through every option pick.
import { describe, expect, it } from "vitest";
import { getContent } from "../src/data/content";
import { CLASSES, heroes } from "./helpers/heroes";
import { combatFeatures, isCounterOnly, reactionId, upgradesFor } from "../src/rules/combat";
import { derive } from "../src/rules/derive";
import { isAttack, REACTIONS } from "../src/rules/play";

const content = getContent();
const LIMIT = /\b(\d+|once)\s*(\/|per|times? per)\s*(turn|round|encounter|safe rest|field rest|rest|day)/i;
/** Limits that change something the sheet doesn't count (Iron Body's 2/round is Tempered's). */
// A “People” Person's "1/Safe Rest each" is counted on each friend's own card; The Stiletto's "(1/turn)" is each ally's, not the Songweaver's.
const BY_HAND = new Set(["feature.zephyr.iron.iron-body", "feature.songweaver.a-people-person", "feature.songweaver.legends.legendkeeper"]);

describe("use counters are shown for every limited ability", () => {
  for (const cls of CLASSES) {
    it(cls, () => {
      const missing: string[] = [];
      for (const sheet of heroes(cls).map((c) => derive(content, c))) {
        const cf = combatFeatures(sheet);
        // A counter-only feature (Soul Reaper) is shown, with its Use button, under the ability it changes.
        const shownIds = [...sheet.actions.map((a) => a.id), ...sheet.spells.known.map((x) => x.def.id), ...REACTIONS.map(reactionId), ...cf.map((x) => x.feature.def.id)];
        const underShown = (src: string) => sheet.features.some((f) => f.def.id === src && f.def.effects.every((e) => e.type === "grant")) && shownIds.some((id) => upgradesFor(sheet, id).some((f) => f.def.id === src));
        const offCombat = new Set(sheet.features.filter((f) => f.def.combat === false).map((f) => f.def.id));
        // Attack rows, ability rows (Combat tab), spell rows, or the off-combat feature rows (Character tab).
        for (const a of sheet.actions.filter((x) => x.limit)) if (!isAttack(a) && !cf.some((x) => x.actions.includes(a)) && !offCombat.has(a.sourceId) && !(isCounterOnly(a) && underShown(a.sourceId))) missing.push(`action ${a.name}`);
        for (const o of sheet.rollOptions.filter((x) => x.limit)) {
          // Trickshot spends Vicious Opportunist's use, so its count is the one shown there.
          if (o.countsAs && [...sheet.actions, ...sheet.rollOptions].some((x) => x.id === o.countsAs && x.limit)) continue;
          // A spell's own bonus (Enchant Weapon) is counted on the spell's card.
          if (sheet.spells.known.some((x) => x.def.id === o.sourceId)) continue;
          if (!cf.some((x) => x.options.includes(o))) missing.push(`bonus ${o.label}`);
        }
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
