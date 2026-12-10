// GM campaign persistence safety: failed writes, unreadable or newer stored data, older files.
import { afterEach, describe, expect, it, vi } from "vitest";
import { CampaignBook, isNewerVersion } from "../src/app/campaign";
import { sha256Hex } from "../src/platform/files";
import { createMemoryStore } from "../src/platform/storage/memory";
import type { CharacterStore } from "../src/platform/storage/types";
import type { Monster } from "../src/rules/persistence/campaign";

let n = 0;
const deps = (store: CharacterStore, appVersion = "0.6.1", retryMs = 10) => ({ store, hash: sha256Hex, now: () => new Date("2026-11-29T12:00:00Z"), newId: () => `id${++n}`, appVersion, dateStamp: () => "2026-11-29", retryMs });
const beast: Monster = { id: "m.beast", name: "Test Beast", level: "2", minion: false, hp: 20, armor: "none", abilities: [] };

/** A store whose campaign writes fail `failures` times, then work. */
function flakyStore(failures: number) {
  const store = createMemoryStore();
  let left = failures;
  const put = store.putSetting.bind(store);
  store.putSetting = async (k, v) => {
    if (k === "campaign" && left > 0) {
      left -= 1;
      throw new Error("Quota exceeded");
    }
    await put(k, v);
  };
  return store;
}
const stored = async (store: CharacterStore) => JSON.parse((await store.getSetting("campaign")) ?? "null") as { monsters: Monster[] } | null;

afterEach(() => vi.useRealTimers());

describe("campaign saving after a failed write", () => {
  it("keeps saving later changes, and reports the error until a save works", async () => {
    const store = flakyStore(1);
    // A long retry wait: with 10 ms the automatic retry could save (and clear the error) before the check below on a
    // slow machine (it failed now and then on GitHub). The retry itself is tested next.
    const book = await CampaignBook.open(deps(store, "0.6.1", 60_000));
    await book.update("Add beast", (d) => void d.monsters.push(beast));
    expect(book.saveError).toBe("Quota exceeded");
    // The next change is saved, and includes the earlier one.
    await book.update("Rename", (d) => void (d.name = "Frost"));
    expect(book.saveError).toBeNull();
    expect((await stored(store))?.monsters.map((m) => m.name)).toEqual(["Test Beast"]);
    book.close();
  });

  it("retries the latest state by itself after a short wait", async () => {
    vi.useFakeTimers();
    const store = flakyStore(2);
    const book = await CampaignBook.open(deps(store));
    await book.update("Add beast", (d) => void d.monsters.push(beast));
    expect(book.saveError).toBe("Quota exceeded");
    await vi.advanceTimersByTimeAsync(10); // first retry fails too
    expect(book.saveError).toBe("Quota exceeded");
    await vi.advanceTimersByTimeAsync(20); // backoff doubles, then it works
    await book.flush();
    expect(book.saveError).toBeNull();
    expect((await stored(store))?.monsters).toHaveLength(1);
    const again = await CampaignBook.open(deps(store));
    expect(again.get().monsters.map((m) => m.id)).toEqual(["m.beast"]);
    book.close();
  });

  it("never rejects a change because the write failed (callers use void book.update)", async () => {
    const store = createMemoryStore();
    const book = await CampaignBook.open(deps(store));
    store.putSetting = async () => {
      throw new Error("nope");
    };
    await expect(book.update("Add beast", (d) => void d.monsters.push(beast))).resolves.toBeUndefined();
    expect(book.get().monsters).toHaveLength(1);
    book.close();
  });
});

describe("a stored campaign this build can't read", () => {
  it("is kept in its own slot, and loading a file afterwards doesn't wipe the earlier backup", async () => {
    const store = createMemoryStore();
    const first = await CampaignBook.open(deps(store));
    await first.update("Add beast", (d) => void d.monsters.push(beast));
    // A good backup exists (from an earlier load).
    await store.putSetting("campaign:previous", JSON.stringify({ ...first.get(), name: "Backup" }));
    // The stored campaign gets damaged, written by the same version.
    await store.putSetting("campaign", '{"broken": true}');

    const book = await CampaignBook.open(deps(store));
    expect(book.loadError).toMatch(/couldn't be read/);
    expect(book.get().monsters).toEqual([]);
    const kept = await book.unreadableCopies();
    expect(kept).toHaveLength(1);
    expect(kept[0]?.raw).toBe('{"broken": true}');
    expect(kept[0]?.writtenBy).toBe("0.6.1");

    // Loading a campaign file into the blank campaign keeps the earlier backup.
    const file = await first.buildFile();
    const plan = await book.prepareImport(file.text);
    if (plan.kind !== "campaign") throw new Error("expected a campaign");
    await book.useCampaign(plan.campaign, plan.checksum);
    expect(JSON.parse((await store.getSetting("campaign:previous")) ?? "{}").name).toBe("Backup");
    expect(await book.unreadableCopies()).toHaveLength(1);

    // And the backup can be brought back.
    expect(await book.restorePrevious()).toBe(true);
    expect(book.get().name).toBe("Backup");
  });

  it("restorePrevious says no (instead of throwing) when the backup is damaged", async () => {
    const store = createMemoryStore();
    const book = await CampaignBook.open(deps(store));
    await store.putSetting("campaign:previous", "not json");
    expect(await book.restorePrevious()).toBe(false);
  });

  it("isn't treated as broken when a newer version saved it: nothing is overwritten", async () => {
    const store = createMemoryStore();
    const newer = await CampaignBook.open(deps(store, "0.7.0"));
    await newer.update("Add beast", (d) => void d.monsters.push(beast));
    // The newer version added a field this build doesn't know.
    const raw = JSON.stringify({ ...newer.get(), futureField: 1 });
    await store.putSetting("campaign", raw);

    const old = await CampaignBook.open(deps(store, "0.6.1"));
    expect(old.newerVersion).toBe("0.7.0");
    expect(old.newerVersionMessage()).toMatch(/Reload/);
    expect(old.loadError).toBeNull();
    await expect(old.update("Edit", (d) => void (d.name = "x"))).rejects.toThrow(/newer version/);
    expect(await store.getSetting("campaign")).toBe(raw);
    expect(await old.unreadableCopies()).toEqual([]);
  });

  it("compares dotted versions", () => {
    expect(isNewerVersion("0.7.0", "0.6.10")).toBe(true);
    expect(isNewerVersion("0.6.10", "0.6.9")).toBe(true);
    expect(isNewerVersion("0.6.1", "0.6.1")).toBe(false);
    expect(isNewerVersion("test", "0.6.1")).toBe(false);
  });
});

describe("loading a campaign file", () => {
  it("warns when the file is older than this device's copy of the same campaign", async () => {
    const store = createMemoryStore();
    const book = await CampaignBook.open(deps(store));
    await book.update("Add beast", (d) => void d.monsters.push(beast));
    const file = await book.buildFile();
    await book.update("Rename", (d) => void (d.name = "Later"));
    const plan = await book.prepareImport(file.text);
    if (plan.kind !== "campaign") throw new Error("expected a campaign");
    expect(plan.sameCampaign).toBe(true);
    expect(plan.olderThanDevice).toBe(true);
    expect(plan.device.revision).toBe(book.get().revision);

    const other = await CampaignBook.open(deps(createMemoryStore()));
    const plan2 = await other.prepareImport(file.text);
    if (plan2.kind !== "campaign") throw new Error("expected a campaign");
    expect(plan2.sameCampaign).toBe(false);
    expect(plan2.olderThanDevice).toBe(false);
  });
});
