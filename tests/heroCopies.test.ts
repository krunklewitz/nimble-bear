// Heroes players send the GM (user request, v0.8.0): split into broadcast-sized parts, checked,
// kept on the GM's device (newest copy of each hero), and carried in the campaign file.
import { describe, expect, it } from "vitest";
import { HeroCopies, heroPayload, knownHeroes, knownHeroFor, MAX_HERO_COPIES, readHeroPayload, readStoredCopies, storedForm } from "../src/app/heroCopies";
import { MAX_PARTS, PART_CHARS, parsePart, Reassembler, splitText } from "../src/platform/chunks";
import { createMockPlatform } from "../src/platform/mock";
import { createMemoryStore } from "../src/platform/storage/memory";
import { buildCampaignFile, newCampaign, parseCampaignFile } from "../src/rules/persistence/campaign";
import { CURRENT_SCHEMA_VERSION } from "../src/rules/persistence/migrations";
import { nodeHash, sampleCharacter } from "./helpers/sample";

const hero = (id: string, revision: number, name = "Pip") => ({ ...sampleCharacter(), id, revision, name, updatedAt: `2026-11-30T10:00:0${revision}.000Z` });

describe("splitting heroes into broadcast parts (16KB limit)", () => {
  it("puts parts back together in any order, per sender", () => {
    const text = "x".repeat(PART_CHARS * 2 + 5);
    const parts = splitText("m1", text);
    expect(parts?.length).toBe(3);
    const r = new Reassembler();
    const [a, b, c] = parts ?? [];
    if (!a || !b || !c) throw new Error("parts");
    expect(r.add("alice", c)).toBeNull();
    expect(r.add("bob", a)).toBeNull(); // another sender's part doesn't complete Alice's
    expect(r.add("alice", a)).toBeNull();
    expect(r.add("alice", b)).toBe(text);
  });
  it("a short text is one part; a huge one isn't sent", () => {
    expect(splitText("m", "hi")).toEqual([{ v: 1, id: "m", i: 0, n: 1, t: "hi" }]);
    expect(splitText("m", "x".repeat(PART_CHARS * MAX_PARTS + 1))).toBeNull();
  });
  it("each part stays under 16KB as sent", () => {
    for (const p of splitText("m", "é\"\\".repeat(PART_CHARS)) ?? []) expect(new TextEncoder().encode(JSON.stringify(p)).length).toBeLessThan(16_000);
  });
  it("ignores bad parts from other clients", () => {
    expect(parsePart({ v: 1, id: "m", i: 3, n: 2, t: "" })).toBeUndefined();
    expect(parsePart({ v: 1, id: "m", i: 0, n: 99, t: "" })).toBeUndefined();
    expect(parsePart({ v: 1, id: "m", i: 0, n: 1, t: "x".repeat(PART_CHARS + 1) })).toBeUndefined();
    expect(parsePart("hello")).toBeUndefined();
  });
  it("drops a message whose parts stop coming", () => {
    let now = 0;
    const r = new Reassembler(() => now, 1000);
    const [a, b] = splitText("m", "y".repeat(PART_CHARS + 1)) ?? [];
    if (!a || !b) throw new Error("parts");
    r.add("p", a);
    now = 5000;
    expect(r.add("p", b)).toBeNull();
  });
});

describe("checking a hero that arrives", () => {
  it("reads what a player sends", () => {
    const r = readHeroPayload(JSON.parse(JSON.stringify(heroPayload(hero("c1", 1), "Sam", "t"))), "2026-11-30T11:00:00.000Z");
    expect(r.ok && r.copy).toMatchObject({ characterId: "c1", playerName: "Sam", receivedAt: "2026-11-30T11:00:00.000Z" });
  });
  it("refuses bad data and heroes from a newer version", () => {
    expect(readHeroPayload({ v: 1, kind: "nimble-bear/hero", schemaVersion: CURRENT_SCHEMA_VERSION, character: { name: 3 } }, "t").ok).toBe(false);
    expect(readHeroPayload({ v: 1, kind: "nimble-bear/hero", schemaVersion: CURRENT_SCHEMA_VERSION + 1, character: hero("c", 1) }, "t").ok).toBe(false);
    expect(readHeroPayload({ v: 1, kind: "something-else" }, "t").ok).toBe(false);
  });
});

