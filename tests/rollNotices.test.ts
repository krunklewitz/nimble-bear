// Other players' rolls pop up as Owlbear notifications from the background script (user report 2026-12-11:
// rolls only showed in the roller's window and in the roll logs).
import { describe, expect, it } from "vitest";
import { buildManifest, PROD_SITE_URL } from "../manifest.config";
import { ROLL_CARD_SIZE, rollNoticeText, startRollNotices, type NoticeHost } from "../src/platform/rollNotices";
import { CARD_COLORS, CARD_CSS, CARD_MARGIN, cardSize, renderRollCard } from "../src/ui/rollCard";
import { readFileSync } from "node:fs";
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

describe("roll card (user request 2026-12-11: bigger, larger text, dark text on the miss colour)", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  };
  const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

  it("every card's text is dark on a light background, with strong contrast", () => {
    for (const c of Object.values(CARD_COLORS)) expect(contrast(c.background, c.text)).toBeGreaterThanOrEqual(7);
    expect(CARD_COLORS.miss.text).toBe("#111111");
  });

  it("shows the total big, who rolled what, the dice, and Crit!/Miss", () => {
    const root = document.createElement("div");
    renderRollCard(root, roll({ miss: true, total: 0, summary: "2d6+3 → 0 (miss)" }));
    expect(root.querySelector(".roll-card")?.className).toContain("miss");
    expect(root.querySelector(".total")?.textContent).toBe("0");
    expect(root.querySelector(".who")?.textContent).toBe("🎲 Test Kira · Stomp");
    expect(root.querySelector(".what")?.textContent).toBe("2d6+3Miss");
    expect(CARD_CSS).toMatch(/\.total \{ font-size: 46px/);
    expect(ROLL_CARD_SIZE.width).toBeGreaterThanOrEqual(400);
  });

  it("uses the extension's fonts, Georgia with the Parchment scheme, and fits the popover to the card", () => {
    const appCss = readFileSync("src/ui/styles.css", "utf8");
    const base = /font-family: (system-ui[^;]+);/.exec(appCss)?.[1];
    const parchment = /data-scheme="parchment"\] \{[^}]*font-family: ([^;]+);/.exec(appCss)?.[1];
    expect(base && CARD_CSS.includes(base)).toBeTruthy();
    expect(parchment && CARD_CSS.includes(parchment)).toBeTruthy();
    const root = document.createElement("div");
    renderRollCard(root, roll());
    const card = root.querySelector(".roll-card") as HTMLElement;
    card.getBoundingClientRect = () => ({ width: 250.4, height: 61.2 }) as DOMRect;
    expect(cardSize(root)).toEqual({ width: 251 + 2 * CARD_MARGIN, height: 62 + 2 * CARD_MARGIN });
  });

  it("uses the card when it can, and the notification when the card fails", async () => {
    const a = fakeHost("PLAYER");
    const cards: string[] = [];
    startRollNotices({ ...a.host, showCard: async (m) => void cards.push(m.label) });
    a.send(roll());
    expect(cards).toEqual(["Stomp"]);
    expect(a.shown).toEqual([]);
    const b = fakeHost("PLAYER");
    startRollNotices({ ...b.host, showCard: () => Promise.reject(new Error("no popover")) });
    b.send(roll());
    await new Promise((r) => setTimeout(r, 0));
    expect(b.shown).toHaveLength(1);
  });
});
