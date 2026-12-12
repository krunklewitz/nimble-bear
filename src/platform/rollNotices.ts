// Other players' rolls shown as a roll card over the map (Owlbear notification as the fallback), by the extension's background script, so the GM and every
// player see them even with the Nimble Bear window closed (user report 2026-12-11: with Dice+ gone, a roll
// only showed in the roller's window and in the roll logs). Docs checked 2026-12-11:
// https://docs.owlbear.rodeo/extensions/reference/manifest (background_url) and
// https://docs.owlbear.rodeo/extensions/apis/notification (show(message, variant)). The card (user request
// 2026-12-11: bigger, larger text, dark text on the miss colour) is a popover: docs checked 2026-12-11,
// https://docs.owlbear.rodeo/extensions/apis/popover (open/close/setWidth/setHeight, anchorPosition, hidePaper, disableClickAway)
// and https://docs.owlbear.rodeo/extensions/apis/viewport (getWidth/getHeight).
import { ROLL_CHANNEL } from "./owlbear";
import type { RollMessage } from "./types";
import { parseRollMessage } from "./validate";

type Variant = "DEFAULT" | "ERROR" | "INFO" | "SUCCESS" | "WARNING";

/** The parts of the Owlbear SDK this needs (so tests can pass a fake). */
export interface NoticeHost {
  getRole(): Promise<"GM" | "PLAYER">;
  onRoleChange(callback: (role: "GM" | "PLAYER") => void): () => void;
  onRollMessage(callback: (data: unknown) => void): () => void;
  show(message: string, variant: Variant): Promise<unknown>;
  /** Opens the roll card (a popover over the map) for a roll, replacing any card up; rejects if it can't. */
  openCard?(m: RollMessage): Promise<unknown>;
  closeCard?(): Promise<unknown>;
  /** For tests: waits this long (ms). */
  sleep?(ms: number): Promise<void>;
}

/** The card's popover id, in this extension's own namespace. */
export const ROLL_CARD_POPOVER = `${ROLL_CHANNEL.split("/")[0] ?? "nimble-bear"}/roll-card`;
/** How long a card stays up, and how long at least when more rolls are waiting (audit 2026-12-11). */
export const ROLL_CARD_MS = 8000;
export const ROLL_CARD_MIN_MS = 2500;
/** Rolls waiting for a card; any more go to Owlbear's notification instead, so cards never fall far behind. */
export const ROLL_CARD_QUEUE = 3;

/** Only what the card shows: keeps its URL short (audit 2026-12-11). */
export const cardFields = (m: RollMessage): RollMessage => ({ v: 1, id: m.id, character: m.character, player: m.player, label: m.label, summary: m.summary, total: m.total, detail: [], crit: m.crit, miss: m.miss, privacy: m.privacy, at: "" });
/** The size the card opens at; the card then shrinks the popover to fit its text (user request 2026-12-11). */
export const ROLL_CARD_SIZE = { width: 420, height: 90 } as const;

/** "🎲 Kira · Stomp: 2d6+3 → 14 · crit!" */
export function rollNoticeText(m: RollMessage): string {
  const who = m.character || m.player || "Someone";
  const result = m.summary.trim() || String(m.total);
  const tag = m.crit && !/crit/i.test(result) ? " · crit!" : m.miss && !/miss/i.test(result) ? " · miss" : "";
  const gmOnly = m.privacy === "gm" ? " (GM only)" : "";
  const text = `🎲 ${who} · ${m.label}: ${result}${tag}${gmOnly}`;
  return text.length > 240 ? `${text.slice(0, 239)}…` : text;
}

export const rollNoticeVariant = (m: RollMessage): Variant => (m.crit ? "SUCCESS" : m.miss ? "WARNING" : "DEFAULT");

/** Shows each roll this player may see. Returns a function that stops listening. */
export function startRollNotices(host: NoticeHost): () => void {
  let role: "GM" | "PLAYER" = "PLAYER";
  const notify = (m: RollMessage) => void host.show(rollNoticeText(m), rollNoticeVariant(m)).catch(() => undefined);
  const cards = host.openCard && host.closeCard ? cardQueue(host.openCard, host.closeCard, notify, host.sleep) : undefined;
  void host.getRole().then(
    (r) => (role = r),
    () => undefined,
  );
  const offRole = host.onRoleChange((r) => (role = r));
  const offRoll = host.onRollMessage((data) => {
    const m = parseRollMessage(data);
    // Same rules as the window's roll log: GM-only rolls are for the GM, "only me" rolls are never sent.
    if (!m || m.privacy === "self" || (m.privacy === "gm" && role !== "GM")) return;
    if (cards) cards(m);
    else notify(m);
  });
  return () => {
    offRole();
    offRoll();
  };
}

/**
 * Shows roll cards one at a time (audit 2026-12-11: rolls arriving together, like initiative, replaced each
 * other within milliseconds, and a stale close timer could shut a later card early). Each card stays up
 * ROLL_CARD_MS, or ROLL_CARD_MIN_MS when another roll is waiting; past ROLL_CARD_QUEUE waiting rolls, and if a
 * card can't open, the roll is shown as a notification.
 */
export function cardQueue(
  open: (m: RollMessage) => Promise<unknown>,
  close: () => Promise<unknown>,
  fallback: (m: RollMessage) => void,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): (m: RollMessage) => void {
  const waiting: RollMessage[] = [];
  let running = false;
  let wake: (() => void) | undefined;
  const run = async () => {
    running = true;
    for (let m = waiting.shift(); m; m = waiting.shift()) {
      try {
        await open(m);
      } catch {
        fallback(m);
        continue;
      }
      await sleep(ROLL_CARD_MIN_MS);
      if (!waiting.length) {
        // Up for the rest of its time, unless another roll comes in.
        await Promise.race([sleep(ROLL_CARD_MS - ROLL_CARD_MIN_MS), new Promise<void>((r) => (wake = r))]);
        wake = undefined;
      }
    }
    running = false;
    await close().catch(() => undefined);
  };
  return (m) => {
    if (waiting.length >= ROLL_CARD_QUEUE) fallback(m);
    else waiting.push(m);
    wake?.();
    if (!running) void run();
  };
}
