// Settings kept on this device only (Lab Settings tab, user request 2026-12-10): the colour scheme, and how monster
// rolls start out (who sees them; 3D dice is MONSTER_DICE_KEY in DiceTray).
import type { AppTheme, RollMessage } from "../platform/types";

export type Privacy = RollMessage["privacy"];
export type Scheme = "owlbear" | "frost" | "parchment";

const PRIVACY_KEY = "nimble-bear-lab:monster-roll-privacy";
/** Lab before v0.9.11 remembered the GM's last Show to here (v0.8.x's key, in Lab's storage). */
const OLD_PRIVACY_KEY = "nimble-bear-lab:gm-roll-privacy";
const ROLL_MODE_KEY = "nimble-bear-lab:hero-roll-mode";
const SCHEME_KEY = "nimble-bear-lab:color-scheme";

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* per-device convenience */
  }
};

/** Who sees a monster roll unless changed on the roll: GM only until the GM picks otherwise (v0.9.11). */
export function monsterPrivacy(): Privacy {
  // Falls back to the last choice v0.8.x remembered, so a GM who rolled to Everyone keeps that (audit 2026-12-11).
  const v = read(PRIVACY_KEY) ?? read(OLD_PRIVACY_KEY);
  return v === "public" || v === "self" || v === "gm" ? v : "gm";
}
export const setMonsterPrivacy = (p: Privacy) => write(PRIVACY_KEY, p);

/** How a hero's roll buttons work (user request 2026-12-16): at once, or through the roll window. Stays until changed. */
export type RollMode = "one-click" | "dialog";
export const rollMode = (): RollMode => (read(ROLL_MODE_KEY) === "dialog" ? "dialog" : "one-click");
export const setRollMode = (m: RollMode) => write(ROLL_MODE_KEY, m);

export function colorScheme(): Scheme {
  const v = read(SCHEME_KEY);
  return v === "frost" || v === "parchment" ? v : "owlbear";
}
export const setColorScheme = (s: Scheme) => write(SCHEME_KEY, s);

/** The schemes offered. Owlbear: the room's own light or dark colours (as before). */
export const SCHEMES: { id: Scheme; name: string; text: string; theme?: AppTheme }[] = [
  { id: "owlbear", name: "Owlbear", text: "Follows Owlbear's light or dark theme" },
  {
    id: "frost",
    name: "Frost",
    text: "Icy blues on snow white, for a blizzard",
    theme: { mode: "LIGHT", background: "#e6f2fa", paper: "#f8fcff", text: "#0e2a3f", textSecondary: "#47677d", primary: "#1f7fbf", primaryContrast: "#ffffff" },
  },
  {
    id: "parchment",
    name: "Parchment",
    text: "Brown ink and deep red on old paper",
    theme: { mode: "LIGHT", background: "#efe2c2", paper: "#f9f0d8", text: "#3a2716", textSecondary: "#6f5940", primary: "#8e2f1e", primaryContrast: "#fff7e6" },
  },
];
