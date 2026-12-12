// The roll card page (rollcard.html), opened by the background script as an Owlbear popover. The roll comes in
// the URL's #fragment, which the browser never sends to the web server. It uses the extension's font (and the
// colour scheme's, read from this device's settings), shrinks the popover to fit, and closes on a click.
import OBR from "@owlbear-rodeo/sdk";
import { colorScheme } from "../ui/prefs";
import { CARD_CSS, cardSize, renderRollCard } from "../ui/rollCard";
import { ROLL_CARD_POPOVER } from "./rollNotices";
import { parseRollMessage } from "./validate";

document.documentElement.dataset["scheme"] = colorScheme();
const style = document.createElement("style");
style.textContent = CARD_CSS;
document.head.append(style);
const root = document.getElementById("card") ?? document.body;

let ready = false;
let shown = false;
const fit = () => {
  if (!ready) return;
  const { width, height } = cardSize(root);
  if (width && height) void Promise.all([OBR.popover.setWidth(ROLL_CARD_POPOVER, width), OBR.popover.setHeight(ROLL_CARD_POPOVER, height)]).catch(() => undefined);
};
const draw = () => {
  try {
    const m = parseRollMessage(JSON.parse(decodeURIComponent(location.hash.slice(1))));
    if (m) {
      renderRollCard(root, m);
      shown = true;
    }
  } catch {
    /* not a roll */
  }
  // After the fonts load, so the size is measured in the real font.
  void document.fonts.ready.then(fit);
};
draw();
window.addEventListener("hashchange", draw);
OBR.onReady(() => {
  ready = true;
  // No roll to show: close rather than leave an empty box over the map (audit 2026-12-11).
  if (!shown) return void OBR.popover.close(ROLL_CARD_POPOVER);
  fit();
  root.addEventListener("click", () => void OBR.popover.close(ROLL_CARD_POPOVER));
});
