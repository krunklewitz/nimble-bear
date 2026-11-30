// Heroes the GM can look at (app/heroCopies.ts): copies players send, kept on this device, plus
// heroes in this computer's own character list. Listens whenever this is the GM's copy of the app
// (or a normal browser tab), so heroes arrive even while the GM tools are closed.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { HeroCopies, knownHeroes, readHeroPayload, type KnownHero } from "../app/heroCopies";
import { useLibrary } from "./LibraryContext";
import { usePlatform } from "./PlatformContext";

interface State {
  copies: HeroCopies | null;
  /** Asks players' Nimble Bear to send their open heroes (at most every 15 seconds). */
  request: () => void;
}

const Ctx = createContext<State>({ copies: null, request: () => undefined });
const REQUEST_EVERY_MS = 15_000;

export function HeroCopiesProvider({ children }: { children: ReactNode }) {
  const { library } = useLibrary();
  const { platform, ready, role } = usePlatform();
  const [copies, setCopies] = useState<HeroCopies | null>(null);
  const listening = ready && (role === "GM" || platform.host === "standalone");

  useEffect(() => {
    if (!listening) return;
    let cancelled = false;
    void HeroCopies.open(library.store).then((c) => !cancelled && setCopies(c));
    return () => {
      cancelled = true;
    };
  }, [listening, library]);

  useEffect(() => {
    if (!copies) return;
    return platform.onHeroSheet((payload) => {
      const r = readHeroPayload(payload, new Date().toISOString());
      if (r.ok) void copies.save([r.copy]);
    });
  }, [copies, platform]);

  const last = useRef(0);
  const request = useCallback(() => {
    if (!listening || Date.now() - last.current < REQUEST_EVERY_MS) return;
    last.current = Date.now();
    void platform.requestHeroSheets().catch(() => (last.current = 0));
  }, [listening, platform]);

  const value = useMemo(() => ({ copies, request }), [copies, request]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const noop = () => () => undefined;
const zero = () => 0;

/** Every hero the GM can look at, kept up to date. */
export function useKnownHeroes(): { heroes: KnownHero[]; copies: HeroCopies | null; request: () => void } {
  const { copies, request } = useContext(Ctx);
  const { library } = useLibrary();
  useSyncExternalStore(copies?.subscribe ?? noop, copies?.getVersion ?? zero);
  const local = library.list().flatMap((e) => (e.status === "ok" ? [e.character] : []));
  return { heroes: knownHeroes(copies?.list() ?? [], local), copies, request };
}
