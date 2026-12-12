import { useEffect, useRef, useState } from "react";
import type { CampaignImport, UnreadableCopy } from "../../app/campaign";
import { downloadTextFile, readFileText } from "../../platform/files";
import { readStoredCopies, storedForm } from "../../app/heroCopies";
import { useConfirm } from "../Confirm";
import { useKnownHeroes } from "../HeroCopiesContext";
import { useCampaign } from "./CampaignContext";
import { useOlderCopies } from "./useOlderCopies";
import { PlayGroup } from "../sheet/parts";

export function CampaignTab() {
  const book = useCampaign();
  const ask = useConfirm();
  const offerOlderCopies = useOlderCopies();
  const { copies } = useKnownHeroes();
  const campaign = book.get();
  const fileInput = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<CampaignImport | null>(null);
  const [message, setMessage] = useState("");
  const [nameNote, setNameNote] = useState("");
  const [hasPrevious, setHasPrevious] = useState(false);
  const [unreadable, setUnreadable] = useState<UnreadableCopy[]>([]);

  useEffect(() => {
    void book.hasPrevious().then(setHasPrevious);
    void book.unreadableCopies().then(setUnreadable);
  }, [book, campaign.revision]);

  const save = async () => {
    // The copies of players' heroes go in the file too, so another computer gets them.
    const file = await book.buildFile(storedForm(copies?.list() ?? []));
    downloadTextFile(file.fileName, file.text);
    await book.markSaved(file.checksum);
    setMessage(`Saved ${file.fileName}.`);
  };

  return (
    <div className="tab-body">
      <PlayGroup title="Campaign" note={`${campaign.monsters.length} monsters · ${campaign.encounters.length} encounters`}>
      <label className="field">
        Campaign name
        <input
          value={campaign.name}
          maxLength={80}
          onChange={(e) => {
            const v = e.target.value;
            if (!v.trim()) return setNameNote("A campaign needs a name, so the old one is kept.");
            setNameNote("");
            void book.update("Rename campaign", (d) => void (d.name = v));
          }}
        />
      </label>
      {nameNote && (
        <p className="small" role="status">
          {nameNote}
        </p>
      )}
      </PlayGroup>

      <PlayGroup title="Campaign file" extra={<span className={`badge ${book.isUnsaved() ? "pending" : "pass"}`}>{book.isUnsaved() ? "not saved" : "saved"}</span>}>
      <p className="small">Everything autosaves on this device; the campaign file is your backup and how you move it to another computer.</p>
      <div className="row">
        <button type="button" className="primary" onClick={() => void save()}>
          Save campaign file
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          Load campaign file
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void readFileText(f).then((t) => book.prepareImport(t)).then(setPlan);
          }}
        />
      </div>
      {book.isUnsaved() && <p className="small">There are changes since the campaign file was last saved.</p>}
      {message && <p className="small" role="status">{message}</p>}

      {plan?.kind === "invalid" && <p className="banner error">{plan.error}</p>}
      {plan?.kind === "monsters" && (
        <div className="note">
          <p>
            This is a monster file: {plan.monsters.length} monsters ({plan.added} new, {plan.replaced} replacing ones with the same id).
          </p>
          {plan.skipped.length > 0 && (
            <p className="small">
              ⚠ {plan.skipped.length} couldn't be read and will be left out: {plan.skipped.slice(0, 5).map((x) => x.name).join(", ")}
              {plan.skipped.length > 5 ? "…" : ""}
            </p>
          )}
          <button
            type="button"
            className="primary"
            onClick={() =>
              void book.addMonsters(plan.monsters).then(async () => {
                setPlan(null);
                setMessage(`Loaded ${plan.monsters.length} monsters.`);
                const removed = await offerOlderCopies(plan.monsters);
                if (removed) setMessage(`Loaded ${plan.monsters.length} monsters.${removed}`);
              })
            }
          >
            Add them
          </button>{" "}
          <button type="button" onClick={() => setPlan(null)}>
            Cancel
          </button>
        </div>
      )}
      {plan?.kind === "campaign" && (
        <div className="note">
          <p>
            <strong>{plan.campaign.name}</strong>: {plan.campaign.monsters.length} monsters, {plan.campaign.encounters.length} encounters
            {plan.savedAt ? `, saved ${new Date(plan.savedAt).toLocaleString()}` : ""}.
          </p>
          {!plan.checksumMatches && <p className="small">⚠ The file's fingerprint doesn't match its contents (it was edited or damaged). It is still valid.</p>}
          {plan.olderThanDevice && (
            <p className="banner error">
              ⚠ This file is older than the campaign on this device: the file is change {plan.campaign.revision} ({new Date(plan.campaign.updatedAt).toLocaleString()}), this device has change {plan.device.revision} ({new Date(plan.device.updatedAt).toLocaleString()}). Loading it loses the newer changes unless you bring them back below.
            </p>
          )}
          {!plan.sameCampaign && (
            <p className="small">
              This is a different campaign from the one on this device ({plan.device.name}).
            </p>
          )}
          <p className="small">
            Loading replaces the campaign on this device.{plan.localUnsaved ? " This device has changes that aren't in any saved file." : ""} The current one is kept as a backup you can bring back below.
          </p>
          <button
            type="button"
            className="primary"
            onClick={() =>
              void book.useCampaign(plan.campaign, plan.checksum).then(async () => {
                // Hero copies in the file are kept where they're newer than this device's.
                await copies?.save(readStoredCopies(plan.heroes));
                setPlan(null);
                setMessage(`Loaded ${plan.campaign.name}.`);
              })
            }
          >
            Replace with the file
          </button>{" "}
          <button type="button" onClick={() => setPlan(null)}>
            Keep this device's
          </button>
        </div>
      )}

      </PlayGroup>

      {(hasPrevious || unreadable.length > 0) && (
      <PlayGroup title="Backups on this device">
      {hasPrevious && (
        <p className="backup-line">
          <button
            type="button"
            onClick={() =>
              void ask("Swap the current campaign with the backup kept before the last load?", { yes: "Swap" }).then(
                (yes) => yes && void book.restorePrevious().then((ok) => setMessage(ok ? "Backup restored (the other copy is now the backup)." : "The backup couldn't be read.")),
              )
            }
          >
            Bring back the previous campaign
          </button>{" "}
          <span className="small">The campaign kept before the last load. The two swap places.</span>
        </p>
      )}

      {unreadable.length > 0 && (
        <div className="note small">
          <p>Campaigns this device had saved but couldn't read (kept so nothing is lost). Download one to keep it safe or to report the problem:</p>
          <ul>
            {unreadable.map((u) => (
              <li key={u.keptAt}>
                <button type="button" className="link" onClick={() => downloadTextFile(`unreadable-campaign_${u.keptAt.slice(0, 10)}.json`, u.raw)}>
                  Kept {new Date(u.keptAt).toLocaleString()}
                </button>
                {u.writtenBy ? ` (saved by version ${u.writtenBy})` : ""}
                {u.reason ? `: ${u.reason}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      </PlayGroup>
      )}
    </div>
  );
}