describe("the GM's copies", () => {
  it("keeps the newest copy of each hero and survives reopening", async () => {
    const store = createMemoryStore();
    const copies = await HeroCopies.open(store);
    const copy = (c: ReturnType<typeof hero>, at: string) => ({ characterId: c.id, playerName: "Sam", receivedAt: at, character: c });
    expect(await copies.save([copy(hero("c1", 2), "2026-11-30T11:00:00Z")])).toBe(1);
    expect(await copies.save([copy(hero("c1", 1), "2026-11-30T12:00:00Z")])).toBe(0); // older version, arrived later
    expect(copies.get("c1")?.character.revision).toBe(2);
    expect(await copies.save([copy(hero("c1", 3), "2026-11-30T13:00:00Z")])).toBe(1);
    const again = await HeroCopies.open(store);
    expect(again.get("c1")?.character.revision).toBe(3);
    await again.remove("c1");
    expect((await HeroCopies.open(store)).list()).toEqual([]);
  });
  it("keeps at most the newest copies", async () => {
    const copies = await HeroCopies.open(createMemoryStore());
    await copies.save(Array.from({ length: MAX_HERO_COPIES + 5 }, (_, i) => ({ characterId: `c${i}`, playerName: "", receivedAt: `2026-11-30T10:${String(i % 60).padStart(2, "0")}:00Z`, character: hero(`c${i}`, 1) })));
    expect(copies.list().length).toBe(MAX_HERO_COPIES);
  });
  it("lists sent copies and this computer's heroes once each, the later version winning", () => {
    const sent = [{ characterId: "c1", playerName: "Sam", receivedAt: "2026-11-30T12:00:00Z", character: hero("c1", 5) }];
    const list = knownHeroes(sent, [hero("c1", 4), hero("c2", 1, "Brakka")]);
    expect(list.map((h) => [h.name, h.from])).toEqual([
      ["Brakka", "local"],
      ["Pip", "player"],
    ]);
    // The same version on both: this computer's.
    expect(knownHeroes(sent, [hero("c1", 5)])[0]?.from).toBe("local");
    expect(knownHeroFor({ name: " pip " }, list)?.characterId).toBe("c1");
    expect(knownHeroFor({ characterId: "c2", name: "Someone" }, list)?.name).toBe("Brakka");
  });
});

describe("hero copies in the campaign file", () => {
  it("are carried outside the campaign and its checksum", async () => {
    const c = newCampaign("camp", "2026-11-30T00:00:00Z");
    const copies = [{ characterId: "c1", playerName: "Sam", receivedAt: "2026-11-30T12:00:00Z", character: hero("c1", 2) }];
    const plain = await buildCampaignFile(c, "test", "2026-11-30", nodeHash);
    const withHeroes = await buildCampaignFile(c, "test", "2026-11-30", nodeHash, storedForm(copies));
    expect(withHeroes.checksum).toBe(plain.checksum);
    const parsed = await parseCampaignFile(withHeroes.text, nodeHash);
    if (!parsed.ok || parsed.kind !== "campaign") throw new Error("not a campaign");
    expect(parsed.checksumMatches).toBe(true);
    expect(readStoredCopies(parsed.heroes)).toEqual(copies);
    const none = await parseCampaignFile(plain.text, nodeHash);
    expect(none.ok && none.kind === "campaign" && none.heroes).toEqual([]);
  });
});

describe("the browser-tab stand-in", () => {
  it("passes a sent hero and a request straight back", async () => {
    const p = createMockPlatform();
    const got: unknown[] = [];
    let asked = 0;
    p.onHeroSheet((x) => got.push(x));
    p.onHeroSheetRequest(() => asked++);
    await p.requestHeroSheets();
    expect(await p.sendHeroSheet(heroPayload(hero("c1", 1), "Sam", "t"))).toBe(true);
    expect(asked).toBe(1);
    expect(readHeroPayload(got[0], "t").ok).toBe(true);
  });
});
