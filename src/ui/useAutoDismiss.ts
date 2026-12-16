// The roll result that slides up goes away by itself, or with the next tap, on it or anywhere else (one-tap rolls, user
// request 2026-12-16), so there is no Done to press. It stays while its Show to is in use or the mouse was moved onto it
// (it often slides up under a resting mouse, which doesn't count). Every roll is also in the roll log.
import { useEffect, type RefObject } from "react";

export const RESULT_MS = 8000;
/** How far the mouse must move over the result to count as reading it (px). */
const MOVED = 24;

/** `shown`: changes with each new result (restarts the time), or null while there is nothing to close yet. */
export function useAutoDismiss(ref: RefObject<HTMLElement | null>, shown: string | number | null, close: () => void, ms = RESULT_MS): void {
  useEffect(() => {
    if (shown === null) return;
    let left = ms;
    const step = 250;
    let from: { x: number; y: number } | null = null;
    let reading = false;
    const move = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !ref.current?.contains(e.target)) {
        from = null;
        reading = false;
      } else if (!from) from = { x: e.clientX, y: e.clientY };
      else if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > MOVED) reading = true;
    };
    const inUse = () => {
      const el = ref.current;
      return !!el && (reading || (document.activeElement instanceof HTMLSelectElement && el.contains(document.activeElement)));
    };
    const timer = setInterval(() => {
      if (inUse()) return;
      left -= step;
      if (left <= 0) close();
    }, step);
    const tap = (e: PointerEvent) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      // The result may cover the Roll button just used: a tap on it clears it away. Its own controls still work.
      if (ref.current?.contains(t)) {
        if (!t.closest("button, select, label")) close();
        return;
      }
      // Another roll button replaces the result itself (and a monster's keeps the Show to chosen for this run of rolls).
      if (t.closest(".dice-roll, .roll-btn")) return;
      close();
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerdown", tap);
    return () => {
      clearInterval(timer);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerdown", tap);
    };
    // `close` is made anew on every render; what matters is which result is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, ms]);
}
