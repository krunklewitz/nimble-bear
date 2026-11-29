// Owlbear Rodeo implementation. APIs checked against docs.owlbear.rodeo/extensions
// (OBR.onReady/isReady, player.getRole/getName, theme.getTheme/onChange, notification.show,
// action.setBadgeText/setBadgeBackgroundColor). Tokens and party (checked 2026-11-28):
// scene.isReady/onReadyChange, scene.items.getItems/onChange (Item.name, Image text.plainText,
// layer), player.getSelection/select/onChange (Player.selection), scene.items.getItemBounds,
// viewport.animateToBounds, player.setMetadata/getMetadata, party.getPlayers/onChange
// (Player.metadata). Metadata keys are prefixed with our id (docs: Metadata best practices).
import OBR, { isImage, type Item, type Player, type Theme } from "@owlbear-rodeo/sdk";
import { createDicePlusTray } from "./dicePlus";
import type { AppTheme, HeroSummary, NotifyVariant, PartyMember, Platform, RevealBoard, Role, RollMessage, TokenInfo } from "./types";

/** Room metadata key for what the GM has revealed (docs: room metadata, under 16 kB in total). */
export const REVEALS_KEY = "com.krunklewitz.nimble-bear/reveals";
const isBoard = (d: unknown): d is RevealBoard => typeof d === "object" && d !== null && (d as RevealBoard).v === 1 && Array.isArray((d as RevealBoard).creatures);

/** Player metadata key for the hero this player has open. */
export const HERO_KEY = "com.krunklewitz.nimble-bear/hero";
const TOKEN_LAYERS = new Set(["CHARACTER", "MOUNT", "PROP"]);

const isHeroSummary = (d: unknown): d is HeroSummary =>
  typeof d === "object" && d !== null && (d as HeroSummary).v === 1 && typeof (d as HeroSummary).characterId === "string" && typeof (d as HeroSummary).name === "string";

function tokenOf(item: Item): TokenInfo {
  const label = isImage(item) ? item.text.plainText.trim() : "";
  return { id: item.id, name: label || item.name || "Token" };
}
const isToken = (item: Item) => isImage(item) && TOKEN_LAYERS.has(item.layer);

function member(p: Player, self: boolean): PartyMember {
  const hero = p.metadata[HERO_KEY];
  return { playerId: p.id, playerName: p.name, role: p.role, self, hero: isHeroSummary(hero) ? hero : undefined };
}

/** Runs an Owlbear call that needs an open scene; without one, gives the fallback. */
async function withScene<T>(fallback: T, fn: () => Promise<T>): Promise<T> {
  try {
    return (await OBR.scene.isReady()) ? await fn() : fallback;
  } catch {
    return fallback;
  }
}

/** Broadcast channel for rolls (docs: OBR.broadcast, 16 KB limit, destination REMOTE). */
export const ROLL_CHANNEL = "com.krunklewitz.nimble-bear/roll";

const isRollMessage = (d: unknown): d is RollMessage =>
  typeof d === "object" && d !== null && (d as RollMessage).v === 1 && typeof (d as RollMessage).label === "string" && Array.isArray((d as RollMessage).detail);

function toAppTheme(theme: Theme): AppTheme {
  return {
    mode: theme.mode,
    background: theme.background.default,
    paper: theme.background.paper,
    text: theme.text.primary,
    textSecondary: theme.text.secondary,
    primary: theme.primary.main,
    primaryContrast: theme.primary.contrastText,
  };
}

