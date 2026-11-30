// Splits a long text into broadcast-sized parts and puts them back together. Owlbear limits each
// broadcast message to 16KB (docs.owlbear.rodeo/extensions/apis/broadcast, checked 2026-11-30);
// a hero is usually about 5 KB, but notes can make it longer. Pure (no SDK), so it can be tested.

/** Characters per part: well under 16KB even if every character took 1 byte more as JSON. */
export const PART_CHARS = 7000;
/** The most parts one message may have (about 140 KB): anything bigger isn't sent. */
export const MAX_PARTS = 20;

export interface Part {
  v: 1;
  /** Same for every part of one message. */
  id: string;
  /** 0-based. */
  i: number;
  n: number;
  t: string;
}

/** The parts of a text, or null when it's too long to send. */
export function splitText(id: string, text: string, size = PART_CHARS): Part[] | null {
  const n = Math.max(1, Math.ceil(text.length / size));
  if (n > MAX_PARTS) return null;
  return Array.from({ length: n }, (_, i) => ({ v: 1 as const, id, i, n, t: text.slice(i * size, (i + 1) * size) }));
}

/** A part from another client, or undefined when it isn't one (anyone in the room can send). */
export function parsePart(d: unknown): Part | undefined {
  if (typeof d !== "object" || d === null) return undefined;
  const p = d as Record<string, unknown>;
  const { id, i, n, t } = p;
  if (p["v"] !== 1 || typeof id !== "string" || id.length > 100 || typeof t !== "string" || t.length > PART_CHARS) return undefined;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_PARTS) return undefined;
  if (typeof i !== "number" || !Number.isInteger(i) || i < 0 || i >= n) return undefined;
  return { v: 1, id, i, n, t };
}

/** Collects parts per sender and message; gives back the whole text once every part is in. */
export class Reassembler {
  private readonly pending = new Map<string, { parts: (string | undefined)[]; at: number }>();
  constructor(
    private readonly now: () => number = () => Date.now(),
    /** Unfinished messages are dropped after this long. */
    private readonly maxAgeMs = 60_000,
  ) {}

  add(from: string, part: Part): string | null {
    const t = this.now();
    for (const [k, v] of this.pending) if (t - v.at > this.maxAgeMs) this.pending.delete(k);
    if (part.n === 1) return part.t;
    const key = `${from}\u0000${part.id}`;
    const entry = this.pending.get(key) ?? { parts: Array.from<string | undefined>({ length: part.n }), at: t };
    if (entry.parts.length !== part.n) return null;
    entry.parts[part.i] = part.t;
    this.pending.set(key, entry);
    if (entry.parts.some((x) => x === undefined)) return null;
    this.pending.delete(key);
    return entry.parts.join("");
  }
}
