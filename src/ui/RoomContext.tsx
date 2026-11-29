// What's going on in the Owlbear room: the map's tokens, this player's selection, and the heroes
// players have shared. Empty in a normal browser tab.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { PartyMember, TokenInfo } from "../platform/types";
import { usePlatform } from "./PlatformContext";

interface Room {
  sceneReady: boolean;
  tokens: TokenInfo[];
  selection: string[];
  party: PartyMember[];
}

const EMPTY: Room = { sceneReady: false, tokens: [], selection: [], party: [] };
const Ctx = createContext<Room>(EMPTY);

export function RoomProvider({ children }: { children: ReactNode }) {
  const { platform, ready } = usePlatform();
  const [room, setRoom] = useState<Room>(EMPTY);
  useEffect(() => {
    if (!ready) return;
    const offs = [
      platform.onSceneReady((sceneReady) => setRoom((r) => ({ ...r, sceneReady }))),
      platform.onTokens((tokens) => setRoom((r) => ({ ...r, tokens }))),
      platform.onSelection((selection) => setRoom((r) => ({ ...r, selection }))),
      platform.onParty((party) => setRoom((r) => ({ ...r, party }))),
    ];
    return () => offs.forEach((off) => off());
  }, [platform, ready]);
  return <Ctx.Provider value={room}>{children}</Ctx.Provider>;
}

export const useRoom = (): Room => useContext(Ctx);
