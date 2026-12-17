// The roll log names each bonus once (user request 2026-12-16): beside what it added, or under Applied when it has no line of its own.
import { describe, expect, it } from "vitest";
import { attackTags, describe as describeRoll, optionsFor, performRoll, type RollRequest } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { derive, type Sheet } from "../src/rules/derive";
import { rollTargetFor } from "../src/ui/sheet/rollTarget";
import { CLASSES, heroes } from "./helpers/heroes";

const seeded = (seed: number) => (sides: number) => ((seed = (seed * 48271) % 2147483647) % sides) + 1;
/** How often a roll's lines name this bonus. */
const named = (detail: string[], label: string) =>
  detail.filter((l) => (l.startsWith("Applied: ") ? `, ${l.slice(9)}, `.includes(`, ${label}, `) : l.startsWith(`${label}: `) || l.includes(`${label} set it to`))).length;

function requests(s: Sheet, uses: Record<string, number>): RollRequest[] {
  const base = { advantage: 1, rushed: 0, amount: 2, dicePicked: [0] };
  const attacks = s.actions.filter((a) => a.kind !== "passive" && a.roll).flatMap((a) => {
    const t = rollTargetFor(a);
    const options = optionsFor(s, t.kind, { group: t.group, action: a.id, tags: attackTags(a, t.group) }, uses);
    return [[], ...options.map((o) => [o.option.id, ...(o.option.withOptions ?? [])]), options.map((o) => o.option.id)].map((toggles): RollRequest => ({ ...base, kind: t.kind, label: a.name, action: a, toggles, options }));
  });
  const checks = s.skills.map((k): RollRequest => {
    const options = optionsFor(s, "check", { skill: k.id, stat: k.stat }, uses);
    return { ...base, kind: "check", label: `${k.name} check`, modifier: k.total, skill: k.id, stat: k.stat, toggles: options.map((o) => o.option.id), options };
  });
  return [...attacks, ...checks];
}

describe("each bonus is named once, and none is lost", () => {
  it.each(CLASSES)("%s", (cls) => {
    const wrong = new Set<string>();
    let seen = 0;
    for (const h of heroes(cls, 2)) {
      for (const r of derive(getContent(), h).resources) h.play.resources[r.def.id] = r.pool ? { current: r.max, faces: Array.from({ length: r.max }, () => 3) } : { current: Math.min(r.max, 9) };
      const s = derive(getContent(), h);
      for (const req of requests(s, h.play.uses))
        for (let seed = 1; seed <= 6; seed++) {
          const out = performRoll(s, req, seeded(seed * 7919));
          const { detail } = describeRoll(out, req);
          for (const label of new Set(out.appliedOptions)) {
            seen++;
            if (named(detail, label) !== 1) wrong.add(`${req.label}: ${detail.join(" / ")}`);
          }
        }
    }
    expect(seen).toBeGreaterThan(0);
    expect([...wrong].slice(0, 5)).toEqual([]);
  });

  it("Power Surge is on one line, with what it added", () => {
    const s = heroes("class.mage", 4).map((h) => derive(getContent(), h)).find((x) => x.rollOptions.some((o) => o.label.startsWith("Power Surge")));
    const spell = s?.spells.known.find((k) => k.def.name === "Arc Lightning");
    if (!s || !spell?.def.roll) throw new Error("no Arc Lightning");
    const options = optionsFor(s, "attack", { action: spell.def.id, tags: ["spell"] }, {});
    const surge = options.find((o) => o.option.label.startsWith("Power Surge"));
    const action = { id: spell.def.id, name: spell.def.name, roll: { kind: "damage", dice: { groups: [{ count: 3, sides: 8, tens: false }], flat: 0 }, formula: "3d8", canMiss: true, canCrit: true, vicious: 0 } } as unknown as RollRequest["action"];
    const req: RollRequest = { kind: "attack", label: "Arc Lightning", action, advantage: 1, rushed: 0, toggles: [surge?.option.id ?? ""], options };
    const faces = [6, 4, 3, 2, 9];
    const { detail, total } = describeRoll(performRoll(s, req, () => faces.shift() ?? 1), req);
    expect(detail).toEqual(["Advantage +1", "d8: 6★ 4 3 2✗", "Power Surge (take 4 lightning damage): +9"]);
    expect(total).toBe(22);
  });
});
