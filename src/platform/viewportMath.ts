// Where "Find on map" moves the view (v0.8.9). Owlbear's animateToBounds fills the screen with the
// token (the GM found that far too close), so instead the view keeps its zoom and centres on the
// token, zooming only when the token would be tiny or huge. Owlbear's viewport transform (docs:
// docs.owlbear.rodeo/extensions/apis/viewport, read 2026-12-02) is a position and a scale; a
// scene point p is drawn at p × scale + position on screen.

export interface Bounds {
  min: { x: number; y: number };
  max: { x: number; y: number };
}

/** The token's width as a share of the screen width: no smaller than MIN, no bigger than MAX. */
const MIN_SHARE = 1 / 14;
const MAX_SHARE = 1 / 5;

export function viewToFind(bounds: Bounds, scale: number, width: number, height: number): { position: { x: number; y: number }; scale: number } {
  const w = Math.max(1, bounds.max.x - bounds.min.x);
  const share = (w * scale) / Math.max(1, width);
  const next = share < MIN_SHARE ? (MIN_SHARE * width) / w : share > MAX_SHARE ? (MAX_SHARE * width) / w : scale;
  const cx = (bounds.min.x + bounds.max.x) / 2;
  const cy = (bounds.min.y + bounds.max.y) / 2;
  return { scale: next, position: { x: width / 2 - cx * next, y: height / 2 - cy * next } };
}
