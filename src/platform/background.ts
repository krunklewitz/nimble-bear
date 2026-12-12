// The extension's background script (manifest background_url): runs for as long as the room is open, with or
// without the Nimble Bear window, and shows other players' rolls as Owlbear notifications.
import OBR from "@owlbear-rodeo/sdk";
import { ROLL_CHANNEL } from "./owlbear";
import { startRollNotices } from "./rollNotices";

OBR.onReady(() => {
  startRollNotices({
    getRole: () => OBR.player.getRole(),
    onRoleChange: (callback) => OBR.player.onChange((p) => callback(p.role)),
    onRollMessage: (callback) => OBR.broadcast.onMessage(ROLL_CHANNEL, (event) => callback(event.data)),
    show: (message, variant) => OBR.notification.show(message, variant),
  });
});
