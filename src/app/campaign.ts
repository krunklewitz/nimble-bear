// The GM's campaign: glue between pure rules (src/rules/persistence/campaign.ts,
// src/rules/tracker.ts) and storage. No React. Every change autosaves to this device;
// the campaign file is the durable copy (same idea as character files, DESIGN.md §5.3).
//
// Saving never gives up: each write is independent of earlier failures, the latest campaign is
// written again on the next change and on a short backoff, and `saveError` says what went wrong
// so the GM tools can show it. Data this build can't read is never overwritten: a campaign saved
// by a newer version blocks saving until the GM reloads, and an unreadable one is kept in its own
// slot that loads and restores never touch.
import { checksumOf, type Hasher } from "../rules/persistence/canonical";
import { buildCampaignFile, CAMPAIGN_SCHEMA_VERSION, campaignFileName, CampaignSchema, newCampaign, parseCampaignFile, type Campaign, type Monster } from "../rules/persistence/campaign";
import type { CharacterStore } from "../platform/storage/types";

const KEY = "campaign";
/** The copy before the last load or restore, so a mistaken load can be undone. */
const PREVIOUS_KEY = "campaign:previous";
const SAVED_KEY = "campaign:lastSavedChecksum";
/** Which build wrote KEY: {schemaVersion, appVersion}. Lets an older build notice newer data. */
const WRITTEN_BY_KEY = "campaign:writtenBy";
/** Stored campaigns this build couldn't read, newest first (never overwritten by loads or restores). */
const UNREADABLE_KEY = "campaign:unreadable";
const UNREADABLE_KEEP = 3;
export const CAMPAIGN_UNDO_STEPS = 50;

export interface CampaignDeps {
  store: CharacterStore;
  hash: Hasher;
  now: () => Date;
  newId: () => string;
  appVersion: string;
  dateStamp: () => string;
  /** First retry delay after a failed save, in ms (doubles up to 30 s). Default 1000. */
  retryMs?: number;
}

export type CampaignImport =
  | { kind: "invalid"; error: string }
  | {
      kind: "campaign";
      campaign: Campaign;
      checksum: string;
      checksumMatches: boolean;
      savedAt: string | null;
      /** Hero copies in the file, unchecked (app/heroCopies.ts reads them). */
      heroes: unknown[];
      localUnsaved: boolean;
      /** The file is the same campaign as this device's. */
      sameCampaign: boolean;
      /** Same campaign, and the file is older than this device's copy (lower revision or earlier change). */
      olderThanDevice: boolean;
      device: { name: string; revision: number; updatedAt: string };
    }
  | { kind: "monsters"; monsters: Monster[]; added: number; replaced: number; skipped: { name: string; reason: string }[] };

export interface UnreadableCopy {
  keptAt: string;
  /** The app version that last wrote it, when known. */
  writtenBy: string | null;
  reason: string;
  raw: string;
}

/** "0.6.1" > "0.6.0". Anything that isn't a dotted number compares as not newer. */
export function isNewerVersion(a: string, b: string): boolean {
  const parse = (v: string) => (/^\d+(\.\d+)*$/.test(v) ? v.split(".").map(Number) : null);
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d > 0;
  }
  return false;
}

const isEmpty = (c: Campaign) => c.monsters.length === 0 && c.encounters.length === 0 && !c.tracker.active;

function readWrittenBy(raw: string | undefined): { schemaVersion: number; appVersion: string } | null {
  if (raw === undefined) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    return typeof v["schemaVersion"] === "number" && typeof v["appVersion"] === "string" ? { schemaVersion: v["schemaVersion"], appVersion: v["appVersion"] } : null;
  } catch {
    return null;
  }
}

export class CampaignBook {
  private campaign: Campaign;
  private checksum: string | null = null;
  private lastSaved: string | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly undo: { label: string; campaign: Campaign }[] = [];
  private version = 0;
  private writing: Promise<void> = Promise.resolve();
  /** The campaign object last written to this device (to skip writes a newer one replaced). */
  private written: Campaign | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = 0;
  private closed = false;
  /** Set when the stored campaign couldn't be read; it is kept, untouched, in its own slot. */
  loadError: string | null = null;
  /**
   * Set (to that version) when the stored campaign was saved by a newer version of Nimble Bear.
   * Nothing is changed or saved on this device until the page is reloaded, so the newer data is kept.
   */
  newerVersion: string | null = null;
  /** Set while this device can't store the campaign (cleared once a save works again). */
  saveError: string | null = null;

  private constructor(
    private readonly deps: CampaignDeps,
    campaign: Campaign,
  ) {
    this.campaign = campaign;
  }

