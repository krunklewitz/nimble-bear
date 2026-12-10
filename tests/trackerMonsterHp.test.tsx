// Monster HP in the tracker (user request, v0.8.8; Lab 2026-12-09: HP only on the folded row, no HP bar or −1/+1), and
// one Damage box where a positive number is damage and a negative one healing (Enter applies).
// Made-up monsters only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { newCampaign, type Combatant } from "../src/rules/persistence/campaign";
import { App } from "../src/ui/App";
import { LibraryProvider } from "../src/ui/LibraryContext";
import { PlatformProvider } from "../src/ui/PlatformContext";

const monster = (id: string, extra: Partial<Combatant> = {}): Combatant => ({ id, kind: "monster", name: id, armor: "none", minion: false, done: false, defeated: false, conditions: [], hp: 20, hpMax: 40, ...extra });

async function tracker(...combatants: Combatant[]) {
  const c = newCampaign("camp", "2026-12-02T00:00:00Z");
  c.tracker = { active: true, round: 1, combatants };
  const store = createMemoryStore();
  await store.putSetting("campaign", JSON.stringify(c));
  render(
    <PlatformProvider platform={createMockPlatform({ role: "GM" })}>
      <LibraryProvider version="0.8.8" store={store}>
        <App version="0.8.8" />
      </LibraryProvider>
    </PlatformProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /^GM tools/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "Tracker" }));
}

const hp = (name: string) => screen.getByLabelText(new RegExp(`^${name}: HP`)).getAttribute("aria-label");
const enter = (name: string, value: string) => {
  const box = screen.getByRole("textbox", { name: `Damage to ${name}` });
  fireEvent.change(box, { target: { value } });
  fireEvent.keyDown(box, { key: "Enter" });
};

describe("monster HP in the tracker", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("nimble-bear-lab:welcome-seen", "1");
  });
  afterEach(cleanup);

  it("shows HP on the folded row only (no HP bar or −1 / +1 in the opened row); the Damage box changes it", async () => {
    await tracker(monster("Ogre"));
    const pill = screen.getByText("20/40");
    expect(pill.closest("summary")).toBeTruthy();
    expect(hp("Ogre")).toBe("Ogre: HP 20 of 40");
    expect(screen.queryByRole("button", { name: "Ogre loses 1 HP" })).toBeNull();
    expect(document.querySelector(".hp-track")).toBeNull();
    enter("Ogre", "1");
    await waitFor(() => expect(hp("Ogre")).toBe("Ogre: HP 19 of 40"));
    enter("Ogre", "-2");
    await waitFor(() => expect(hp("Ogre")).toBe("Ogre: HP 21 of 40"));
  });

  it("the HP turns orange at half HP or less, for any monster (like the map bar)", async () => {
    await tracker(monster("Ogre", { hp: 21 }));
    const pill = () => screen.getByLabelText(/^Ogre: HP/);
    expect(pill().classList.contains("low")).toBe(false);
    enter("Ogre", "1");
    await waitFor(() => expect(pill().classList.contains("low")).toBe(true));
  });

  it("one Damage box: positive damages (after armor), negative heals; no Damage or Heal buttons", async () => {
    await tracker(monster("Ogre", { armor: "medium" }));
    expect(screen.queryByRole("button", { name: "Damage" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Heal" })).toBeNull();
    enter("Ogre", "15"); // medium armor takes 10 off
    await waitFor(() => expect(hp("Ogre")).toBe("Ogre: HP 15 of 40"));
    enter("Ogre", "-5");
    await waitFor(() => expect(hp("Ogre")).toBe("Ogre: HP 20 of 40"));
    enter("Ogre", "−3"); // a typed minus sign works too
    await waitFor(() => expect(hp("Ogre")).toBe("Ogre: HP 23 of 40"));
    expect((screen.getByRole("textbox", { name: "Damage to Ogre" }) as HTMLInputElement).value).toBe("");
  });

  it("Ignore armor (a crit, or the text says so) skips armor; healing stops at max", async () => {
    await tracker(monster("Ogre", { armor: "heavy" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Ignore armor" }));
    enter("Ogre", "6");
    await waitFor(() => expect(hp("Ogre")).toBe("Ogre: HP 14 of 40"));
    enter("Ogre", "-99");
    await waitFor(() => expect(hp("Ogre")).toBe("Ogre: HP 40 of 40"));
  });

  it("minions: no HP bar, damage still defeats them, a negative number does nothing", async () => {
    await tracker(monster("Imp", { minion: true, hp: undefined, hpMax: undefined }));
    expect(screen.queryByLabelText(/^Imp: HP/)).toBeNull();
    enter("Imp", "-3");
    expect(screen.queryByText(/Imp ✝/)).toBeNull();
    enter("Imp", "1");
    expect(await screen.findByText(/Imp ✝/)).toBeTruthy();
  });
});
