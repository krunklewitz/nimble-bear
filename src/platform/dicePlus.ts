// Throws dice in the Dice+ extension's 3D tray. Channels and message shapes from the Dice+ guide,
// "Extension Integration" (https://dice-plus.missinglinkdev.com/learn-more#extension-integration,
// read 2026-11-28): ready check on dice-plus/isReady, requests on dice-plus/roll-request, results
// on {source}/roll-result and errors on {source}/roll-error. Dice+ results come from its physics
// simulation ("Nothing is steered towards a number"); we only read the dice values back and apply
// Nimble's rules to them ourselves, so Dice+'s own total is not used.
// The official Owlbear "Dice" extension has no way for other extensions to roll (checked its
// source 2026-11-28), so Dice+ is the only tray supported.
import OBR from "@owlbear-rodeo/sdk";
import type { DiceThrowGroup, DiceTray, RollMessage } from "./types";

const SOURCE = "com.krunklewitz.nimble-bear-lab";
const READY = "dice-plus/isReady";
const REQUEST = "dice-plus/roll-request";
const RESULT = `${SOURCE}/roll-result`;
const ERROR = `${SOURCE}/roll-error`;
/** Dice can take a while to settle; after this we give up and roll in the app. */
const RESULT_TIMEOUT_MS = 30_000;

type RollTarget = "everyone" | "self" | "dm" | "gm_only";

interface ResultDie {
  value: number;
  label?: string;
}
interface ResultGroup {
  diceType: string;
  dice: ResultDie[];
  isNegative?: boolean;
  isCondensed?: boolean;
}
interface ResultMessage {
  rollId: string;
  result?: { groups?: ResultGroup[] };
}
interface ErrorMessage {
  rollId: string;
  error: string;
  warning?: true;
}

const isObj = (d: unknown): d is Record<string, unknown> => typeof d === "object" && d !== null;

/** "Show to" in our dialogs → Dice+ roll target. GM-only from the GM is just the GM. */
function targetFor(privacy: RollMessage["privacy"], role: "GM" | "PLAYER"): RollTarget {
  if (privacy === "public") return "everyone";
  if (privacy === "self") return "self";
  return role === "GM" ? "self" : "dm";
}

/** Dice+ notation for the groups: "3d6+1d8", with a label if given ("3d6 #Vex: Dagger"). */
export function notationFor(groups: DiceThrowGroup[], label?: string): string {
  const dice = groups.map((g) => `${g.count}d${g.sides}`).join("+");
  // A Dice+ label ends at + - * / , ( ) and can't hold another # (Dice+ guide, "Roll
  // Descriptions/Labels", read 2026-12-02), so those become spaces.
  const name = (label ?? "").replace(/[+\-*/,()#]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return name ? `${dice} #${name}` : dice;
}

/** Reads each group's die values from a Dice+ result, checking they match what was asked for. */
export function valuesFrom(groups: DiceThrowGroup[], result: ResultGroup[]): number[][] {
  const kept = result.filter((g) => !g.isNegative);
  if (kept.length !== groups.length) throw new Error(`Dice+ returned ${kept.length} dice groups, expected ${groups.length}`);
  return groups.map((g, i) => {
    const r = kept[i];
    if (!r || r.isCondensed || r.diceType.toLowerCase() !== `d${g.sides}` || r.dice.length !== g.count) throw new Error(`Dice+ returned different dice than asked for (${notationFor(groups)})`);
    return r.dice.map((d) => {
      if (!Number.isInteger(d.value) || d.value < 1 || d.value > g.sides) throw new Error(`Dice+ returned ${d.value} on a d${g.sides}`);
      return d.value;
    });
  });
}

export function createDicePlusTray(): DiceTray {
  let checked: { at: number; ok: boolean } | null = null;

  const ping = () =>
    new Promise<boolean>((resolve) => {
      const requestId = crypto.randomUUID();
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        unsubscribe();
        resolve(ok);
      };
      const unsubscribe = OBR.broadcast.onMessage(READY, (event) => {
        const d = event.data;
        if (isObj(d) && d["ready"] === true && d["requestId"] === requestId) finish(true);
      });
      void OBR.broadcast.sendMessage(READY, { requestId, timestamp: Date.now() }, { destination: "ALL" }).catch(() => finish(false));
      // Dice+ can be slow to answer while it loads new dice (a changed dice bag).
      setTimeout(() => finish(false), 2500);
    });
  let seen = false;

  return {
    name: "Dice+",
    available: async () => {
      // Remember a yes for half a minute. A no is only remembered (for a minute) in a room where
      // Dice+ never answered: once it has, every roll asks again, so a Dice+ that was busy for a
      // moment (players changing their dice, v0.8.6) doesn't switch the 3D dice off for a while.
      const keep = checked?.ok ? 30_000 : seen ? 0 : 60_000;
      if (checked && Date.now() - checked.at < keep) return checked.ok;
      const ok = await ping();
      checked = { at: Date.now(), ok };
      if (ok) seen = true;
      return ok;
    },
    throwDice: async (groups, privacy, label) => {
      const rollId = `nimble-bear-${crypto.randomUUID()}`;
      const [playerName, role] = await Promise.all([OBR.player.getName(), OBR.player.getRole()]);
      return new Promise<number[][]>((resolve, reject) => {
        let done = false;
        const stop = () => {
          done = true;
          offResult();
          offError();
          clearTimeout(timer);
        };
        const offResult = OBR.broadcast.onMessage(RESULT, (event) => {
          const d = event.data as ResultMessage;
          if (done || !isObj(d) || d.rollId !== rollId) return;
          stop();
          try {
            resolve(valuesFrom(groups, d.result?.groups ?? []));
          } catch (e) {
            reject(e instanceof Error ? e : new Error(String(e)));
          }
        });
        const offError = OBR.broadcast.onMessage(ERROR, (event) => {
          const d = event.data as ErrorMessage;
          if (done || !isObj(d) || d.rollId !== rollId || d.warning) return;
          stop();
          reject(new Error(`Dice+: ${d.error}`));
        });
        const timer = setTimeout(() => {
          if (done) return;
          stop();
          checked = null;
          reject(new Error("Dice+ didn't answer"));
        }, RESULT_TIMEOUT_MS);
        void OBR.broadcast
          .sendMessage(
            REQUEST,
            { rollId, playerId: OBR.player.id, playerName, rollTarget: targetFor(privacy, role), diceNotation: notationFor(groups, label), showResults: true, timestamp: Date.now(), source: SOURCE },
            { destination: "ALL" },
          )
          .catch((e: unknown) => {
            if (done) return;
            stop();
            reject(e instanceof Error ? e : new Error(String(e)));
          });
      });
    },
  };
}
