// The character library: glue between pure rules (src/rules/persistence) and storage
// (src/platform/storage). No React. Owns autosave, file save/load, snapshots and
// migration of stored data. Persistence rules: DESIGN.md §5.3.
import { CharacterSchema, edit, newCharacter, type Character } from "../rules/persistence/character";
import { checksumOf, type Hasher } from "../rules/persistence/canonical";
import { buildCharacterFile, characterFileName, parseCharacterFile } from "../rules/persistence/fileFormat";
import { decideLoad, emptyMeta, type SaveMeta } from "../rules/persistence/loadDecision";
import { CURRENT_SCHEMA_VERSION, migrateCharacter } from "../rules/persistence/migrations";
import type { CharacterRecord, CharacterStore, SnapshotReason, SnapshotRecord } from "../platform/storage/types";

export const SNAPSHOTS_KEPT_PER_CHARACTER = 20;
export const UNDO_STEPS = 50;
const ACTIVE_KEY = "activeCharacterId";

export interface LibraryDeps {
  store: CharacterStore;
  hash: Hasher;
  now: () => Date;
  newId: () => string;
  appVersion: string;
  /** Local date (YYYY-MM-DD) for file names. */
  dateStamp: () => string;
}

export type Entry =
  | {
      status: "ok";
      id: string;
      character: Character;
      /** Checksum of `character`, or null while it's being computed. */
      checksum: string | null;
      meta: SaveMeta;
    }
  | { status: "broken"; id: string; name: string; error: string; record: CharacterRecord };

export interface ParsedImport {
  character: Character;
  checksum: string;
  checksumMatches: boolean;
  migratedFrom: number | null;
  savedAt: string | null;
}

export type ImportPlan =
  | { kind: "invalid"; error: string }
  | { kind: "new" | "same" | "replace"; parsed: ParsedImport; local: Character | null }
  | { kind: "conflict"; reason: "local-unsaved" | "local-newer" | "diverged"; parsed: ParsedImport; local: Character };

export type ImportChoice = "keepLocal" | "useFile" | "keepBoth";

export interface ImportResult {
  id: string | null;
  /** True when the stored copy, read back from storage, matches the file's checksum exactly. */
  exact: boolean | null;
}

/** A stored record's revision, or null if it can't be read. */
function revisionOf(record: CharacterRecord): number | null {
  const r = (record.character as { revision?: unknown } | null)?.revision;
  return typeof r === "number" ? r : null;
}

export function isUnsaved(entry: Entry): boolean {
  if (entry.status !== "ok") return false;
  if (entry.checksum === null) return true;
  return entry.meta.lastSavedChecksum !== entry.checksum;
}

export class CharacterLibrary {
  private readonly entries = new Map<string, Entry>();
  private readonly listeners = new Set<() => void>();
  private readonly dirty = new Set<string>();
  private draining: Promise<void> | null = null;
  private version = 0;
  activeId: string | null = null;
  /** Last error writing to browser storage, shown to the player. */
  storageError: string | null = null;
  /** Something the player should know about (e.g. a newer copy from another window was loaded). */
  notice: string | null = null;
  /** The revision this library last read from or wrote to storage, per character. A higher one
   *  in storage means another window (or an old tab) changed it since. */
  private readonly storedRevision = new Map<string, number>();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelayMs = 2000;
  /** Earlier states for Undo, newest last (this session only). */
  private readonly undoStack = new Map<string, { label: string; character: Character }[]>();

  private constructor(private readonly deps: LibraryDeps) {}

  /** The device store (shared with the GM campaign). */
  get store(): CharacterStore {
    return this.deps.store;
  }

  static async open(deps: LibraryDeps): Promise<CharacterLibrary> {
    const lib = new CharacterLibrary(deps);
    await lib.loadAll();
    return lib;
  }

  // ---- subscription (for React's useSyncExternalStore) ----
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = (): number => this.version;
  private changed() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  list(): Entry[] {
    const name = (e: Entry) => (e.status === "ok" ? e.character.name : e.name);
    return [...this.entries.values()].sort((a, b) => name(a).localeCompare(name(b)));
  }

  get(id: string): Entry | undefined {
    return this.entries.get(id);
  }

  private iso = () => this.deps.now().toISOString();

