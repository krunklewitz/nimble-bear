import { createMockDiceTray, createMockPlatform } from "./mock";
import { createOwlbearPlatform, isInOwlbear } from "./owlbear";
import type { Platform } from "./types";

export type { AppTheme, DiceTray, DiceThrowGroup, HeroSummary, Host, NotifyVariant, PartyMember, Platform, RevealBoard, Role, RollMessage, TokenInfo } from "./types";

/**
 * Picks the real Owlbear platform when embedded, otherwise the mock. In a normal browser tab,
 * ?tray=mock adds a pretend 3D dice tray and ?tokens=mock a pretend map (for trying them out).
 */
export function createPlatform(): Platform {
  if (isInOwlbear()) return createOwlbearPlatform();
  const q = new URLSearchParams(location.search);
  return createMockPlatform({
    diceTray: q.get("tray") === "mock" ? createMockDiceTray() : null,
    tokens: q.get("tokens") === "mock" ? [{ id: "t1", name: "Token A" }, { id: "t2", name: "Token B" }, { id: "t3", name: "Token C" }] : [],
  });
}
