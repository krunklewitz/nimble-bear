// Every bonus in the roll window says what it does to the roll and when, not only its name (user request 2026-12-18).
import { describe, expect, it } from "vitest";
import { optionTitle } from "../src/app/rolls";
import { getContent } from "../src/data/content";
import { derive } from "../src/rules/derive";
import { CLASSES, heroes } from "./helpers/heroes";

describe("bonuses in the roll window", () => {
  it.each(CLASSES)("%s: every bonus reads \"Name: what it does\"", (cls) => {
    for (const c of heroes(cls, 6)) {
      for (const o of derive(getContent(), c).rollOptions) expect(optionTitle(o), o.label).toMatch(/^[^:]+: \S/);
    }
  }, 60000);

  it("the Hunter's shots say what they do, like Hunter's Mark", () => {
    const all = heroes("class.hunter", 10).flatMap((c) => derive(getContent(), c).rollOptions);
    const title = (label: string) => optionTitle(all.find((o) => o.label === label) ?? { label: "missing" });
    expect(title("Addling Arrow")).toBe("Addling Arrow: ranged; their next attack must be against the closest other creature, at random; can’t miss");
    expect(title("Come Get Some!: Taunted")).toBe("Come Get Some!: the target is Taunted by you until the end of their next turn; can’t miss");
    expect(title("Hunter’s Mark: advantage vs your Quarry")).toBe("Hunter’s Mark: advantage vs your Quarry");
    expect(title("Keen Eye, Steady Hand")).toBe("Keen Eye, Steady Hand: +WIL damage with Ranged weapons");
  }, 60000);
});
