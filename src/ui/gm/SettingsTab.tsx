import { useState } from "react";
import { MONSTER_DICE_KEY, useDiceTray } from "../DiceTray";
import { monsterPrivacy, setMonsterPrivacy, type Privacy } from "../prefs";
import { SchemePicker } from "../SchemePicker";
import { SheetSection } from "../sheet/SheetSection";

/**
 * GM settings, kept on this computer (Lab, user request 2026-12-10): how monster rolls start out, and the colour scheme.
 * Each roll can still be changed with its Show to and Options.
 */
export function SettingsTab() {
  const [privacy, setPrivacy] = useState<Privacy>(monsterPrivacy);
  const tray = useDiceTray(MONSTER_DICE_KEY, false);
  return (
    <div className="tab-body settings-tab">
      <SheetSection id="settings-monster-rolls" title="Monster rolls">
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
        <label className="option compact">
          <input type="checkbox" checked={tray.on} onChange={(e) => tray.setOn(e.target.checked)} />
          <span>3D dice (Dice+){tray.name ? "" : ": used when a 3D dice extension is in the room"}</span>
        </label>
      </SheetSection>
      <SheetSection id="settings-look" title="Look">
        <SchemePicker />
        <p className="small">Players can pick their own on their sheet's Hero tab.</p>
      </SheetSection>
    </div>
  );
}
