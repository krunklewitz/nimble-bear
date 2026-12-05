// Checks the GM's private monster files (made by scripts/extract-monsters.mjs into the
// git-ignored private/ folder) load cleanly into the app. Skipped where they don't exist,
// e.g. on any machine without the books. Contains no monster data itself.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "../src/platform/files";
import { parseCampaignFile } from "../src/rules/persistence/campaign";

const dir = join(process.cwd(), "private", "monsters");
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".nimble-monsters.json")) : [];

describe.skipIf(files.length === 0)("private monster files", () => {
  for (const f of files) {
    it(`${f} loads with every monster valid and unique ids`, async () => {
      const parsed = await parseCampaignFile(readFileSync(join(dir, f), "utf8"), sha256Hex);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok || parsed.kind !== "monsters") return;
      expect(parsed.skipped).toEqual([]);
      // The extracted books: the GMG file holds only the GMG's own monsters (31), the rest come from
      // Monsters & More. Hand-converted files (rotf: 5e monsters) can hold just a few.
      const least = f.startsWith("gmg.") ? 26 : f.startsWith("mm.") ? 51 : 1;
      expect(parsed.monsters.length).toBeGreaterThanOrEqual(least);
      expect(new Set(parsed.monsters.map((m) => m.id)).size).toBe(parsed.monsters.length);
    });
  }
  it.skipIf(!files.includes("gmg.nimble-monsters.json") || !files.includes("mm.nimble-monsters.json"))("the GMG file leaves out every monster Monsters & More has", () => {
    const names = (f: string) => (JSON.parse(readFileSync(join(dir, f), "utf8")) as { monsters: { name: string }[] }).monsters.map((m) => m.name.trim().toLowerCase());
    const mm = new Set(names("mm.nimble-monsters.json"));
    expect(names("gmg.nimble-monsters.json").filter((n) => mm.has(n))).toEqual([]);
  });
});
