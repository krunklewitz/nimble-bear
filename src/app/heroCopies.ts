// Heroes players send the GM, so the GM can look at their sheets in and out of combat. No React.
//
// A player's open hero is sent as a broadcast message (platform: sendHeroSheet) when it changes
// and when the GM asks. The GM's copy of the app keeps the newest copy of each hero on this device
// (its own storage slot, apart from the campaign, so receiving heroes never adds Undo steps or
// "unsaved changes") and adds them to the campaign file, so another computer gets them too.
//
// Everything received is checked: it must be a character this build can read (migrations.ts).
import { CURRENT_SCHEMA_VERSION, migrateCharacter } from "../rules/persistence/migrations";
import type { Character } from "../rules/persistence/character";
import type { CharacterStore } from "../platform/storage/types";

const KEY = "heroCopies";
/** The most heroes kept (oldest dropped first). */
export const MAX_HERO_COPIES = 60;
export const HERO_PAYLOAD_KIND = "nimble-bear/hero";

export interface HeroCopy {
  characterId: string;
  /** The Owlbear name of the player who sent it. */
  playerName: string;
  /** When this device got it. */
  receivedAt: string;
  character: Character;
}

/** What a player sends: their character, as saved. */
export function heroPayload(character: Character, playerName: string, sentAt: string): unknown {
  return { v: 1, kind: HERO_PAYLOAD_KIND, schemaVersion: CURRENT_SCHEMA_VERSION, playerName, sentAt, character };
}

/** A hero from another client, or why it can't be used (a newer version, bad data). */
export function readHeroPayload(d: unknown, receivedAt: string): { ok: true; copy: HeroCopy } | { ok: false; error: string } {
  if (typeof d !== "object" || d === null) return { ok: false, error: "not a hero" };
  const p = d as Record<string, unknown>;
  if (p["v"] !== 1 || p["kind"] !== HERO_PAYLOAD_KIND || typeof p["schemaVersion"] !== "number") return { ok: false, error: "not a hero" };
  const m = migrateCharacter(p["character"], p["schemaVersion"]);
  if (!m.ok) return { ok: false, error: m.error };
  const playerName = typeof p["playerName"] === "string" ? p["playerName"].slice(0, 80) : "";
  return { ok: true, copy: { characterId: m.character.id, playerName, receivedAt, character: m.character } };
}

/** Stored or file copies: each one checked the same way; bad ones are skipped. */
export function readStoredCopies(list: unknown): HeroCopy[] {
  if (!Array.isArray(list)) return [];
  const out: HeroCopy[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const c = item as Record<string, unknown>;
    const r = readHeroPayload({ v: 1, kind: HERO_PAYLOAD_KIND, schemaVersion: typeof c["schemaVersion"] === "number" ? c["schemaVersion"] : CURRENT_SCHEMA_VERSION, playerName: c["playerName"], character: c["character"] }, typeof c["receivedAt"] === "string" ? c["receivedAt"] : "");
    if (r.ok) out.push(r.copy);
  }
  return out;
}

/** Copies as they're stored and put in campaign files (with the character format version). */
export function storedForm(copies: HeroCopy[]): unknown[] {
  return copies.map((c) => ({ ...c, schemaVersion: CURRENT_SCHEMA_VERSION }));
}

/** Is `a` a newer copy of the hero than `b`? By the character's own change counter, then time. */
function newer(a: HeroCopy, b: HeroCopy): boolean {
  if (a.character.revision !== b.character.revision) return a.character.revision > b.character.revision;
  return a.character.updatedAt > b.character.updatedAt || (a.character.updatedAt === b.character.updatedAt && a.receivedAt > b.receivedAt);
}

export class HeroCopies {
  private copies: HeroCopy[];
  private readonly listeners = new Set<() => void>();
  private version = 0;
  private writing: Promise<void> = Promise.resolve();

  private constructor(
    private readonly store: CharacterStore,
    copies: HeroCopy[],
  ) {
    this.copies = copies;
  }

  static async open(store: CharacterStore): Promise<HeroCopies> {
    let list: unknown = [];
    try {
      const raw = await store.getSetting(KEY);
      if (raw !== undefined) list = JSON.parse(raw);
    } catch {
      list = [];
    }
    return new HeroCopies(store, readStoredCopies(list));
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getVersion = (): number => this.version;

  /** Newest first. */
  list(): HeroCopy[] {
    return [...this.copies].sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1));
  }
  get(characterId: string): HeroCopy | undefined {
    return this.copies.find((c) => c.characterId === characterId);
  }

  /** Keeps these copies where they're newer than what's here. Returns how many were kept. */
  async save(incoming: HeroCopy[]): Promise<number> {
    let kept = 0;
    const next = [...this.copies];
    for (const c of incoming) {
      const i = next.findIndex((x) => x.characterId === c.characterId);
      const old = i >= 0 ? next[i] : undefined;
      if (old && !newer(c, old) && old.playerName === c.playerName) continue;
      if (old && !newer(c, old)) {
        // Same hero, sent again unchanged: only note who sent it.
        next[i] = { ...old, playerName: c.playerName || old.playerName };
        continue;
      }
      if (i >= 0) next[i] = c;
      else next.push(c);
      kept++;
    }
    next.sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1));
    this.copies = next.slice(0, MAX_HERO_COPIES);
    await this.persist();
    return kept;
  }

  async remove(characterId: string): Promise<void> {
    this.copies = this.copies.filter((c) => c.characterId !== characterId);
    await this.persist();
  }

  private async persist(): Promise<void> {
    const snapshot = this.copies;
    this.version += 1;
    for (const l of this.listeners) l();
    const write = async () => {
      if (snapshot !== this.copies) return;
      try {
        await this.store.putSetting(KEY, JSON.stringify(storedForm(snapshot)));
      } catch {
        // Copies come back the next time players send their heroes.
      }
    };
    this.writing = this.writing.then(write, write);
    await this.writing;
  }
}

/** A hero the GM can look at: a copy a player sent, or a hero on this computer. */
export interface KnownHero {
  characterId: string;
  name: string;
  character: Character;
  /** "player": sent by `playerName`; "local": in this computer's character list. */
  from: "player" | "local";
  playerName: string;
  /** When the copy arrived, or when the local hero last changed. */
  asOf: string;
}

/** Every hero the GM can look at, one per character (the newer of a sent copy and a local one), by name. */
export function knownHeroes(copies: HeroCopy[], local: Character[]): KnownHero[] {
  const byId = new Map<string, KnownHero>();
  for (const c of local) byId.set(c.id, { characterId: c.id, name: c.name, character: c, from: "local", playerName: "", asOf: c.updatedAt });
  for (const c of copies) {
    const mine = byId.get(c.characterId);
    const sent: KnownHero = { characterId: c.characterId, name: c.character.name, character: c.character, from: "player", playerName: c.playerName, asOf: c.receivedAt };
    // A sent copy wins only when it's a later version than the one on this computer.
    const later = mine && (c.character.revision !== mine.character.revision ? c.character.revision > mine.character.revision : c.character.updatedAt > mine.character.updatedAt);
    if (!mine || later) byId.set(c.characterId, sent);
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The known hero for a tracker hero row: by character id, else by name (any case). */
export function knownHeroFor(row: { characterId?: string | undefined; name: string }, heroes: KnownHero[]): KnownHero | undefined {
  const norm = (s: string) => s.trim().toLowerCase();
  return (row.characterId ? heroes.find((h) => h.characterId === row.characterId) : undefined) ?? heroes.find((h) => norm(h.name) === norm(row.name));
}
