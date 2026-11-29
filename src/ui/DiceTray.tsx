// Rolling in a 3D dice tray extension (Dice+) when it's in the room, with a switch to turn it off.
import { useEffect, useState } from "react";
import { rollWithThrownDice } from "../app/physicalDice";
import type { Rng } from "../rules/dice";
import { cryptoRng } from "../platform/random";
import type { RollMessage } from "../platform/types";
import { usePlatform } from "./PlatformContext";

const KEY = "nimble-bear:3d-dice";
const load = (key: string, fallback: boolean): boolean => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "on";
  } catch {
    return fallback;
  }
};
const save = (key: string, v: boolean) => {
  try {
    localStorage.setItem(key, v ? "on" : "off");
  } catch {
    /* per-device convenience */
  }
};

export interface DiceTrayChoice {
  /** The tray's name if it's in the room, else null. */
  name: string | null;
  on: boolean;
  setOn: (on: boolean) => void;
  /** Works out a roll, with thrown dice when the tray is on, else the app's random numbers. */
  roll: <T>(fn: (rng: Rng) => T, privacy: RollMessage["privacy"]) => Promise<T>;
}

export function useDiceTray(): DiceTrayChoice {
  const { platform } = usePlatform();
  const tray = platform.diceTray;
  const [available, setAvailable] = useState(false);
  const [on, setOnState] = useState(() => load(KEY, true));

  useEffect(() => {
    let live = true;
    void tray?.available().then((ok) => live && setAvailable(ok), () => undefined);
    return () => {
      live = false;
    };
  }, [tray]);

  const setOn = (v: boolean) => {
    setOnState(v);
    save(KEY, v);
  };

  const roll = async <T,>(fn: (rng: Rng) => T, privacy: RollMessage["privacy"]): Promise<T> => {
    if (!tray || !available || !on) return fn(cryptoRng);
    try {
      const r = await rollWithThrownDice(fn, (groups) => tray.throwDice(groups, privacy), cryptoRng, 8);
      if (r.error) void platform.notify(`${tray.name}: ${r.error}. The dice already thrown were kept; the rest were rolled in Nimble Bear.`, "WARNING");
      return r.result;
    } catch (e) {
      void platform.notify(`${tray.name}: ${e instanceof Error ? e.message : String(e)}. Rolled in Nimble Bear instead.`, "WARNING");
      return fn(cryptoRng);
    }
  };

  return { name: tray && available ? tray.name : null, on, setOn, roll };
}

/** The switch shown in roll dialogs, only when a tray is in the room. */
export function DiceTraySwitch({ tray }: { tray: DiceTrayChoice }) {
  if (!tray.name) return null;
  return (
    <label className="option compact" title={`Throw the dice in ${tray.name}`}>
      <input type="checkbox" checked={tray.on} onChange={(e) => tray.setOn(e.target.checked)} />
      <span>3D dice</span>
    </label>
  );
}
