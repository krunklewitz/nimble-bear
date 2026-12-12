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

export const CARD_CSS = `
  html, body { margin: 0; background: transparent; }
  /* The extension's own fonts (styles.css): its usual one, and Georgia with the Parchment colour scheme. */
  :root { font-family: system-ui, "Segoe UI", Roboto, sans-serif; line-height: 1.45; }
  :root[data-scheme="parchment"] { font-family: Georgia, "Palatino Linotype", "Book Antiqua", serif; }
  body { padding: ${CARD_MARGIN}px; display: inline-block; }
  .roll-card { display: inline-flex; align-items: center; gap: 14px; padding: 8px 16px 8px 14px; white-space: nowrap;
    border: 2px solid var(--border); border-radius: 12px; background: var(--bg); color: var(--fg); cursor: pointer;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35); }
  .roll-card .total { font-size: 46px; font-weight: 800; line-height: 1; min-width: 1.2em; text-align: center; }
  .roll-card .who { font-size: 20px; font-weight: 700; line-height: 1.25; }
  .roll-card .what { font-size: 18px; line-height: 1.3; }
  .roll-card .tag { font-weight: 800; text-transform: uppercase; margin-left: 8px; }
`;

/** The popover size that fits the card drawn in `root` (the card plus its margin), capped to stay on screen. */
export function cardSize(root: HTMLElement): { width: number; height: number } {
  const r = root.querySelector(".roll-card")?.getBoundingClientRect();
  if (!r) return { width: 0, height: 0 };
  return { width: Math.min(720, Math.ceil(r.width) + 2 * CARD_MARGIN), height: Math.ceil(r.height) + 2 * CARD_MARGIN };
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
  // "2d6+3 → 14": the total is already shown big.
  what.textContent = m.summary.replace(/\s*→.*$/, "").trim() || " ";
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
