// The extension's background script (manifest background_url): runs for as long as the room is open, with or
// without the Nimble Bear window, and shows other players' rolls as a roll card over the map.
import OBR from "@owlbear-rodeo/sdk";
import { ROLL_CHANNEL } from "./owlbear";
import { ROLL_CARD_MS, ROLL_CARD_POPOVER, ROLL_CARD_SIZE, startRollNotices } from "./rollNotices";

let closeTimer: ReturnType<typeof setTimeout> | undefined;

async function showCard(m: unknown): Promise<void> {
  const [w, h] = await Promise.all([OBR.viewport.getWidth(), OBR.viewport.getHeight()]);
  // The roll goes in the #fragment, which isn't sent to the web server.
  const url = new URL(`rollcard.html#${encodeURIComponent(JSON.stringify(m))}`, location.href).toString();
  if (closeTimer) clearTimeout(closeTimer);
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
  closeTimer = setTimeout(() => void OBR.popover.close(ROLL_CARD_POPOVER).catch(() => undefined), ROLL_CARD_MS);
}

OBR.onReady(() => {
  startRollNotices({
    getRole: () => OBR.player.getRole(),
    onRoleChange: (callback) => OBR.player.onChange((p) => callback(p.role)),
    onRollMessage: (callback) => OBR.broadcast.onMessage(ROLL_CHANNEL, (event) => callback(event.data)),
    show: (message, variant) => OBR.notification.show(message, variant),
    showCard,
  });
});
