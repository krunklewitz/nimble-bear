// Owlbear Rodeo implementation. APIs checked against docs.owlbear.rodeo/extensions
// (OBR.onReady/isReady, player.getRole/getName, theme.getTheme/onChange, notification.show,
// action.setBadgeText/setBadgeBackgroundColor). Tokens and party (checked 2026-11-28):
// scene.isReady/onReadyChange, scene.items.getItems/onChange (Item.name, Image text.plainText,
// layer), player.getSelection/select/onChange (Player.selection), scene.items.getItemBounds,
// viewport.animateToBounds, player.setMetadata/getMetadata, party.getPlayers/onChange
// (Player.metadata). Metadata keys are prefixed with our id (docs: Metadata best practices).
//
// Player and room metadata can be written by any player in the room, so everything read from it
// (and every broadcast) goes through the checks in validate.ts: bad entries and fields are dropped.
import OBR, { isImage, type Item, type Player, type Theme } from "@owlbear-rodeo/sdk";
import { createDicePlusTray } from "./dicePlus";
import { DICE_ROLLER } from "./variant";
import { parsePart, Reassembler, splitText } from "./chunks";
import { syncTokenOverlays } from "./tokenOverlays";
import { viewToFind } from "./viewportMath";
import { newId } from "./files";
import type { AppTheme, NotifyVariant, PartyMember, Platform, Role, RollMessage, TokenInfo } from "./types";
import { parseHeroSummary, parseRevealBoard, parseRollMessage } from "./validate";

/** Room metadata key for what the GM has revealed (docs: room metadata, under 16 kB in total). */
export const REVEALS_KEY = "com.krunklewitz.nimble-bear-lab/reveals";

/** Player metadata key for the hero this player has open. */
export const HERO_KEY = "com.krunklewitz.nimble-bear-lab/hero";
const TOKEN_LAYERS = new Set(["CHARACTER", "MOUNT", "PROP"]);

function tokenOf(item: Item): TokenInfo {
  const label = isImage(item) ? item.text.plainText.trim() : "";
  return { id: item.id, name: label || item.name || "Token" };
}
const isToken = (item: Item) => isImage(item) && TOKEN_LAYERS.has(item.layer);

