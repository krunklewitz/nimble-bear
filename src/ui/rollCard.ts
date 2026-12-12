// The roll card other players see over the Owlbear map (user request 2026-12-11: bigger than Owlbear's
// notification, larger text, and dark text on the miss colour). Plain DOM: it's its own small page.
import type { RollMessage } from "../platform/types";

/** Light backgrounds with near-black text, so every card reads clearly (WCAG AA or better). */
export const CARD_COLORS = {
  normal: { background: "#ffffff", text: "#111111", border: "#6b4fd8" },
  crit: { background: "#c9f2c7", text: "#0b2a0a", border: "#1f8a1a" },
  miss: { background: "#ffd9a8", text: "#111111", border: "#c46a00" },
} as const;

/** Room around the card for its shadow, inside the popover. */
export const CARD_MARGIN = 6;
/** The widest the card gets; longer names wrap onto more lines. */
export const CARD_MAX_WIDTH = 640;

export const CARD_CSS = `
  html, body { margin: 0; background: transparent; }
  /* The extension's own fonts (styles.css): its usual one, and Georgia with the Parchment colour scheme. */
  :root { font-family: system-ui, "Segoe UI", Roboto, sans-serif; line-height: 1.45; }
  :root[data-scheme="parchment"] { font-family: Georgia, "Palatino Linotype", "Book Antiqua", serif; }
  /* Sized by its content, not by the popover it opens in, so it can be measured and the popover fitted to it. */
  body { padding: ${CARD_MARGIN}px; width: max-content; }
  .roll-card { box-sizing: border-box; display: inline-flex; align-items: center; gap: 14px; padding: 8px 16px 8px 14px; max-width: ${CARD_MAX_WIDTH - 2 * CARD_MARGIN}px;
    border: 2px solid var(--border); border-radius: 12px; background: var(--bg); color: var(--fg); cursor: pointer;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35); }
  .roll-card .total { white-space: nowrap; font-size: 46px; font-weight: 800; line-height: 1; min-width: 1.2em; text-align: center; }
  .roll-card .who { font-size: 20px; font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }
  .roll-card .what { font-size: 18px; line-height: 1.3; overflow-wrap: anywhere; }
  .roll-card .tag { font-weight: 800; text-transform: uppercase; margin-left: 8px; }
`;

/** The popover size that fits the card drawn in `root` (the card plus its margin), capped at CARD_MAX_WIDTH (the card wraps its text to fit). */
export function cardSize(root: HTMLElement): { width: number; height: number } {
  const r = root.querySelector(".roll-card")?.getBoundingClientRect();
  if (!r) return { width: 0, height: 0 };
  return { width: Math.min(CARD_MAX_WIDTH, Math.ceil(r.width) + 2 * CARD_MARGIN), height: Math.ceil(r.height) + 2 * CARD_MARGIN };
}

/** Draws the card for a roll into `root`. */
export function renderRollCard(root: HTMLElement, m: RollMessage): void {
  const kind = m.crit ? "crit" : m.miss ? "miss" : "normal";
  const c = CARD_COLORS[kind];
  const card = document.createElement("div");
  card.className = `roll-card ${kind}`;
  card.setAttribute("role", "status");
  card.style.setProperty("--bg", c.background);
  card.style.setProperty("--fg", c.text);
  card.style.setProperty("--border", c.border);
  const total = document.createElement("div");
  total.className = "total";
  total.textContent = String(m.total);
  const body = document.createElement("div");
  const who = document.createElement("div");
  who.className = "who";
  who.textContent = `🎲 ${m.character || m.player || "Someone"} · ${m.label}`;
  const what = document.createElement("div");
  what.className = "what";
  // "2d6+3 → 14": the total is already shown big, so "→ 14" goes; anything else after the arrow (each attack of a
  // repeated attack: "3× 1d6 → 4, 5 miss (total 9)") stays (audit 2026-12-11).
  const arrow = new RegExp(`\\s*→\\s*${m.total}(\\s*\\((?:crit|miss)[^)]*\\))?\\s*$`, "i");
  what.textContent = (arrow.test(m.summary) ? m.summary.replace(arrow, "") : m.summary).trim() || " ";
  const tagText = m.crit ? "Crit!" : m.miss ? "Miss" : "";
  if (tagText) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = tagText;
    what.append(tag);
  }
  if (m.privacy === "gm") {
    const gm = document.createElement("span");
    gm.className = "tag";
    gm.textContent = "(GM only)";
    what.append(gm);
  }
  body.append(who, what);
  card.append(total, body);
  root.replaceChildren(card);
}
