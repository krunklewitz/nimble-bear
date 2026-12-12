// The Play tab lists a Hexbinder's Afflictions (user request 2026-12-10); since sheet v3 (layout A) on Hex's card,
// the attack that applies them, with their rule shown beside them.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { getContent } from "../src/data/content";
import { derive } from "../src/rules/derive";
import { createMockPlatform } from "../src/platform/mock";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { PlayTab } from "../src/ui/sheet/PlayTab";
import { heroes } from "./helpers/heroes";

describe("Afflictions on the Combat tab", () => {
  afterEach(cleanup);
  it("shows each known Affliction with its text, and the rule behind Rules", () => {
    const hero = heroes("class.hexbinder", 1, 1)[0];
    if (!hero) throw new Error("no hero");
    render(
      <PlatformProvider platform={createMockPlatform()}>
        <div className="sheet">
          <PlayTab sheet={derive(getContent(), hero)} character={hero} update={() => undefined} onRoll={() => undefined} />
        </div>
      </PlatformProvider>,
    );
    const hex = screen.getByText("Hex").closest("li") as HTMLElement;
    const section = within(hex).getByRole("group", { name: "Afflictions" });
    expect(within(section).getByText("Withered")).toBeTruthy();
    expect(within(section).getByText(/first attack each round against a friendly creature/)).toBeTruthy();
    expect(within(section).getByText("Frenzied")).toBeTruthy();
    // The rule that governs them, with its source.
    expect(within(section).getByText(/Afflict 1 creature at a time, with up to INT/)).toBeTruthy();
    expect(within(section).getByText(/Hexbinder 3\.0 p\.6/)).toBeTruthy();
    // The closed card says how many there are.
    expect(within(hex).getByText(/^\d+ Afflictions$/)).toBeTruthy();
  });
});