  static async open(deps: CampaignDeps): Promise<CampaignBook> {
    const raw = await deps.store.getSetting(KEY);
    const writtenBy = readWrittenBy(await deps.store.getSetting(WRITTEN_BY_KEY));
    let campaign: Campaign | null = null;
    let reason = "";
    if (raw !== undefined) {
      try {
        const parsed = CampaignSchema.safeParse(JSON.parse(raw));
        if (parsed.success) campaign = parsed.data;
        else
          reason = parsed.error.issues
            .slice(0, 3)
            .map((i) => `${i.path.join(".") || "campaign"}: ${i.message}`)
            .join("; ");
      } catch {
        reason = "not valid JSON";
      }
    }
    const book = new CampaignBook(deps, campaign ?? newCampaign(deps.newId(), deps.now().toISOString()));
    book.lastSaved = (await deps.store.getSetting(SAVED_KEY)) ?? null;
    book.checksum = await checksumOf(book.campaign, deps.hash);
    if (campaign) book.written = campaign;
    if (raw !== undefined && !campaign) {
      if (writtenBy && (writtenBy.schemaVersion > CAMPAIGN_SCHEMA_VERSION || isNewerVersion(writtenBy.appVersion, deps.appVersion))) {
        // Not broken, just newer than this build: leave it exactly as it is.
        book.newerVersion = writtenBy.appVersion;
        return book;
      }
      // Never lose unreadable data: keep it in its own slot before starting fresh.
      await book.keepUnreadable({ keptAt: deps.now().toISOString(), writtenBy: writtenBy?.appVersion ?? null, reason, raw });
      book.loadError = "The saved campaign on this device couldn't be read, so a new one was started. The unreadable copy was kept: you can download it on the Campaign tab.";
      await book.persist();
    }
    return book;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getVersion = (): number => this.version;
  get(): Campaign {
    return this.campaign;
  }
  newId(): string {
    return this.deps.newId();
  }

  /** True when there are changes since the campaign file was last saved. */
  isUnsaved(): boolean {
    return this.checksum === null || this.checksum !== this.lastSaved;
  }
  canUndo(): string | null {
    return this.undo.at(-1)?.label ?? null;
  }

  /** Stops background retries (the GM tools were closed). Pending writes still finish. */
  close(): void {
    this.closed = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private changed() {
    this.version += 1;
    for (const l of this.listeners) l();
  }

  /** Writes the latest campaign. Never rejects: a failure sets saveError and schedules a retry. */
  private async persist(): Promise<void> {
    const snapshot = this.campaign;
    const write = async () => {
      // Out of date (a newer change is queued after this one) or already written.
      if (snapshot !== this.campaign || this.written === snapshot || this.newerVersion) return;
      try {
        await this.deps.store.putSetting(KEY, JSON.stringify(snapshot));
        await this.deps.store.putSetting(WRITTEN_BY_KEY, JSON.stringify({ schemaVersion: CAMPAIGN_SCHEMA_VERSION, appVersion: this.deps.appVersion }));
        this.written = snapshot;
        this.saveError = null;
        this.retryDelay = 0;
        if (this.retryTimer) clearTimeout(this.retryTimer);
        this.retryTimer = null;
      } catch (e) {
        this.saveError = e instanceof Error ? e.message || "storage error" : String(e);
        this.scheduleRetry();
      }
    };
    // Each write runs whether or not the one before it failed.
    this.writing = this.writing.then(write, write);
    await this.writing;
    if (snapshot === this.campaign) this.checksum = await checksumOf(snapshot, this.deps.hash);
    this.changed();
  }

  private scheduleRetry() {
    if (this.retryTimer || this.closed) return;
    const base = this.deps.retryMs ?? 1000;
    this.retryDelay = Math.min(30_000, this.retryDelay ? this.retryDelay * 2 : base);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.persist();
    }, this.retryDelay);
  }

  /** Resolves once every queued write has finished (tests). */
  async flush(): Promise<void> {
    await this.writing;
  }

  newerVersionMessage(): string {
    return `This campaign was last saved by a newer version of Nimble Bear (${this.newerVersion ?? "?"}). Reload the page to get it; nothing is changed or saved here until then, so it stays safe.`;
  }

  /** Applies a change to a copy, validates it, and autosaves. Throws (and changes nothing) if invalid. */
  async update(label: string, change: (draft: Campaign) => void): Promise<void> {
    if (this.newerVersion) throw new Error(this.newerVersionMessage());
    const draft = structuredClone(this.campaign);
    change(draft);
    draft.revision = this.campaign.revision + 1;
    draft.updatedAt = this.deps.now().toISOString();
    const checked = CampaignSchema.parse(draft);
    this.undo.push({ label, campaign: this.campaign });
    if (this.undo.length > CAMPAIGN_UNDO_STEPS) this.undo.shift();
    this.campaign = checked;
    this.checksum = null;
    this.changed();
    await this.persist();
  }

