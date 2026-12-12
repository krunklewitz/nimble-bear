// Other players' rolls shown as Owlbear notifications, by the extension's background script, so the GM and every
// player see them even with the Nimble Bear window closed (user report 2026-12-11: with Dice+ gone, a roll
// only showed in the roller's window and in the roll logs). Docs checked 2026-12-11:
// https://docs.owlbear.rodeo/extensions/reference/manifest (background_url) and
// https://docs.owlbear.rodeo/extensions/apis/notification (show(message, variant)).
import type { RollMessage } from "./types";
import { parseRollMessage } from "./validate";

type Variant = "DEFAULT" | "ERROR" | "INFO" | "SUCCESS" | "WARNING";

/** The parts of the Owlbear SDK this needs (so tests can pass a fake). */
export interface NoticeHost {
  getRole(): Promise<"GM" | "PLAYER">;
  onRoleChange(callback: (role: "GM" | "PLAYER") => void): () => void;
  onRollMessage(callback: (data: unknown) => void): () => void;
  show(message: string, variant: Variant): Promise<unknown>;
}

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
  void host.getRole().then(
    (r) => (role = r),
    () => undefined,
  );
  const offRole = host.onRoleChange((r) => (role = r));
  const offRoll = host.onRollMessage((data) => {
    const m = parseRollMessage(data);
    // Same rules as the window's roll log: GM-only rolls are for the GM, "only me" rolls are never sent.
    if (!m || m.privacy === "self" || (m.privacy === "gm" && role !== "GM")) return;
    void host.show(rollNoticeText(m), rollNoticeVariant(m)).catch(() => undefined);
  });
  return () => {
    offRole();
    offRoll();
  };
}
