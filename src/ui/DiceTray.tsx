// Rolling in a 3D dice tray extension (Dice+) when it's in the room, with a switch to turn it off.
import { useEffect, useState } from "react";
import { rollWithThrownDice } from "../app/physicalDice";
import type { Rng } from "../rules/dice";
import { cryptoRng } from "../platform/random";
import type { RollMessage } from "../platform/types";
import { usePlatform } from "./PlatformContext";

const KEY = "nimble-bear-lab:3d-dice";
/** Monster rolls have their own switch, off unless turned on (Lab, user request 2026-12-10). */
export const MONSTER_DICE_KEY = "nimble-bear-lab:3d-dice-monsters";
/** The tray answered at least once since the app opened. */
let trayAnswered = false;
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
  roll: <T>(fn: (rng: Rng) => T, privacy: RollMessage["privacy"], label?: string) => Promise<T>;
}

/**
 * `key`/`fallback`: which saved switch to use and its default (3D dice on for heroes, off for monsters). `remember`:
 * whether flipping the switch saves it (monster roll dialogs don't: their default is set in Settings).
 */
export function useDiceTray(key = KEY, fallback = true, remember = true): DiceTrayChoice {
  const { platform } = usePlatform();
  const tray = platform.diceTray;
  const [available, setAvailable] = useState(false);
  const [on, setOnState] = useState(() => load(key, fallback));

  useEffect(() => {
    let live = true;
    void tray?.available().then(
      (ok) => {
        if (ok) trayAnswered = true;
        if (live) setAvailable(ok);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [tray]);

  const setOn = (v: boolean) => {
    setOnState(v);
    if (remember) save(key, v);
  };

  const roll = async <T,>(fn: (rng: Rng) => T, privacy: RollMessage["privacy"], label?: string): Promise<T> => {
    // In a room where the tray never answered, don't make every roll wait for it.
    if (!tray || !on || (!available && !trayAnswered)) return fn(cryptoRng);
    // Ask again at every roll: the answer from when the dialog opened may be stale, and a silent
    // fall-back to the app's own dice is what hid players' rolls from the GM (v0.8.6).
    const ok = await tray.available().catch(() => false);
    setAvailable(ok);
    if (ok) trayAnswered = true;
    if (!ok) {
      void platform.notify(`${tray.name} didn't answer, so this roll was made in Nimble Bear (no 3D dice).`, "WARNING");
      return fn(cryptoRng);
    }
    try {
      const r = await rollWithThrownDice(fn, (groups) => tray.throwDice(groups, privacy, label), cryptoRng, 8);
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
