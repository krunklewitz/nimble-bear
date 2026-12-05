// The roll list for this session (v0.8.12), kept in the browser tab's sessionStorage: it survives
// a reload, and closing and reopening the Nimble Bear window in the same tab, and ends when the tab
// closes. Rolls aren't game data worth keeping longer. Everything read back goes through the same
// checks as rolls from other players (validate.ts).
import type { RollMessage } from "./types";
import { parseRollMessage } from "./validate";

const KEY = "nimble-bear-lab:rolls";

export function loadRollHistory(): RollMessage[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.flatMap((m) => parseRollMessage(m) ?? []) : [];
  } catch {
    return [];
  }
}

export function saveRollHistory(list: RollMessage[]): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: the list still works for this page */
  }
}
