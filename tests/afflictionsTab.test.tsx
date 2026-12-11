// The Combat tab lists a Hexbinder's Afflictions (user request 2026-12-10).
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
    const section = document.querySelector('details.sheet-section[aria-label="Afflictions"]') as HTMLElement | null;
    if (!section) throw new Error("no Afflictions section");
    expect(within(section).getByText("Withered")).toBeTruthy();
    expect(within(section).getByText(/first attack each round against a friendly creature/)).toBeTruthy();
    expect(within(section).getByText("Frenzied")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Afflictions rules" })).toBeTruthy();
  });
});
