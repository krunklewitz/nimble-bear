// "Are you sure?" questions drawn inside the app. The browser's window.confirm can be blocked in
// an extension iframe (and is dismissed in some embedded browsers), which made buttons silently
// do nothing, so every question goes through here.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export interface ConfirmOptions {
  /** Text on the yes button (default "Yes"). */
  yes?: string;
  /** Text on the no button (default "Cancel"). */
  no?: string;
}

type Ask = (message: string, options?: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask | null>(null);

interface Pending {
  message: string;
  options: ConfirmOptions;
  resolve: (ok: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const yesRef = useRef<HTMLButtonElement>(null);

  const ask = useCallback<Ask>(
    (message, options = {}) =>
      new Promise<boolean>((resolve) => {
        setPending((old) => {
          old?.resolve(false);
          return { message, options, resolve };
        });
      }),
    [],
  );

  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  useEffect(() => {
    if (pending) yesRef.current?.focus();
  }, [pending]);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {pending && (
        <div className="dialog-backdrop" role="presentation" onClick={() => answer(false)}>
          <div
            className="dialog"
            role="alertdialog"
            aria-modal="true"
            aria-label="Please confirm"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") answer(false);
            }}
          >
            <p>{pending.message}</p>
            <div className="row">
              <button type="button" className="primary" ref={yesRef} onClick={() => answer(true)}>
                {pending.options.yes ?? "Yes"}
              </button>
              <button type="button" onClick={() => answer(false)}>
                {pending.options.no ?? "Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

/** Returns ask(message) → Promise<boolean>. Outside a provider (tests), falls back to yes. */
export function useConfirm(): Ask {
  return useContext(ConfirmContext) ?? (async () => true);
}
