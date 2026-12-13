// Other players' rolls pop up as Owlbear notifications from the background script (user report 2026-12-11:
// rolls only showed in the roller's window and in the roll logs).
import { describe, expect, it } from "vitest";
import { buildManifest, PROD_SITE_URL } from "../manifest.config";
import { cardFields, cardQueue, ROLL_CARD_MIN_MS, ROLL_CARD_MS, ROLL_CARD_SIZE, rollNoticeText, startRollNotices, type NoticeHost } from "../src/platform/rollNotices";
import { CARD_COLORS, CARD_CSS, CARD_MARGIN, CARD_MAX_WIDTH, cardSize, renderRollCard } from "../src/ui/rollCard";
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
    expect(buildManifest(PROD_SITE_URL, "1.2.3", "built-in").background_url).toBe(`${PROD_SITE_URL}background.html?v=1.2.3`);
    // The Dice+ build has no background script: the dice on the map are the announcement (user request 2026-12-13).
    expect("background_url" in buildManifest(PROD_SITE_URL, "1.2.3", "dice-plus")).toBe(false);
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
    expect(CARD_CSS).toMatch(/\.total \{ white-space: nowrap; font-size: 46px/);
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
    startRollNotices({ ...a.host, openCard: async (m) => void cards.push(m.label), closeCard: async () => undefined, sleep: () => new Promise(() => undefined) });
    a.send(roll());
    await new Promise((r) => setTimeout(r, 0));
    expect(cards).toEqual(["Stomp"]);
    expect(a.shown).toEqual([]);
    const b = fakeHost("PLAYER");
    startRollNotices({ ...b.host, openCard: () => Promise.reject(new Error("no popover")), closeCard: async () => undefined, sleep: async () => undefined });
    b.send(roll());
    await new Promise((r) => setTimeout(r, 0));
    expect(b.shown).toHaveLength(1);
  });
});

describe("roll card audit fixes (2026-12-11)", () => {
  /** A sleep the test ends by hand, to step through the queue's timing. */
  function clock() {
    const timers: { ms: number; done: () => void }[] = [];
    return {
      sleep: (ms: number) => new Promise<void>((r) => timers.push({ ms, done: r })),
      timers,
      async fire(i = 0) {
        timers.splice(i, 1)[0]?.done();
        for (let k = 0; k < 5; k++) await Promise.resolve();
      },
    };
  }
  const flush = async () => {
    for (let k = 0; k < 5; k++) await Promise.resolve();
  };

  it("rolls that arrive together each get a card in turn; any beyond the queue become notifications", async () => {
    const c = clock();
    const log: string[] = [];
    const fallback: string[] = [];
    const push = cardQueue(async (m) => void log.push(`open ${m.id}`), async () => void log.push("close"), (m) => fallback.push(m.id), c.sleep);
    for (const id of ["a", "b", "c", "d", "e"]) push(roll({ id }));
    await flush();
    // "a" is up; b, c, d wait (ROLL_CARD_QUEUE = 3) and "e" goes to a notification.
    expect(log).toEqual(["open a"]);
    expect(fallback).toEqual(["e"]);
    expect(c.timers.map((x) => x.ms)).toEqual([ROLL_CARD_MIN_MS]);
    await c.fire();
    expect(log).toEqual(["open a", "open b"]);
    await c.fire();
    await c.fire();
    await c.fire();
    // The last one stays its full time, then the card closes.
    expect(log).toEqual(["open a", "open b", "open c", "open d"]);
    expect(c.timers.map((x) => x.ms)).toEqual([ROLL_CARD_MS - ROLL_CARD_MIN_MS]);
    await c.fire();
    expect(log.at(-1)).toBe("close");
  });

  it("a roll arriving while a card is up replaces it after the short time, without closing in between", async () => {
    const c = clock();
    const log: string[] = [];
    const push = cardQueue(async (m) => void log.push(`open ${m.id}`), async () => void log.push("close"), () => undefined, c.sleep);
    push(roll({ id: "a" }));
    await flush();
    await c.fire();
    expect(c.timers.map((x) => x.ms)).toEqual([ROLL_CARD_MS - ROLL_CARD_MIN_MS]);
    push(roll({ id: "b" }));
    await flush();
    expect(log).toEqual(["open a", "open b"]);
    await c.fire(c.timers.findIndex((x) => x.ms === ROLL_CARD_MIN_MS));
    expect(log).not.toContain("close");
  });

  it("the card URL carries only what the card shows", () => {
    const big = roll({ detail: Array.from({ length: 40 }, () => "x".repeat(400)), at: "2026-12-11T00:00:00Z" });
    const f = cardFields(big);
    expect(f.detail).toEqual([]);
    expect(JSON.stringify(f).length).toBeLessThan(400);
    expect(f).toMatchObject({ character: "Test Kira", label: "Stomp", total: 14, privacy: "public" });
  });

  it("keeps each attack's result on the card, dropping only the total it already shows", () => {
    const root = document.createElement("div");
    renderRollCard(root, roll({ summary: "3× 1d6 → 4, 5 miss (total 9)", total: 9 }));
    expect(root.querySelector(".what")?.textContent).toBe("3× 1d6 → 4, 5 miss (total 9)");
    renderRollCard(root, roll({ summary: "1d20+3 → 23 (crit)", total: 23, crit: true }));
    expect(root.querySelector(".what")?.textContent).toBe("1d20+3Crit!");
  });

  it("long names wrap inside the card's maximum width instead of running off it", () => {
    expect(CARD_CSS).toMatch(/box-sizing: border-box; display: inline-flex/);
    expect(CARD_CSS).toContain(`max-width: ${CARD_MAX_WIDTH - 2 * CARD_MARGIN}px`);
    expect(CARD_CSS).toMatch(/\.who \{[^}]*overflow-wrap: anywhere/);
  });
});
