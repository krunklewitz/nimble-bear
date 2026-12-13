// Dice shown tumbling in the roll window for a moment, then landing on the numbers the app rolled (Lab, user request
// 2026-12-11: rolls stay in the extension window, quicker than a 3D tray, with the total shown). Only for show: the
// numbers come from the app's dice (Web Crypto) before anything moves.
import { useEffect, useRef, useState } from "react";
import type { RolledDie } from "../rules/dice";
import { DICE_ROLLER } from "../platform/variant";
import { usePlatform } from "./PlatformContext";

export interface ShownDie {
  sides: number;
  value: number;
  /** Dropped by advantage or disadvantage: drawn faded. */
  dropped?: boolean;
}

/** The dice of a roll result, as drawn. */
export const shownDice = (dice: readonly RolledDie[]): ShownDie[] => dice.map((d) => ({ sides: d.sides, value: d.value, ...(d.kept ? {} : { dropped: true }) }));

/** How long the dice tumble before they land (ms); the total appears as they land. */
export const TUMBLE_MS = 450;
const MAX_SHOWN = 12;

const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

let webgl: boolean | undefined;
/** Whether this browser can draw the 3D dice (not in tests, where there is no WebGL). */
function canDraw3d(): boolean {
  if (webgl !== undefined) return webgl;
  try {
    const gl = typeof navigator !== "undefined" && !/jsdom/i.test(navigator.userAgent) ? document.createElement("canvas").getContext("webgl2") : null;
    webgl = !!gl;
    // Give the test context back straight away (audit 2026-12-11): browsers allow only a few at a time.
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}
const load3d = () => import("./dice3d");
// Fetch the 3D dice a moment after the app opens, so the first roll doesn't wait for them.
if (DICE_ROLLER === "built-in" && canDraw3d()) setTimeout(() => void load3d().catch(() => undefined), 1500);

/**
 * The roll's dice: 3D where the browser can draw them, else flat ones. Mount a new one for each roll. Nothing in a
 * build that throws its dice in a tray on the map (Dice+): there the window shows the total only, as before.
 */
export function DiceRoll({ dice }: { dice: ShownDie[] }) {
  const { platform } = usePlatform();
  return platform.diceTray ? null : <WindowDice dice={dice} />;
}

function WindowDice({ dice }: { dice: ShownDie[] }) {
  const [flat, setFlat] = useState(() => !canDraw3d());
  if (dice.length === 0) return null;
  if (flat) return <FlatDice dice={dice} />;
  // At most MAX_SHOWN in 3D too (audit 2026-12-11): a 10× attack with crits could otherwise draw 40 tiny dice.
  return (
    <>
      <Dice3d dice={dice.slice(0, MAX_SHOWN)} onFail={() => setFlat(true)} />
      {dice.length > MAX_SHOWN && <span className="small dice-more">+{dice.length - MAX_SHOWN} more</span>}
    </>
  );
}

function Dice3d({ dice, onFail }: { dice: ShownDie[]; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let scene: { dispose: () => void } | null = null;
    let live = true;
    const css = getComputedStyle(document.documentElement);
    load3d()
      .then((m) => {
        if (!live || !host.current) return;
        // The total pops in as the last die lands (audit 2026-12-11: a fixed delay ran ahead of 3 or more dice).
        host.current.closest<HTMLElement>(".roll-result")?.style.setProperty("--dice-land", `${m.landingMs(dice.length)}ms`);
        scene = m.createDiceScene(host.current, dice, { body: css.getPropertyValue("--primary").trim() || "#bb99ff", ink: css.getPropertyValue("--primary-contrast").trim() || "#1e2231", still: reducedMotion() });
      })
      .catch(() => live && onFail());
    return () => {
      live = false;
      scene?.dispose();
    };
    // Each roll mounts a new DiceRoll, so this runs once per roll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div className="dice-3d" ref={host} aria-hidden="true" />;
}

function FlatDice({ dice }: { dice: ShownDie[] }) {
  const [tumbling, setTumbling] = useState(() => dice.length > 0 && !reducedMotion());
  const [faces, setFaces] = useState<number[]>(() => dice.map((d) => d.value));

  useEffect(() => {
    if (!tumbling) return;
    const spin = setInterval(() => setFaces(dice.map((d) => 1 + Math.floor(Math.random() * d.sides))), 60);
    const land = setTimeout(() => {
      clearInterval(spin);
      setFaces(dice.map((d) => d.value));
      setTumbling(false);
    }, TUMBLE_MS);
    return () => {
      clearInterval(spin);
      clearTimeout(land);
    };
    // Each roll mounts a new DiceRoll (keyed by the caller), so this runs once per roll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = dice.slice(0, MAX_SHOWN);
  return (
    <div className={`dice-roll ${tumbling ? "tumbling" : "landed"}`} aria-hidden="true">
      {shown.map((d, i) => {
        const value = faces[i] ?? d.value;
        const max = !tumbling && !d.dropped && d.sides > 1 && d.value === d.sides;
        const one = !tumbling && !d.dropped && d.sides > 1 && d.value === 1;
        return (
          <span key={i} className={`die d${shapeOf(d.sides)} ${max ? "max" : ""} ${one ? "one" : ""} ${!tumbling && d.dropped ? "dropped" : ""}`} style={{ animationDelay: `${i * 30}ms` }} title={`d${d.sides}${d.dropped ? " (dropped)" : ""}`}>
            <span className="face">{value}</span>
          </span>
        );
      })}
      {dice.length > MAX_SHOWN && <span className="small">+{dice.length - MAX_SHOWN} more</span>}
    </div>
  );
}

/** The shape drawn for a die size (sizes without their own shape use the nearest). */
function shapeOf(sides: number): number {
  if (sides <= 4) return 4;
  if (sides <= 6) return 6;
  if (sides <= 8) return 8;
  if (sides <= 10) return 10;
  if (sides <= 12) return 12;
  return 20;
}
