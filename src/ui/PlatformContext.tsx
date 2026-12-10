import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { AppTheme, Platform, Role } from "../platform";
import { colorScheme, SCHEMES, setColorScheme, type Scheme } from "./prefs";

interface PlatformState {
  platform: Platform;
  ready: boolean;
  role: Role;
  theme: AppTheme | null;
  /** The colour scheme picked on this device (Lab Settings): Owlbear's own colours, Frost or Parchment. */
  scheme: Scheme;
  setScheme: (s: Scheme) => void;
}

const Ctx = createContext<PlatformState | null>(null);

/** Owlbear's colours, or the picked scheme's in their place. */
function applyTheme(owlbear: AppTheme, scheme: Scheme) {
  const theme = SCHEMES.find((x) => x.id === scheme)?.theme ?? owlbear;
  document.documentElement.dataset["scheme"] = scheme;
  const s = document.documentElement.style;
  s.setProperty("--bg", theme.background);
  s.setProperty("--paper", theme.paper);
  s.setProperty("--text", theme.text);
  s.setProperty("--text-2", theme.textSecondary);
  s.setProperty("--primary", theme.primary);
  s.setProperty("--primary-contrast", theme.primaryContrast);
  document.documentElement.dataset["mode"] = theme.mode.toLowerCase();
}

export function PlatformProvider({ platform, children }: { platform: Platform; children: ReactNode }) {
  const [state, setState] = useState<Omit<PlatformState, "scheme" | "setScheme">>({ platform, ready: false, role: "PLAYER", theme: null });
  const [scheme, setSchemeState] = useState<Scheme>(colorScheme);
  const setScheme = (s: Scheme) => {
    setColorScheme(s);
    setSchemeState(s);
  };
  // A new pick (or Owlbear's theme changing) recolours the app at once.
  useEffect(() => {
    if (state.theme) applyTheme(state.theme, scheme);
  }, [state.theme, scheme]);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void (async () => {
      document.documentElement.dataset["host"] = platform.host;
      await platform.ready();
      const [role, theme] = await Promise.all([platform.getRole(), platform.getTheme()]);
      if (cancelled) return;
      setState({ platform, ready: true, role, theme });
      unsubscribe = platform.onThemeChange((t) => setState((prev) => ({ ...prev, theme: t })));
    })();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [platform]);

  return <Ctx.Provider value={{ ...state, scheme, setScheme }}>{children}</Ctx.Provider>;
}

export function usePlatform(): PlatformState {
  const value = useContext(Ctx);
  if (!value) throw new Error("usePlatform must be used inside PlatformProvider");
  return value;
}