  async undoLast(): Promise<void> {
    if (this.newerVersion) return;
    const prev = this.undo.pop();
    if (!prev) return;
    this.campaign = { ...prev.campaign, revision: this.campaign.revision + 1, updatedAt: this.deps.now().toISOString() };
    await this.persist();
  }

  /** The campaign file's text and name, with the hero copies given. Call markSaved once it's downloaded. */
  async buildFile(heroes: unknown[] = []): Promise<{ text: string; fileName: string; checksum: string }> {
    const { text, checksum } = await buildCampaignFile(this.campaign, this.deps.appVersion, this.deps.now().toISOString(), this.deps.hash, heroes);
    return { text, checksum, fileName: campaignFileName(this.campaign, this.deps.dateStamp()) };
  }

  async markSaved(checksum: string): Promise<void> {
    this.lastSaved = checksum;
    try {
      await this.deps.store.putSetting(SAVED_KEY, checksum);
    } catch {
      // Only the "saved" marker; the file itself was downloaded.
    }
    this.changed();
  }

  /** Reads a campaign or monster file without changing anything. */
  async prepareImport(text: string): Promise<CampaignImport> {
    const parsed = await parseCampaignFile(text, this.deps.hash);
    if (!parsed.ok) return { kind: "invalid", error: parsed.error };
    if (parsed.kind === "monsters") {
      const ids = new Set(this.campaign.monsters.map((m) => m.id));
      const replaced = parsed.monsters.filter((m) => ids.has(m.id)).length;
      return { kind: "monsters", monsters: parsed.monsters, added: parsed.monsters.length - replaced, replaced, skipped: parsed.skipped };
    }
    const here = this.campaign;
    const sameCampaign = parsed.campaign.id === here.id;
    const olderThanDevice = sameCampaign && (parsed.campaign.revision < here.revision || parsed.campaign.updatedAt < here.updatedAt);
    return {
      kind: "campaign",
      campaign: parsed.campaign,
      checksum: parsed.checksum,
      checksumMatches: parsed.checksumMatches,
      savedAt: parsed.savedAt,
      heroes: parsed.heroes,
      localUnsaved: this.isUnsaved(),
      sameCampaign,
      olderThanDevice,
      device: { name: here.name, revision: here.revision, updatedAt: here.updatedAt },
    };
  }

  /**
   * Replaces this device's campaign with the file's. The current one is kept as the previous copy
   * first, unless it is empty and a backup already exists (a fresh campaign never replaces a backup).
   */
  async useCampaign(campaign: Campaign, fileChecksum: string): Promise<void> {
    if (this.newerVersion) throw new Error(this.newerVersionMessage());
    if (!isEmpty(this.campaign) || !(await this.hasPrevious())) await this.deps.store.putSetting(PREVIOUS_KEY, JSON.stringify(this.campaign));
    this.undo.length = 0;
    this.campaign = campaign;
    await this.persist();
    await this.markSaved(fileChecksum);
  }

  /** Adds monsters from a monster file; ones with the same id are replaced. */
  async addMonsters(monsters: Monster[]): Promise<void> {
    await this.update(`Load ${monsters.length} monsters`, (d) => {
      for (const m of monsters) {
        const i = d.monsters.findIndex((x) => x.id === m.id);
        if (i >= 0) d.monsters[i] = m;
        else d.monsters.push(m);
      }
    });
  }

  /** Brings back the copy kept before the last load (swapping it with the current one). */
  async restorePrevious(): Promise<boolean> {
    if (this.newerVersion) return false;
    const raw = await this.deps.store.getSetting(PREVIOUS_KEY);
    if (raw === undefined) return false;
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return false;
    }
    const parsed = CampaignSchema.safeParse(data);
    if (!parsed.success) return false;
    await this.deps.store.putSetting(PREVIOUS_KEY, JSON.stringify(this.campaign));
    this.undo.length = 0;
    this.campaign = parsed.data;
    await this.persist();
    return true;
  }

  async hasPrevious(): Promise<boolean> {
    return (await this.deps.store.getSetting(PREVIOUS_KEY)) !== undefined;
  }

  /** Stored campaigns this build couldn't read, newest first. */
  async unreadableCopies(): Promise<UnreadableCopy[]> {
    const raw = await this.deps.store.getSetting(UNREADABLE_KEY);
    if (raw === undefined) return [];
    try {
      const list = JSON.parse(raw) as unknown;
      return Array.isArray(list) ? list.filter((x): x is UnreadableCopy => typeof x === "object" && x !== null && typeof (x as UnreadableCopy).raw === "string") : [];
    } catch {
      return [];
    }
  }

  private async keepUnreadable(copy: UnreadableCopy): Promise<void> {
    const list = await this.unreadableCopies();
    if (list.some((x) => x.raw === copy.raw)) return;
    await this.deps.store.putSetting(UNREADABLE_KEY, JSON.stringify([copy, ...list].slice(0, UNREADABLE_KEEP)));
  }
}