export function createOwlbearPlatform(): Platform {
  let role: Role = "PLAYER";
  const diceTray = createDicePlusTray();
  return {
    diceTray,
    host: "owlbear",
    ready: () =>
      new Promise<void>((resolve) => {
        if (OBR.isReady) resolve();
        else OBR.onReady(() => resolve());
      }),
    getRole: async (): Promise<Role> => (role = await OBR.player.getRole()),
    getPlayerName: () => OBR.player.getName(),
    getTheme: async () => toAppTheme(await OBR.theme.getTheme()),
    onThemeChange: (callback) => OBR.theme.onChange((theme) => callback(toAppTheme(theme))),
    notify: async (message: string, variant?: NotifyVariant) => {
      await OBR.notification.show(message, variant);
    },
    setUnsavedBadge: async (unsaved: boolean) => {
      // Badge text undefined removes the badge (docs: action.setBadgeText).
      if (unsaved) {
        await OBR.action.setBadgeBackgroundColor("#d4a72c");
        await OBR.action.setBadgeText("!");
      } else {
        await OBR.action.setBadgeText(undefined);
      }
    },
    sendRoll: async (message: RollMessage) => {
      if (message.privacy === "self") return;
      await OBR.broadcast.sendMessage(ROLL_CHANNEL, message, { destination: "REMOTE" });
    },
    onRoll: (callback) =>
      OBR.broadcast.onMessage(ROLL_CHANNEL, (event) => {
        if (!isRollMessage(event.data)) return;
        // GM-only rolls reach every client (broadcast can't target one player); non-GMs ignore them.
        if (event.data.privacy === "gm" && role !== "GM") return;
        if (event.data.privacy === "self") return;
        callback(event.data);
      }),

    onSceneReady: (callback) => {
      void OBR.scene.isReady().then(callback, () => callback(false));
      return OBR.scene.onReadyChange(callback);
    },
    onTokens: (callback) => {
      let off: (() => void) | undefined;
      const listen = (ready: boolean) => {
        off?.();
        off = undefined;
        if (!ready) return callback([]);
        void OBR.scene.items.getItems(isToken).then((items) => callback(items.map(tokenOf)), () => callback([]));
        off = OBR.scene.items.onChange((items) => callback(items.filter(isToken).map(tokenOf)));
      };
      void OBR.scene.isReady().then(listen, () => listen(false));
      const offReady = OBR.scene.onReadyChange(listen);
      return () => {
        off?.();
        offReady();
      };
    },
    getSelectedTokens: () =>
      withScene<TokenInfo[]>([], async () => {
        const ids = (await OBR.player.getSelection()) ?? [];
        if (!ids.length) return [];
        const items = await OBR.scene.items.getItems(ids);
        return items.filter(isToken).map(tokenOf);
      }),
    onSelection: (callback) => {
      void OBR.player.getSelection().then((ids) => callback(ids ?? []), () => callback([]));
      return OBR.player.onChange((p) => callback(p.selection ?? []));
    },
    focusToken: (id) =>
      withScene(undefined, async () => {
        const found = await OBR.scene.items.getItems([id]);
        if (!found.length) return;
        await OBR.player.select([id], true);
        await OBR.viewport.animateToBounds(await OBR.scene.items.getItemBounds([id]));
      }),

    publishReveals: async (board) => {
      await OBR.room.setMetadata({ [REVEALS_KEY]: board ?? undefined });
    },
    onReveals: (callback) => {
      const read = (m: Record<string, unknown>) => callback(isBoard(m[REVEALS_KEY]) ? (m[REVEALS_KEY] as RevealBoard) : null);
      void OBR.room.getMetadata().then(read, () => callback(null));
      return OBR.room.onMetadataChange(read);
    },
    publishHero: async (summary) => {
      await OBR.player.setMetadata({ [HERO_KEY]: summary ?? undefined });
    },
    onParty: (callback) => {
      let others: Player[] = [];
      let self: PartyMember | null = null;
      const emit = () => callback([...(self ? [self] : []), ...others.map((p) => member(p, false))]);
      const selfFrom = async () => {
        const [name, metadata, r] = await Promise.all([OBR.player.getName(), OBR.player.getMetadata(), OBR.player.getRole()]);
        const hero = metadata[HERO_KEY];
        self = { playerId: OBR.player.id, playerName: name, role: r, self: true, hero: isHeroSummary(hero) ? hero : undefined };
      };
      void Promise.all([selfFrom(), OBR.party.getPlayers().then((p) => void (others = p))]).then(emit, emit);
      const offParty = OBR.party.onChange((p) => {
        others = p;
        emit();
      });
      const offSelf = OBR.player.onChange((p) => {
        self = member(p, true);
        emit();
      });
      return () => {
        offParty();
        offSelf();
      };
    },
  };
}

export const isInOwlbear = (): boolean => OBR.isAvailable;
