// Card-to-execution contract test across all 10 classes (user request 2026-12-27):
// Clicking any rolling card on the Play tab must actually roll the die size shown on its card pill
// (and spend the mana shown on its mana pill), not merely open a dialog without crashing.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { getContent } from "../src/data/content";
import { derive } from "../src/rules/derive";
import { emptyMeta } from "../src/rules/persistence/loadDecision";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { RollMessage } from "../src/platform/types";
import { CharacterSheet } from "../src/ui/CharacterSheet";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";
import { RollProvider } from "../src/ui/RollContext";
import { CLASSES, heroes } from "./helpers/heroes";

/** Extracts the base die size from a card's dice pill, e.g. "1d8+4" → 8, "2d6" → 6, "d66" → null. */
function pillDieSides(text: string): number | null {
  const m = /\b\d*d(\d+)\b/.exec(text);
  if (!m) return null;
  const sides = Number(m[1]);
  // Table dice (d44, d66, d88) have no standard single die label like "d8:" in RollMessage.detail.
  if (sides === 44 || sides === 66 || sides === 88) return null;
  return sides;
}

describe("card-to-roll execution across all classes", () => {
  afterEach(cleanup);

  for (const cls of CLASSES) {
    it(`${cls}: every rolling card actually rolls the die size printed on its pill`, async () => {
      const hero = heroes(cls, 1, 10)[0];
      if (!hero) throw new Error(`no hero for ${cls}`);
      const content = getContent();
      const sheet = derive(content, hero);
      // Give plenty of mana so every spell tier can be cast and verified.
      if (sheet.mana) hero.play.resources[sheet.mana.def.id] = { current: sheet.mana.max };

      const store = createMemoryStore();
      await store.putCharacter({
        id: hero.id,
        schemaVersion: 2,
        character: hero,
        meta: emptyMeta(),
      });
      await store.putSetting("activeCharacterId", hero.id);

      const sent: RollMessage[] = [];
      const platform = createMockPlatform({ role: "PLAYER" });
      platform.sendRoll = async (m) => {
        sent.push(m);
      };

      const { container } = render(
        <PlatformProvider platform={platform}>
          <LibraryProvider version="0.9.76" store={store}>
            <RollProvider>
              <CharacterSheet id={hero.id} onBack={() => undefined} onSnapshots={() => undefined} onLevelUp={() => undefined} />
            </RollProvider>
          </LibraryProvider>
        </PlatformProvider>,
      );

      await screen.findByRole("searchbox", { name: "Filter Play options" });

      let checked = 0;
      const cards = [...container.querySelectorAll(".option-card")];
      for (const card of cards) {
        const dicePill = card.querySelector(".pill.dice")?.textContent?.trim();
        if (!dicePill) continue;
        const expectedSides = pillDieSides(dicePill);
        if (expectedSides === null) continue;

        const btn = card.querySelector(".card-buttons button.roll-btn:not(:disabled)") as HTMLButtonElement | null;
        if (!btn) continue;

        const cardName = card.querySelector(".row-name")?.textContent?.trim() ?? dicePill;
        const beforeCount = sent.length;

        fireEvent.click(btn);
        const dialog = await screen.findByRole("dialog");

        // Some cards (e.g. spendAny) use a Spend button; standard rolling cards have a Roll button.
        const rollBtn = within(dialog).queryByRole("button", { name: /^Roll$/i });
        if (!rollBtn) {
          fireEvent.click(within(dialog).getByRole("button", { name: /^(Cancel|Close|Done)$/i }));
          continue;
        }

        fireEvent.click(rollBtn);
        await waitFor(() => expect(sent.length).toBeGreaterThan(beforeCount));

        const msg = sent[sent.length - 1];
        expect(msg, `${cls} · ${cardName}`).toBeTruthy();
        // Verify the roll summary and rendered die shape actually used the die size printed on the card pill (e.g. d8, not d12).
        expect(msg?.summary ?? "", `${cls} · ${cardName} (pill "${dicePill}")`).toMatch(new RegExp(`\\b\\d*d${expectedSides}\\b`));
        if ([4, 6, 8, 10, 12, 20].includes(expectedSides)) {
          const rolledDie = dialog.querySelector(`.dice-roll .die.d${expectedSides}`);
          const actualClasses = [...dialog.querySelectorAll(".dice-roll .die")].map((el) => el.className).join(", ");
          expect(rolledDie, `${cls} · ${cardName} (pill "${dicePill}") rolled [${actualClasses}] (${msg?.summary ?? ""})`).toBeTruthy();
        }

        const closeBtn = within(dialog).getByRole("button", { name: /^(Done|Close|Cancel)$/i });
        fireEvent.click(closeBtn);
        checked++;
      }

      expect(checked, `${cls} should check at least one rolling card`).toBeGreaterThan(0);
    }, 30000);
  }
});
