import { useState } from "react";
import { MONSTER_DICE_KEY, useDiceTray } from "../DiceTray";
import { monsterPrivacy, setMonsterPrivacy, type Privacy } from "../prefs";
import { PlayGroup } from "../sheet/parts";

/**
 * GM settings, kept on this computer (Lab, user request 2026-12-10): how monster rolls start out.
 * (The colour scheme is on the main menu.)
 * Each roll can still be changed with its Show to and Options.
 */
export function SettingsTab() {
  const [privacy, setPrivacy] = useState<Privacy>(monsterPrivacy);
  const tray = useDiceTray(MONSTER_DICE_KEY, false);
  return (
    <div className="tab-body settings-tab">
      <PlayGroup title="Monster rolls" note="kept on this computer">
        <p className="small">How a monster's roll starts out. You can still change it on each roll (Show to, Options).</p>
        <label className="field">
          Show to
          <select
            value={privacy}
            onChange={(e) => {
              const p = e.target.value as Privacy;
              setPrivacy(p);
              setMonsterPrivacy(p);
            }}
          >
            <option value="gm">GM only</option>
            <option value="public">Everyone</option>
            <option value="self">Only me</option>
          </select>
        </label>
        {tray.name && (
          <label className="option compact">
            <input type="checkbox" checked={tray.on} onChange={(e) => tray.setOn(e.target.checked)} />
            <span>3D dice ({tray.name})</span>
          </label>
        )}
      </PlayGroup>
      <p className="small">The colour scheme is on the main menu.</p>
    </div>
  );
}
