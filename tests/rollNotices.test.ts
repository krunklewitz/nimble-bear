// Other players' rolls pop up as Owlbear notifications from the background script (user report 2026-12-11:
// rolls only showed in the roller's window and in the roll logs).
import { describe, expect, it } from "vitest";
import { buildManifest, PROD_SITE_URL } from "../manifest.config";
import { rollNoticeText, startRollNotices, type NoticeHost } from "../src/platform/rollNotices";
import type { RollMessage } from "../src/platform/types";

const roll = (patch: Partial<RollMessage> = {}): RollMessage => ({
  v: 1,
  id: "r1",
  character: "Test Kira",
  player: "Pat",
  label: "Stomp",
  summary: "2d6+3 → 14",
  total: 14,
  detail: [],
  crit: false,
  miss: false,
  privacy: "public",
  at: "2026-12-11T00:00:00Z",
  ...patch,
});

function fakeHost(role: "GM" | "PLAYER") {
  const shown: { message: string; variant: string }[] = [];
  let send: (data: unknown) => void = () => undefined;
  let setRole: (r: "GM" | "PLAYER") => void = () => undefined;
  const host: NoticeHost = {
    getRole: async () => role,
    onRoleChange: (cb) => ((setRole = cb), () => undefined),
    onRollMessage: (cb) => ((send = cb), () => undefined),
    show: async (message, variant) => void shown.push({ message, variant }),
  };
  return { host, shown, send: (d: unknown) => send(d), setRole: (r: "GM" | "PLAYER") => setRole(r) };
}

describe("roll notifications", () => {
  it("say who rolled what, and the result", () => {
    expect(rollNoticeText(roll())).toBe("🎲 Test Kira · Stomp: 2d6+3 → 14");
    expect(rollNoticeText(roll({ crit: true }))).toBe("🎲 Test Kira · Stomp: 2d6+3 → 14 · crit!");
    expect(rollNoticeText(roll({ miss: true, summary: "2d6+3 → 0 (miss)", total: 0 }))).toBe("🎲 Test Kira · Stomp: 2d6+3 → 0 (miss)");
    expect(rollNoticeText(roll({ privacy: "gm" }))).toMatch(/\(GM only\)$/);
  });

  it("a player sees public rolls; the GM also sees GM-only ones; bad messages are ignored", async () => {
    const p = fakeHost("PLAYER");
    startRollNotices(p.host);
    await Promise.resolve();
    p.send(roll());
    p.send(roll({ id: "r2", privacy: "gm" }));
    p.send({ nonsense: true });
    expect(p.shown.map((s) => s.message)).toEqual(["🎲 Test Kira · Stomp: 2d6+3 → 14"]);

    const gm = fakeHost("GM");
    startRollNotices(gm.host);
    await Promise.resolve();
    gm.send(roll({ privacy: "gm", crit: true }));
    expect(gm.shown).toEqual([{ message: "🎲 Test Kira · Stomp: 2d6+3 → 14 · crit! (GM only)", variant: "SUCCESS" }]);
    // A player promoted to GM mid-session starts seeing GM-only rolls.
    p.setRole("GM");
    p.send(roll({ id: "r3", privacy: "gm" }));
    expect(p.shown).toHaveLength(2);
  });

  it("the manifest loads the background script", () => {
    expect(buildManifest(PROD_SITE_URL, "1.2.3").background_url).toBe(`${PROD_SITE_URL}background.html?v=1.2.3`);
  });
});
