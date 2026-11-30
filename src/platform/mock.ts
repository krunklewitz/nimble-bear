// Stand-in used when the site is opened in a normal browser tab (development,
// tests, and the pop-out fallback). No Owlbear calls.
import { cryptoRng } from "./random";
import type { AppTheme, DiceTray, HeroSummary, PartyMember, Platform, RevealBoard, Role, TokenInfo, TokenOverlay } from "./types";

export const DARK_THEME: AppTheme = {
  mode: "DARK",
  background: "#1e2231",
  paper: "#2b3044",
  text: "#ffffff",
  textSecondary: "#b8bdd1",
  primary: "#bb99ff",
  primaryContrast: "#1e2231",
};

export const LIGHT_THEME: AppTheme = {
  mode: "LIGHT",
  background: "#f4f4f7",
  paper: "#ffffff",
  text: "#1e2231",
  textSecondary: "#4b5068",
  primary: "#6a40c4",
  primaryContrast: "#ffffff",
};

export interface MockOptions {
  role?: Role;
  playerName?: string;
  theme?: AppTheme;
  /** Tokens on a pretend map (tests). */
  tokens?: TokenInfo[];
  /** Other players and their heroes (tests). */
  party?: PartyMember[];
  /** Called with what tokens would show (tests). */
  onTokenOverlays?: (overlays: Record<string, TokenOverlay>) => void;
  /** A pretend 3D dice tray (tests, and ?tray=mock in a browser tab). */
  diceTray?: DiceTray | null;
}

/** A stand-in tray: random dice after a short wait, so the 3D path can be tried without Owlbear. */
export function createMockDiceTray(delayMs = 300): DiceTray {
  return {
    name: "Test tray",
    available: async () => true,
    throwDice: (groups) => new Promise((resolve) => setTimeout(() => resolve(groups.map((g) => Array.from({ length: g.count }, () => cryptoRng(g.sides)))), delayMs)),
  };
}

function systemTheme(): AppTheme {
  const dark = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
  return dark ? DARK_THEME : LIGHT_THEME;
}

export function createMockPlatform(options: MockOptions = {}): Platform {
  const notices: string[] = [];
  const tokens = options.tokens ?? [];
  // A pretend map starts with its first token selected.
  let selection: string[] = tokens[0] ? [tokens[0].id] : [];
  let hero: HeroSummary | null = null;
  const partyListeners = new Set<(m: PartyMember[]) => void>();
  let board: RevealBoard | null = null;
  const boardListeners = new Set<(b: RevealBoard | null) => void>();
  const selectionListeners = new Set<(ids: string[]) => void>();
  const sheetListeners = new Set<(payload: unknown) => void>();
  const requestListeners = new Set<() => void>();
  const party = (): PartyMember[] => [{ playerId: "self", playerName: options.playerName ?? "Test Player", role: options.role ?? "PLAYER", self: true, hero: hero ?? undefined }, ...(options.party ?? [])];
  return {
    diceTray: options.diceTray ?? null,
    onSceneReady: (callback) => {
      callback(tokens.length > 0);
      return () => undefined;
    },
    onTokens: (callback) => {
      callback(tokens);
      return () => undefined;
    },
    getSelectedTokens: async () => tokens.filter((t) => selection.includes(t.id)),
    onSelection: (callback) => {
      callback(selection);
      selectionListeners.add(callback);
      return () => selectionListeners.delete(callback);
    },
    focusToken: async (id) => {
      selection = [id];
      for (const l of selectionListeners) l(selection);
    },
    setTokenOverlays: async (overlays) => {
      options.onTokenOverlays?.(overlays);
    },
    publishReveals: async (b) => {
      board = b;
      for (const l of boardListeners) l(board);
    },
    onReveals: (callback) => {
      callback(board);
      boardListeners.add(callback);
      return () => boardListeners.delete(callback);
    },
    // One browser tab plays both sides: a hero this tab sends comes straight back to its GM tools.
    sendHeroSheet: async (payload) => {
      const copy: unknown = JSON.parse(JSON.stringify(payload));
      for (const l of sheetListeners) l(copy);
      return true;
    },
    onHeroSheet: (callback) => {
      sheetListeners.add(callback);
      return () => sheetListeners.delete(callback);
    },
    requestHeroSheets: async () => {
      for (const l of requestListeners) l();
    },
    onHeroSheetRequest: (callback) => {
      requestListeners.add(callback);
      return () => requestListeners.delete(callback);
    },
    publishHero: async (summary) => {
      hero = summary;
      for (const l of partyListeners) l(party());
    },
    onParty: (callback) => {
      callback(party());
      partyListeners.add(callback);
      return () => partyListeners.delete(callback);
    },
    host: "standalone",
    ready: async () => undefined,
    getRole: async () => options.role ?? "PLAYER",
    getPlayerName: async () => options.playerName ?? "Test Player",
    getTheme: async () => options.theme ?? systemTheme(),
    onThemeChange: () => () => undefined,
    notify: async (message) => {
      notices.push(message);
      console.info(`[notification] ${message}`);
    },
    setUnsavedBadge: async () => undefined,
    sendRoll: async () => undefined,
    onRoll: () => () => undefined,
  };
}
