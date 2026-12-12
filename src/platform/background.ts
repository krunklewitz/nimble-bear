// The extension's background script (manifest background_url): runs for as long as the room is open, with or
// without the Nimble Bear window, and shows other players' rolls as a roll card over the map.
import OBR from "@owlbear-rodeo/sdk";
import { ROLL_CHANNEL } from "./owlbear";
import { cardFields, ROLL_CARD_POPOVER, ROLL_CARD_SIZE, startRollNotices } from "./rollNotices";
import type { RollMessage } from "./types";

async function openCard(m: RollMessage): Promise<void> {
  const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
  // ?v= so a cached card page never names scripts an update removed; the roll goes in the #fragment, which isn't
  // sent to the web server (audit 2026-12-11).
  const url = new URL(`rollcard.html?v=${encodeURIComponent(__APP_VERSION__)}#${encodeURIComponent(JSON.stringify(cardFields(m)))}`, location.href).toString();
  await OBR.popover.close(ROLL_CARD_POPOVER).catch(() => undefined);
  await OBR.popover.open({
    id: ROLL_CARD_POPOVER,
    url,
    ...ROLL_CARD_SIZE,
    anchorReference: "POSITION",
    // Bottom middle of the screen, clear of Owlbear's own toolbars.
    anchorPosition: { left: Math.round(w / 2), top: Math.round(h - 90) },
    anchorOrigin: { horizontal: "CENTER", vertical: "BOTTOM" },
    transformOrigin: { horizontal: "CENTER", vertical: "BOTTOM" },
    hidePaper: true,
    disableClickAway: true,
  });
}

OBR.onReady(() => {
  startRollNotices({
    getRole: () => OBR.player.getRole(),
    onRoleChange: (callback) => OBR.player.onChange((p) => callback(p.role)),
    onRollMessage: (callback) => OBR.broadcast.onMessage(ROLL_CHANNEL, (event) => callback(event.data)),
    show: (message, variant) => OBR.notification.show(message, variant),
    openCard,
    closeCard: () => OBR.popover.close(ROLL_CARD_POPOVER),
  });
});
