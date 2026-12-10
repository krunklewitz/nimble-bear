// The app's view of its host. Only files in src/platform/ implement this.

export type Host = "owlbear" | "standalone";
export type Role = "GM" | "PLAYER";
export type NotifyVariant = "DEFAULT" | "ERROR" | "INFO" | "SUCCESS" | "WARNING";

/** Colors the UI uses, taken from Owlbear's theme when embedded. */
export interface AppTheme {
  mode: "DARK" | "LIGHT";
  background: string;
  paper: string;
  text: string;
  textSecondary: string;
  primary: string;
  primaryContrast: string;
}

/** A roll shared with the room (kept well under Owlbear's 16 KB broadcast limit). */
export interface RollMessage {
  v: 1;
  id: string;
  character: string;
  player: string;
  label: string;
  /** e.g. "1d8+2 → 7" */
  summary: string;
  total: number;
  /** Full breakdown, one line per part. */
  detail: string[];
  crit: boolean;
  miss: boolean;
  privacy: "public" | "gm" | "self";
  at: string;
}

export interface Platform {
  readonly host: Host;
  /** Resolves once the host is ready to talk to. */
  ready(): Promise<void>;
  getRole(): Promise<Role>;
  getPlayerName(): Promise<string>;
  getTheme(): Promise<AppTheme>;
  /** Returns an unsubscribe function. */
  onThemeChange(callback: (theme: AppTheme) => void): () => void;
  notify(message: string, variant?: NotifyVariant): Promise<void>;
  /** Shows or clears a marker on the extension icon (Owlbear action badge). */
  setUnsavedBadge(unsaved: boolean): Promise<void>;
  /** Sends a roll to other players (public, or GM only). "self" rolls are never sent. */
  sendRoll(message: RollMessage): Promise<void>;
  /** Rolls from other players that this player may see. Returns an unsubscribe function. */
  onRoll(callback: (message: RollMessage) => void): () => void;

  /** Whether a map (scene) is open. Calls back now and on every change. */
  onSceneReady(callback: (ready: boolean) => void): () => void;
  /** Tokens (images on the Character, Mount and Prop layers) on the open map; [] without one. Calls back now and on every change. */
  onTokens(callback: (tokens: TokenInfo[]) => void): () => void;
  /** The tokens this player has selected; [] without a map. */
  getSelectedTokens(): Promise<TokenInfo[]>;
  /** Ids this player has selected. Calls back now and on every change. */
  onSelection(callback: (ids: string[]) => void): () => void;
  /** Selects a token and moves the view to it. */
  focusToken(id: string): Promise<void>;

  /** Shares this player's open hero with the GM (null clears it). */
  publishHero(summary: HeroSummary | null): Promise<void>;
  /** Everyone in the room (this player included) and their shared heroes. Calls back now and on every change. */
  onParty(callback: (members: PartyMember[]) => void): () => void;

  /**
   * Sends this player's open hero (the whole character, see app/heroCopies.ts) to the GM. Sent as
   * broadcast messages, in parts when long; never stored in the room. Resolves false when it's too
   * long to send.
   */
  sendHeroSheet(payload: unknown): Promise<boolean>;
  /** GM: heroes players send, unchecked (app/heroCopies.ts checks them). Returns an unsubscribe function. */
  onHeroSheet(callback: (payload: unknown) => void): () => void;
  /** GM: asks every player's Nimble Bear to send its open hero now. */
  requestHeroSheets(): Promise<void>;
  /** The GM asked for open heroes. Returns an unsubscribe function. */
  onHeroSheetRequest(callback: () => void): () => void;

  /**
   * GM: what linked monster tokens show everyone on the map (an HP bar, conditions), by token id.
   * Replaces what was shown before: tokens left out lose theirs. Does nothing without a map.
   */
  setTokenOverlays(overlays: Record<string, TokenOverlay>): Promise<void>;

  /** GM: shows players the revealed creatures (null clears it). */
  publishReveals(board: RevealBoard | null): Promise<void>;
  /** What the GM has revealed. Calls back now and on every change. */
  onReveals(callback: (board: RevealBoard | null) => void): () => void;

  /** A 3D dice tray extension to throw dice in, if this host can have one. */
  readonly diceTray: DiceTray | null;
}

/** What a monster's token shows on the map: an HP bar (when given) and its conditions. */
export interface TokenOverlay {
  hp?: { current: number; max: number } | undefined;
  /** The monster's name under its token (Lab 2026-12-10), when the GM shows it. */
  name?: string | undefined;
  /** A coloured ring round the token (Lab 2026-12-10): mustard at half HP or less, red in its Last Stand. */
  ring?: "bloodied" | "last-stand" | undefined;
  conditions: string[];
}

/** A token on the Owlbear map. */
export interface TokenInfo {
  id: string;
  name: string;
}

/**
 * A player's open hero, shared with the GM through Owlbear player metadata (small: well under
 * the 16 KB limit). Only what the GM's tracker needs.
 */
export interface HeroSummary {
  v: 1;
  characterId: string;
  name: string;
  level: number;
  className: string;
  ancestry: string;
  hp: number;
  hpMax: number;
  tempHp: number;
  wounds: number;
  woundsMax: number;
  dying: boolean;
  dead: boolean;
  conditions: string[];
  /** In combat (on the player's own turn tracker): actions left, and whether it's others' turns. */
  combat?: { round: number; actions: number; offTurn: boolean } | undefined;
  updatedAt: string;
}

export interface PartyMember {
  playerId: string;
  playerName: string;
  role: Role;
  /** This is the person using this copy of the app. */
  self: boolean;
  hero?: HeroSummary | undefined;
}

/** Dice thrown in a 3D dice tray: count dice of each size. Values come back per group, in order. */
export interface DiceThrowGroup {
  sides: number;
  count: number;
}

export interface DiceTray {
  /** The name shown to the user, e.g. "Dice+". */
  readonly name: string;
  /** Whether the tray extension is in this room and answering. */
  available(): Promise<boolean>;
  /** Throws the dice and resolves with each group's values once they settle. `label` names the
   * roll in the tray's own results ("Vex: Dagger"). */
  throwDice(groups: DiceThrowGroup[], privacy: RollMessage["privacy"], label?: string): Promise<number[][]>;
}

/** What the GM has chosen to show players about the fight (Owlbear room metadata, kept small). */
export interface RevealBoard {
  v: 1;
  round: number;
  creatures: {
    id: string;
    /** The monster's name, or a stand-in when its name isn't revealed. */
    name: string;
    status?: string | undefined;
    conditions?: string[] | undefined;
    abilities?: { name: string; text: string }[] | undefined;
  }[];
  /** Ability text was shortened to fit Owlbear's room storage. */
  trimmed?: boolean | undefined;
  /** Creatures left off the end of the list to fit Owlbear's room storage. */
  hidden?: number | undefined;
  updatedAt: string;
}