function member(p: Player, self: boolean): PartyMember {
  return { playerId: p.id, playerName: p.name, role: p.role, self, hero: parseHeroSummary(p.metadata[HERO_KEY]) };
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
export const ROLL_CHANNEL = "com.krunklewitz.nimble-bear-lab/roll";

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

/** Broadcast channels for heroes sent to the GM, in parts (chunks.ts), and the GM asking for them. */
export const HERO_SHEET_CHANNEL = "com.krunklewitz.nimble-bear-lab/hero-sheet";
export const HERO_REQUEST_CHANNEL = "com.krunklewitz.nimble-bear-lab/hero-request";

export function createOwlbearPlatform(): Platform {
  let role: Role = "PLAYER";
  // Built-in dice (user request 2026-12-11): rolls stay in Nimble Bear's own window, with its own dice. Dice+ build
  // (user request 2026-12-13): rolls are thrown in the Dice+ tray on the map. See variant.ts.
  const diceTray = DICE_ROLLER === "dice-plus" ? createDicePlusTray() : null;
  const parts = new Reassembler();
  return {
    diceTray,
    sendHeroSheet: async (payload) => {
      const list = splitText(newId(), JSON.stringify(payload));
      if (!list) return false;
      // A broadcast reaches every other client; only the GM's copy of the app keeps it.
      for (const p of list) await OBR.broadcast.sendMessage(HERO_SHEET_CHANNEL, p, { destination: "REMOTE" });
      return true;
    },
    onHeroSheet: (callback) => {
      void OBR.player.getRole().then((r) => void (role = r), () => undefined);
      return OBR.broadcast.onMessage(HERO_SHEET_CHANNEL, (event) => {
        if (role !== "GM") return;
        const p = parsePart(event.data);
        const text = p ? parts.add(event.connectionId, p) : null;
        if (text === null) return;
        try {
          callback(JSON.parse(text));
        } catch {
          /* not JSON: ignored */
        }
      });
    },
    requestHeroSheets: async () => {
      await OBR.broadcast.sendMessage(HERO_REQUEST_CHANNEL, { v: 1 }, { destination: "REMOTE" });
    },
    onHeroSheetRequest: (callback) => OBR.broadcast.onMessage(HERO_REQUEST_CHANNEL, () => callback()),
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
      // A broadcast reaches every client (it can't target one player), so the GM's own GM-only
      // rolls (with the monster's real name) are never sent at all. A player's GM-only roll still
      // has to be broadcast for the GM to see it; other players' copies of the app ignore it.
      if (message.privacy === "gm" && (role = await OBR.player.getRole()) === "GM") return;
      // Well inside the 16 KB broadcast limit (audit 2026-12-11); the receiver keeps no more than this anyway.
      const detail = message.detail.slice(0, 30).map((d) => d.slice(0, 300));
      await OBR.broadcast.sendMessage(ROLL_CHANNEL, { ...message, detail, summary: message.summary.slice(0, 400), label: message.label.slice(0, 200) }, { destination: "REMOTE" });
    },
    onRoll: (callback) =>
      OBR.broadcast.onMessage(ROLL_CHANNEL, (event) => {
        const m = parseRollMessage(event.data);
        if (!m) return;
        // GM-only rolls reach every client (broadcast can't target one player); non-GMs ignore them.
        if (m.privacy === "gm" && role !== "GM") return;
        if (m.privacy === "self") return;
        callback(m);
      }),

    onSceneReady: (callback) => {
      let live = true;
      const send = (ready: boolean) => void (live && callback(ready));
      void OBR.scene.isReady().then(send, () => send(false));
      const off = OBR.scene.onReadyChange(send);
      return () => {
        live = false;
        off();
      };
    },
    onTokens: (callback) => {
      let off: (() => void) | undefined;
      let live = true;
      const send = (tokens: TokenInfo[]) => void (live && callback(tokens));
      const listen = (ready: boolean) => {
        off?.();
        off = undefined;
        // Cleaned up before scene.isReady resolved: don't start a listener nobody would remove.
        if (!live) return;
        if (!ready) return send([]);
        void OBR.scene.items.getItems(isToken).then((items) => send(items.map(tokenOf)), () => send([]));
        off = OBR.scene.items.onChange((items) => send(items.filter(isToken).map(tokenOf)));
      };
      void OBR.scene.isReady().then(listen, () => listen(false));
      const offReady = OBR.scene.onReadyChange(listen);
      return () => {
        live = false;
        off?.();
        off = undefined;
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
      let live = true;
      const send = (ids: string[]) => void (live && callback(ids));
      void OBR.player.getSelection().then((ids) => send(ids ?? []), () => send([]));
      const off = OBR.player.onChange((p) => send(p.selection ?? []));
      return () => {
        live = false;
        off();
      };
    },
    focusToken: (id) =>
      withScene(undefined, async () => {
        const found = await OBR.scene.items.getItems([id]);
        if (!found.length) return;
        await OBR.player.select([id], true);
        // Centre on it at about the current zoom, not filling the screen (platform/viewportMath.ts).
        const [bounds, scale, width, height] = await Promise.all([OBR.scene.items.getItemBounds([id]), OBR.viewport.getScale(), OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
        await OBR.viewport.animateTo(viewToFind(bounds, scale, width, height));
      }),

    setTokenOverlays: (overlays) => syncTokenOverlays(overlays).catch(() => undefined),
    publishReveals: async (board) => {
      await OBR.room.setMetadata({ [REVEALS_KEY]: board ?? undefined });
    },
    onReveals: (callback) => {
      let live = true;
      const read = (m: Record<string, unknown>) => void (live && callback(parseRevealBoard(m[REVEALS_KEY])));
      void OBR.room.getMetadata().then(read, () => void (live && callback(null)));
      const off = OBR.room.onMetadataChange(read);
      return () => {
        live = false;
        off();
      };
    },
    publishHero: async (summary) => {
      await OBR.player.setMetadata({ [HERO_KEY]: summary ?? undefined });
    },
    onParty: (callback) => {
      let others: Player[] = [];
      let self: PartyMember | null = null;
      let live = true;
      const emit = () => void (live && callback([...(self ? [self] : []), ...others.map((p) => member(p, false))]));
      const selfFrom = async () => {
        const [name, metadata, r] = await Promise.all([OBR.player.getName(), OBR.player.getMetadata(), OBR.player.getRole()]);
        self = { playerId: OBR.player.id, playerName: name, role: r, self: true, hero: parseHeroSummary(metadata[HERO_KEY]) };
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
        live = false;
        offParty();
        offSelf();
      };
    },
  };
}

export const isInOwlbear = (): boolean => OBR.isAvailable;
