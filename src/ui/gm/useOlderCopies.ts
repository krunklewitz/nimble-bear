// After a monster file is loaded, on the Monsters or the Campaign tab (v0.8.13): a new file for a
// book can leave monsters out (the GMG file skips the ones Monsters & More also prints), so offer
// to remove the old copies still in the campaign.
import type { Monster } from "../../rules/persistence/campaign";
import { bookOf, olderCopies, removeMonsters } from "../../rules/monsters";
import { useConfirm } from "../Confirm";
import { useCampaign } from "./CampaignContext";

/** Returns offer(fileMonsters) → a sentence for the load message ("" when nothing was removed). */
export function useOlderCopies(): (file: Monster[]) => Promise<string> {
  const book = useCampaign();
  const ask = useConfirm();
  return async (file) => {
    const old = olderCopies(book.get().monsters, file);
    const from = file[0] ? bookOf(file[0]) : "";
    if (!old.length) return "";
    const names = `${old.slice(0, 4).map((m) => m.name).join(", ")}${old.length > 4 ? "…" : ""}`;
    const ok = await ask(`Your campaign still has ${old.length} ${from} monster${old.length === 1 ? "" : "s"} this file leaves out (${names}). Remove them? Encounters using one switch to the monster of the same name from another book.`, {
      yes: "Remove them",
      no: "Keep them",
    });
    if (!ok) return "";
    let result = { switched: 0, dropped: 0 };
    await book.update(`Remove ${old.length} old ${from} monsters`, (c) => {
      result = removeMonsters(
        c,
        old.map((m) => m.id),
      );
    });
    const dropped = result.dropped ? ` ${result.dropped} encounter entr${result.dropped === 1 ? "y" : "ies"} had no other copy and ${result.dropped === 1 ? "was" : "were"} removed.` : "";
    return ` Removed ${old.length} old ${from} monsters.${dropped}`;
  };
}
