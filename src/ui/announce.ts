// One live region that is always on the page, so screen readers announce each roll's result (audit 2026-12-11:
// a live region added together with its text is usually not read out).
let region: HTMLElement | undefined;

export function announce(text: string): void {
  if (typeof document === "undefined") return;
  if (!region || !region.isConnected) {
    region = document.createElement("div");
    region.setAttribute("aria-live", "polite");
    region.setAttribute("role", "status");
    region.className = "visually-hidden";
    document.body.append(region);
  }
  const r = region;
  r.textContent = "";
  // A moment later, so the same text twice in a row is still read.
  setTimeout(() => (r.textContent = text), 50);
}

/** "Stomp: 14, crit" */
export const rollAnnouncement = (m: { label: string; total: number; crit: boolean; miss: boolean }): string => `${m.label}: ${m.total}${m.crit ? ", crit" : m.miss ? ", miss" : ""}`;
