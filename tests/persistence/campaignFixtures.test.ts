// Campaign files keep fixture files for every campaign format version forever, like character
// files (tests/persistence/fixtures.test.ts). They live in tests/fixtures/saves/campaign/vN/ so
// the character fixture test doesn't read them. Regenerate the current one with UPDATE_FIXTURES=1.
// Made-up monsters only (no book data in the repository).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CampaignBook } from "../../src/app/campaign";
import { createMemoryStore } from "../../src/platform/storage/memory";
import { buildCampaignFile, CAMPAIGN_SCHEMA_VERSION, newCampaign, parseCampaignFile, type Campaign } from "../../src/rules/persistence/campaign";
import { addCondition, damageCombatant, setReveal, startEncounter } from "../../src/rules/tracker";
import { nodeHash } from "../helpers/sample";

const root = join(__dirname, "..", "fixtures", "saves", "campaign");
const jsonFiles = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : []);

/** A campaign using every optional field (legendary, last stand, reveals, token links, hero links). */
export function sampleCampaign(): Campaign {
  const c = newCampaign("campaign.sample", "2026-11-29T12:00:00.000Z");
  c.name = "Sample Campaign ✨";
  c.revision = 12;
  c.monsters.push(
    { id: "m.sample-imp", name: "Sample Imp", level: "1/2", minion: false, size: "Small", hp: 12, armor: "none", speed: "6, Fly 8", saves: "DEX+", abilities: [{ name: "Poke", text: "1d6+1." }, { name: "• Hidden Trick", text: "Teleport 4." }], notes: "Made up for tests.", source: "Test", group: "Imps", type: "fiend" },
    { id: "m.sample-guard", name: "Sample Guard", level: "3", minion: false, hp: 30, armor: "medium", abilities: [] },
    { id: "m.sample-minion", name: "Sample Minion", level: "1/3", minion: true, armor: "none", abilities: [] },
    { id: "m.sample-boss", name: "Sample Boss", level: "4", minion: false, armor: "heavy", abilities: [{ name: "Smash", text: "2d8." }], legendary: "Legendary", hpPerHero: 25, lastStandHpPerHero: 6 },
    { id: "m.sample-solo", name: "Sample Solo", level: "2", minion: false, hp: 50, armor: "none", abilities: [], legendary: "Solo", lastStandHp: 20 },
  );
  c.encounters.push(
    { id: "encounter.1", name: "Ambush", heroLevels: [3, 3, 4], monsters: [{ monsterId: "m.sample-imp", count: 2 }, { monsterId: "m.sample-minion", count: 3 }], notes: "Near the road." },
    { id: "encounter.2", name: "Boss", heroLevels: [3, 3, 4], monsters: [{ monsterId: "m.sample-boss", count: 1 }, { monsterId: "m.sample-solo", count: 1 }] },
  );
  let n = 0;
  startEncounter(c, "encounter.2", [{ name: "Pip", characterId: "char.pip" }, "Brakka"], () => `combatant.${++n}`);
  const boss = c.tracker.combatants.find((x) => x.monsterId === "m.sample-boss");
  if (boss) {
    damageCombatant(c, boss.id, 30, true);
    addCondition(c, boss.id, "Prone");
    setReveal(c, boss.id, { name: true, status: true, conditions: true, abilities: ["Smash"] });
    boss.tokenId = "token.abc";
  }
  c.tracker.round = 2;
  return c;
}

describe("campaign file fixtures", () => {
  it("regenerates the current-version fixture only when asked (UPDATE_FIXTURES=1)", async () => {
    if (process.env["UPDATE_FIXTURES"] !== "1") return;
    const dir = join(root, `v${CAMPAIGN_SCHEMA_VERSION}`);
    mkdirSync(dir, { recursive: true });
    const { text } = await buildCampaignFile(sampleCampaign(), "fixture", "2026-11-29T12:00:00.000Z", nodeHash);
    writeFileSync(join(dir, "sample-campaign.nimble-campaign.json"), text);
  });

  it("has fixtures for every campaign format up to the current one", () => {
    for (let v = 1; v <= CAMPAIGN_SCHEMA_VERSION; v++) expect(jsonFiles(join(root, `v${v}`)).length, `no campaign fixtures for format v${v}`).toBeGreaterThan(0);
  });

  for (let v = 1; v <= CAMPAIGN_SCHEMA_VERSION; v++) {
    for (const f of jsonFiles(join(root, `v${v}`))) {
      it(`loads v${v}/${f} with the current app, and through a campaign book`, async () => {
        const text = readFileSync(join(root, `v${v}`, f), "utf8");
        const parsed = await parseCampaignFile(text, nodeHash);
        expect(parsed.ok, parsed.ok ? "" : parsed.error).toBe(true);
        if (!parsed.ok || parsed.kind !== "campaign") throw new Error("not a campaign");
        expect(parsed.checksumMatches).toBe(true);
        expect(parsed.campaign.monsters.length).toBeGreaterThan(0);

        const book = await CampaignBook.open({ store: createMemoryStore(), hash: nodeHash, now: () => new Date("2026-11-29T13:00:00Z"), newId: () => "x", appVersion: "test", dateStamp: () => "2026-11-29" });
        const plan = await book.prepareImport(text);
        if (plan.kind !== "campaign") throw new Error("not a campaign");
        await book.useCampaign(plan.campaign, plan.checksum);
        expect(book.get()).toEqual(parsed.campaign);
        expect(book.isUnsaved()).toBe(false);
      });
    }
  }

  it("the sample still matches the current fixture (run with UPDATE_FIXTURES=1 after a deliberate change)", async () => {
    const file = join(root, `v${CAMPAIGN_SCHEMA_VERSION}`, "sample-campaign.nimble-campaign.json");
    const parsed = await parseCampaignFile(readFileSync(file, "utf8"), nodeHash);
    if (!parsed.ok || parsed.kind !== "campaign") throw new Error("not a campaign");
    expect(parsed.campaign).toEqual(sampleCampaign());
  });
});