  // ---- startup ----
  private async loadAll() {
    const snapshots = await this.deps.store.listSnapshots();
    for (const record of await this.deps.store.listCharacters()) {
      const already = snapshots.some((s) => s.characterId === record.id && s.reason === "before-migration" && s.schemaVersion === record.schemaVersion);
      await this.loadRecord(record, already);
    }
    const active = await this.deps.store.getSetting(ACTIVE_KEY);
    this.activeId = active && this.entries.has(active) ? active : null;
    this.changed();
  }

  private async loadRecord(record: CharacterRecord, migrationSnapshotTaken = false) {
    const nameOf = (raw: unknown) =>
      raw && typeof raw === "object" && typeof (raw as { name?: unknown }).name === "string" ? (raw as { name: string }).name : "Unnamed";
    if (record.schemaVersion < CURRENT_SCHEMA_VERSION && !migrationSnapshotTaken) {
      // Keep the original before upgrading it (once: a record that can't migrate stays as it is).
      await this.snapshotRaw(record, "before-migration");
    }
    const result = migrateCharacter(record.character, record.schemaVersion);
    if (!result.ok) {
      this.entries.set(record.id, { status: "broken", id: record.id, name: nameOf(record.character), error: result.error, record });
      return;
    }
    const entry: Entry = { status: "ok", id: record.id, character: result.character, checksum: await checksumOf(result.character, this.deps.hash), meta: record.meta };
    this.entries.set(record.id, entry);
    this.storedRevision.set(record.id, result.character.revision);
    // The upgraded copy is written by the normal autosave (which retries if storage fails).
    if (result.migratedFrom !== null) this.scheduleWrite(record.id);
  }

  private toRecord(entry: Extract<Entry, { status: "ok" }>): CharacterRecord {
    return { id: entry.id, schemaVersion: CURRENT_SCHEMA_VERSION, character: entry.character, meta: entry.meta };
  }

  // ---- autosave ----
  private scheduleWrite(id: string) {
    this.dirty.add(id);
    if (!this.draining) this.draining = this.drain();
  }

