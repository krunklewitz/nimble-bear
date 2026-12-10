// Where a token's HP bar, name and conditions go (tokenOverlays.ts). Pure (no SDK), so it can be tested.
// Lab 2026-12-10: the name and conditions are Owlbear Text items in map units, sized from the token, so they grow and
// shrink with the token when the map zooms (Labels stay one size on screen, so they looked huge when zoomed out).
import type { TokenOverlay } from "./types";

/** Green above half, amber above a quarter, red below (the colour of the remaining HP). */
export function hpColor(fraction: number): string {
  return fraction > 0.5 ? "#3fb950" : fraction > 0.25 ? "#d29922" : "#f85149";
}

/** Ring colours: mustard when Bloodied (half HP or less), red in a Last Stand. */
export const RING_COLOR = { bloodied: "#d4a72c", "last-stand": "#e5534b" } as const;

/** Rough width of one character, as a share of the font size (a bold UI font). */
const CHAR_WIDTH = 0.58;

/** Shortens text to fit `width` at `fontSize` ("Bandit Capt…"). */
export function fitText(text: string, width: number, fontSize: number): string {
  const max = Math.max(3, Math.floor(width / (fontSize * CHAR_WIDTH)));
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export interface TextBox {
  /** Centre of the text, and the left edge of its box (Text items are placed by their top-left corner). */
  x: number;
  left: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
}

/** Where each part goes, under the token, sized to it: HP bar, then the name, then the conditions. */
export function layout(bounds: { min: { x: number; y: number }; max: { x: number; y: number } }, overlay: TokenOverlay) {
  const width = Math.max(1, bounds.max.x - bounds.min.x);
  const centre = (bounds.min.x + bounds.max.x) / 2;
  const barHeight = Math.max(2, Math.round(width * 0.07));
  const top = bounds.max.y + Math.round(barHeight * 0.4);
  const fraction = overlay.hp ? Math.max(0, Math.min(1, overlay.hp.current / Math.max(1, overlay.hp.max))) : 0;
  // Text may run a little wider than the token (names are often longer than a token is wide).
  const textWidth = width * 1.5;
  let y = top + (overlay.hp ? barHeight : 0) + Math.round(width * 0.02);
  const box = (text: string, fontSize: number): TextBox => {
    const height = Math.round(fontSize * 1.3);
    const b = { x: centre, left: centre - textWidth / 2, y, width: textWidth, height, text: fitText(text, textWidth, fontSize), fontSize };
    y += height;
    return b;
  };
  const nameSize = Math.max(4, Math.round(width * 0.14));
  const conditionSize = Math.max(3, Math.round(width * 0.11));
  const height = Math.max(1, bounds.max.y - bounds.min.y);
  // Centred on the token, a little bigger than it (Owlbear places a circle by its centre).
  const ring = overlay.ring
    ? { x: centre, y: (bounds.min.y + bounds.max.y) / 2, width: width * 1.06, height: height * 1.06, strokeWidth: Math.max(2, Math.round(width * 0.045)), color: RING_COLOR[overlay.ring] }
    : null;
  return {
    ring,
    bar: overlay.hp ? { x: bounds.min.x, y: top, width, height: barHeight, fillWidth: Math.max(0.01, width * fraction), color: hpColor(fraction) } : null,
    name: overlay.name ? box(overlay.name, nameSize) : null,
    conditions: overlay.conditions.length ? box(overlay.conditions.join(" · "), conditionSize) : null,
  };
}
