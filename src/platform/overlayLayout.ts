// Where a token's HP bar and conditions go (tokenOverlays.ts). Pure (no SDK), so it can be tested.
import type { TokenOverlay } from "./types";

/** Green above half, amber above a quarter, red below (the colour of the remaining HP). */
export function hpColor(fraction: number): string {
  return fraction > 0.5 ? "#3fb950" : fraction > 0.25 ? "#d29922" : "#f85149";
}

/** Where each part goes, under the token, sized to it. Pure, so it can be tested. */
export function layout(bounds: { min: { x: number; y: number }; max: { x: number; y: number } }, overlay: TokenOverlay) {
  const width = Math.max(1, bounds.max.x - bounds.min.x);
  const barHeight = Math.max(6, Math.round(width * 0.07));
  const top = bounds.max.y + Math.round(barHeight * 0.4);
  const fraction = overlay.hp ? Math.max(0, Math.min(1, overlay.hp.current / Math.max(1, overlay.hp.max))) : 0;
  return {
    bar: overlay.hp ? { x: bounds.min.x, y: top, width, height: barHeight, fillWidth: Math.max(0.01, width * fraction), color: hpColor(fraction) } : null,
    conditions: overlay.conditions.length ? { x: (bounds.min.x + bounds.max.x) / 2, y: top + (overlay.hp ? barHeight : 0) + 4, text: overlay.conditions.join(", "), fontSize: Math.max(12, Math.round(width * 0.11)) } : null,
  };
}