  private async drain(): Promise<void> {
    let failed = false;
    try {
      while (this.dirty.size > 0) {
        const id = this.dirty.values().next().value as string;
        this.dirty.delete(id);
        try {
          await this.writeEntry(id);
        } catch (e) {
          // Keep it dirty so it's written again; stop for now and retry shortly.
          this.dirty.add(id);
          this.storageError = e instanceof Error ? e.message : String(e);
          failed = true;
          this.changed();
          break;
        }
      }
      if (!failed) {
        this.retryDelayMs = 2000;
        if (this.storageError) {
          this.storageError = null;
          this.changed();
        }
      }
    } finally {
      this.draining = null;
    }
    if (failed && !this.retryTimer) {
      const delay = this.retryDelayMs;
      this.retryDelayMs = Math.min(30_000, this.retryDelayMs * 2);
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (this.dirty.size > 0 && !this.draining) this.draining = this.drain();
      }, delay);
    }
  }

  /** Writes one character, unless storage holds a newer copy from another window. */
  private async writeEntry(id: string) {
    const entry = this.entries.get(id);
    if (entry?.status !== "ok") return;
    const stored = await this.deps.store.getCharacter(id);
    const known = this.storedRevision.get(id);
    const storedRevision = stored ? revisionOf(stored) : null;
    if (stored && storedRevision !== null && known !== undefined && storedRevision > known) {
      // Never overwrite newer data: keep this window's version as a snapshot, then use the stored one.
      await this.snapshotEntry(entry, "before-other-window");
      const result = migrateCharacter(stored.character, stored.schemaVersion);
      if (result.ok) {
        this.entries.set(id, { status: "ok", id, character: result.character, checksum: await checksumOf(result.character, this.deps.hash), meta: stored.meta });
        this.storedRevision.set(id, result.character.revision);
        this.undoStack.delete(id);
        this.notice = `${result.character.name} was changed in another window, so that newer copy is shown. This window's last changes were kept as a snapshot (More → Snapshots).`;
        this.changed();
      }
      return;
    }
    await this.deps.store.putCharacter(this.toRecord(entry));
    this.storedRevision.set(id, entry.character.revision);
  }

  /** Re-reads storage and picks up characters another window changed (call when the window regains focus). */
  async refreshFromStore(): Promise<void> {
    await this.flush();
    let any = false;
    for (const record of await this.deps.store.listCharacters()) {
      const known = this.storedRevision.get(record.id);
      const rev = revisionOf(record);
      if (this.dirty.has(record.id) || rev === null) continue;
      if (known === undefined && !this.entries.has(record.id)) {
        await this.loadRecord(record, true);
        any = true;
      } else if (known !== undefined && rev > known) {
        const result = migrateCharacter(record.character, record.schemaVersion);
        if (!result.ok) continue;
        this.entries.set(record.id, { status: "ok", id: record.id, character: result.character, checksum: await checksumOf(result.character, this.deps.hash), meta: record.meta });
        this.storedRevision.set(record.id, result.character.revision);
        this.undoStack.delete(record.id);
        any = true;
      }
    }
    if (any) this.changed();
  }

  dismissNotice() {
    this.notice = null;
    this.changed();
  }

  /** Resolves once every change so far is committed to storage. */
  async flush(): Promise<void> {
    while (this.draining) await this.draining;
  }

  private async refreshChecksum(id: string) {
    const entry = this.entries.get(id);
    if (entry?.status !== "ok") return;
    const revision = entry.character.revision;
    const checksum = await checksumOf(entry.character, this.deps.hash);
    const latest = this.entries.get(id);
    if (latest?.status === "ok" && latest.character.revision === revision) {
      this.entries.set(id, { ...latest, checksum });
      this.changed();
    }
  }

  // ---- editing ----
  async setActive(id: string | null) {
    this.activeId = id;
    this.changed();
    if (id) await this.deps.store.putSetting(ACTIVE_KEY, id);
  }

  async create(name: string): Promise<string> {
    const id = this.deps.newId();
    const character = newCharacter(id, name, this.iso());
    this.entries.set(id, { status: "ok", id, character, checksum: await checksumOf(character, this.deps.hash), meta: emptyMeta() });
    this.scheduleWrite(id);
    await this.setActive(id);
    return id;
  }

  /** Adds a character built elsewhere (the creation wizard) and opens it. */
  async add(character: Character): Promise<string> {
    const parsed = CharacterSchema.parse(character);
    this.entries.set(parsed.id, { status: "ok", id: parsed.id, character: parsed, checksum: await checksumOf(parsed, this.deps.hash), meta: emptyMeta() });
    this.scheduleWrite(parsed.id);
    await this.setActive(parsed.id);
    return parsed.id;
  }

  /** Small per-device settings (e.g. the creation wizard's resumable draft). */
  getSetting(key: string): Promise<string | undefined> {
    return this.deps.store.getSetting(key);
  }
  async putSetting(key: string, value: string): Promise<void> {
    await this.deps.store.putSetting(key, value);
  }

  /** Snapshot before a level-up (DESIGN §5.3). */
  async snapshotBeforeLevelUp(id: string) {
    const entry = this.entries.get(id);
    if (entry) await this.snapshotEntry(entry, "before-level-up");
  }

  /** Snapshot before undoing a level (DESIGN §5.3). */
  async snapshotBeforeUndoLevel(id: string) {
    const entry = this.entries.get(id);
    if (entry) await this.snapshotEntry(entry, "before-undo-level");
  }

  newId(): string {
    return this.deps.newId();
  }

  /** Applies a change in memory at once, then autosaves. `label` names it for Undo. */
  update(id: string, change: (draft: Character) => void, label = "Change"): void {
    const entry = this.entries.get(id);
    if (entry?.status !== "ok") return;
    const character = edit(entry.character, this.iso(), change);
    const parsed = CharacterSchema.safeParse(character);
    if (!parsed.success) throw new Error(`Invalid change: ${parsed.error.issues[0]?.message ?? "unknown"}`);
    const stack = this.undoStack.get(id) ?? [];
    stack.push({ label, character: entry.character });
    if (stack.length > UNDO_STEPS) stack.shift();
    this.undoStack.set(id, stack);
    this.entries.set(id, { ...entry, character: parsed.data, checksum: null });
    this.changed();
    this.scheduleWrite(id);
    void this.refreshChecksum(id);
  }

  /** Label of the change Undo would reverse, or null. */
  undoLabel(id: string): string | null {
    const stack = this.undoStack.get(id);
    return stack?.[stack.length - 1]?.label ?? null;
  }

  /** Reverses the latest change. The revision still goes up, so files and comparisons stay correct. */
  undo(id: string): boolean {
    const entry = this.entries.get(id);
    const previous = this.undoStack.get(id)?.pop();
    if (entry?.status !== "ok" || !previous) return false;
    const restored: Character = { ...structuredClone(previous.character), revision: entry.character.revision + 1, updatedAt: this.iso() };
    this.entries.set(id, { ...entry, character: restored, checksum: null });
    this.changed();
    this.scheduleWrite(id);
    void this.refreshChecksum(id);
    return true;
  }

  // ---- saving to a file ----
  /** Builds the file and records it as saved. The caller starts the download. */
  async saveToFile(id: string): Promise<{ fileName: string; text: string }> {
    const entry = this.entries.get(id);
    if (entry?.status !== "ok") throw new Error("Character not found.");
    const savedAt = this.iso();
    const { text, checksum } = await buildCharacterFile(entry.character, this.deps.appVersion, savedAt, this.deps.hash);
    const latest = this.entries.get(id);
    if (latest?.status === "ok") {
      this.entries.set(id, {
        ...latest,
        meta: { ...latest.meta, lastSavedChecksum: checksum, lastSavedRevision: entry.character.revision, lastSavedAt: savedAt },
      });
      this.changed();
      this.scheduleWrite(id);
    }
    return { fileName: characterFileName(entry.character, this.deps.dateStamp()), text };
  }

  /** File text without marking it saved (clipboard backup). */
  async fileText(id: string): Promise<string> {
    const entry = this.entries.get(id);
    if (entry?.status !== "ok") throw new Error("Character not found.");
    return (await buildCharacterFile(entry.character, this.deps.appVersion, this.iso(), this.deps.hash)).text;
  }

  async endSession(id: string) {
    const entry = this.entries.get(id);
    if (entry?.status !== "ok") return;
    this.entries.set(id, { ...entry, meta: { ...entry.meta, sessionEndedAt: this.iso() } });
    this.changed();
    this.scheduleWrite(id);
    await this.flush();
  }

  // ---- loading a file ----
  /** Reads a file and works out what loading it would do. Changes nothing. */
  async prepareImport(text: string): Promise<ImportPlan> {
    const parsed = await parseCharacterFile(text, this.deps.hash);
    if (!parsed.ok) return { kind: "invalid", error: parsed.error };
    const incoming: ParsedImport = {
      character: parsed.character,
      checksum: parsed.checksum,
      checksumMatches: parsed.checksumMatches,
      migratedFrom: parsed.migratedFrom,
      savedAt: parsed.savedAt,
    };
    const local = this.entries.get(parsed.character.id);
    if (local?.status === "broken") return { kind: "conflict", reason: "diverged", parsed: incoming, local: parsed.character };
    const localChecksum = local?.status === "ok" ? (local.checksum ?? (await checksumOf(local.character, this.deps.hash))) : null;
    const decision = decideLoad(
      incoming,
      local?.status === "ok" && localChecksum ? { character: local.character, checksum: localChecksum, meta: local.meta } : null,
    );
    const localCharacter = local?.status === "ok" ? local.character : null;
    if (decision.kind === "conflict") {
      return { kind: "conflict", reason: decision.reason, parsed: incoming, local: localCharacter ?? parsed.character };
    }
    return { kind: decision.kind, parsed: incoming, local: localCharacter };
  }

  async applyImport(plan: ImportPlan, choice: ImportChoice = "useFile"): Promise<ImportResult> {
    if (plan.kind === "invalid") return { id: null, exact: null };
    const { parsed } = plan;
    const id = parsed.character.id;
    if (plan.kind === "same") {
      await this.setActive(id);
      return { id, exact: true };
    }
    if (plan.kind === "conflict" && choice === "keepLocal") return { id, exact: null };

    const savedMeta: SaveMeta = {
      ...emptyMeta(),
      // A file in an older format should be saved again in the new one.
      lastSavedChecksum: parsed.migratedFrom === null ? parsed.checksum : null,
      lastSavedRevision: parsed.character.revision,
      lastSavedAt: parsed.savedAt,
    };

    if (plan.kind === "conflict" && choice === "keepBoth") {
      const copyId = this.deps.newId();
      const character: Character = { ...structuredClone(parsed.character), id: copyId, name: `${parsed.character.name} (copy)`.slice(0, 80) };
      const entry: Entry = { status: "ok", id: copyId, character, checksum: await checksumOf(character, this.deps.hash), meta: emptyMeta() };
      this.entries.set(copyId, entry);
      await this.deps.store.putCharacter(this.toRecord(entry));
      this.storedRevision.set(copyId, character.revision);
      await this.setActive(copyId);
      return { id: copyId, exact: null };
    }

    // "new", "replace", or conflict resolved with "useFile".
    const existing = this.entries.get(id);
    if (existing) await this.snapshotEntry(existing, "before-load");
    await this.flush();
    this.undoStack.delete(id); // a loaded file starts a fresh history
    const entry: Entry = { status: "ok", id, character: parsed.character, checksum: parsed.checksum, meta: savedMeta };
    this.entries.set(id, entry);
    this.dirty.delete(id);
    await this.deps.store.putCharacter(this.toRecord(entry));
    this.storedRevision.set(id, parsed.character.revision);
    await this.setActive(id);
    return { id, exact: await this.verifyStored(id, parsed.checksum) };
  }

  /** Reads the character back from storage and compares checksums. */
  async verifyStored(id: string, expected: string): Promise<boolean> {
    const record = await this.deps.store.getCharacter(id);
    if (!record) return false;
    return (await checksumOf(record.character, this.deps.hash)) === expected;
  }

  // ---- snapshots ----
  private async snapshotEntry(entry: Entry, reason: SnapshotReason) {
    const record = entry.status === "ok" ? this.toRecord(entry) : entry.record;
    await this.snapshotRaw(record, reason);
  }

  private async snapshotRaw(record: CharacterRecord, reason: SnapshotReason) {
    const raw = record.character as { name?: unknown };
    await this.deps.store.addSnapshot({
      characterId: record.id,
      characterName: typeof raw?.name === "string" ? raw.name : "Unnamed",
      takenAt: this.iso(),
      reason,
      schemaVersion: record.schemaVersion,
      character: structuredClone(record.character),
      meta: structuredClone(record.meta),
    });
    await this.pruneSnapshots(record.id);
  }

  private async pruneSnapshots(characterId: string) {
    const prunable = (await this.deps.store.listSnapshots())
      .filter((s) => s.characterId === characterId && s.reason !== "before-migration")
      .sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
    for (const s of prunable.slice(SNAPSHOTS_KEPT_PER_CHARACTER)) {
      if (s.id !== undefined) await this.deps.store.deleteSnapshot(s.id);
    }
  }

  /** Newest first. With an id, only that character's; without, all (incl. deleted characters). */
  async listSnapshots(characterId?: string): Promise<SnapshotRecord[]> {
    return (await this.deps.store.listSnapshots())
      .filter((s) => characterId === undefined || s.characterId === characterId)
      .sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
  }

  async restoreSnapshot(snapshotId: number): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
    const snap = await this.deps.store.getSnapshot(snapshotId);
    if (!snap) return { ok: false, error: "Snapshot not found." };
    const result = migrateCharacter(snap.character, snap.schemaVersion);
    if (!result.ok) return { ok: false, error: result.error };
    const existing = this.entries.get(snap.characterId);
    if (existing) await this.snapshotEntry(existing, "before-restore");
    await this.flush();
    // A restore is a new change: its revision goes past every earlier one (so a file saved in
    // between never looks newer), and the save state stays this device's.
    const stored = await this.deps.store.getCharacter(snap.characterId);
    const latestRevision = Math.max(existing?.status === "ok" ? existing.character.revision : 0, stored ? (revisionOf(stored) ?? 0) : 0, result.character.revision);
    const character: Character = { ...result.character, revision: latestRevision + 1, updatedAt: this.iso() };
    const entry: Entry = {
      status: "ok",
      id: snap.characterId,
      character,
      checksum: await checksumOf(character, this.deps.hash),
      meta: existing?.status === "ok" ? existing.meta : snap.meta,
    };
    this.entries.set(entry.id, entry);
    this.dirty.delete(entry.id);
    this.undoStack.delete(entry.id);
    await this.deps.store.putCharacter(this.toRecord(entry));
    this.storedRevision.set(entry.id, character.revision);
    await this.setActive(entry.id);
    return { ok: true, id: entry.id };
  }

  /** Removes a character from this device, keeping a snapshot so it can be recovered. */
  async deleteCharacter(id: string) {
    const entry = this.entries.get(id);
    if (!entry) return;
    await this.snapshotEntry(entry, "before-delete");
    await this.flush();
    this.entries.delete(id);
    this.dirty.delete(id);
    await this.deps.store.deleteCharacter(id);
    this.storedRevision.delete(id);
    this.undoStack.delete(id);
    if (this.activeId === id) await this.setActive(null);
    this.changed();
  }
}
