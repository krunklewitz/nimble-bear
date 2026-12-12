// The roll card page (rollcard.html), opened by the background script as an Owlbear popover. The roll comes in
// the URL's #fragment, which the browser never sends to the web server. A click closes it.
import OBR from "@owlbear-rodeo/sdk";
import { CARD_CSS, renderRollCard } from "../ui/rollCard";
import { ROLL_CARD_POPOVER } from "./rollNotices";
import { parseRollMessage } from "./validate";

const style = document.createElement("style");
style.textContent = CARD_CSS;
document.head.append(style);
const root = document.getElementById("card") ?? document.body;
const draw = () => {
  try {
    const m = parseRollMessage(JSON.parse(decodeURIComponent(location.hash.slice(1))));
    if (m) renderRollCard(root, m);
  } catch {
    /* not a roll */
  }
};
draw();
window.addEventListener("hashchange", draw);
OBR.onReady(() => root.addEventListener("click", () => void OBR.popover.close(ROLL_CARD_POPOVER)));
