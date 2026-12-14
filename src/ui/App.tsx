import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isUnsaved, type ImportPlan } from "../app/library";
import { About } from "./About";
import { CharacterList } from "./CharacterList";
import { CharacterSheet } from "./CharacterSheet";
import { CreationWizard } from "./CreationWizard";
import { LevelUpWizard } from "./LevelUpWizard";
import { RollProvider } from "./RollContext";
import { HeroCopiesProvider } from "./HeroCopiesContext";
import { ImportReview } from "./ImportReview";
import { useLibrary } from "./LibraryContext";
import { usePlatform } from "./PlatformContext";
import { Snapshots } from "./Snapshots";
import { StorageCheck } from "./StorageCheck";
import { UpdateBanner } from "./UpdateBanner";
import { Welcome } from "./Welcome";
import { GmHome, type SheetLink } from "./gm/GmHome";

type Screen =
  | { name: "welcome" }
  | { name: "list" }
  | { name: "sheet"; id: string }
  | { name: "create" }
  | { name: "levelup"; id: string }
  | { name: "import"; plan: ImportPlan }
  | { name: "snapshots"; characterId?: string; back: Screen }
  | { name: "about" }
  | { name: "check" }
  | { name: "gm" };

const WELCOME_KEY = "nimble-bear-lab:welcome-seen";

function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) === "1";
  } catch {
    return false;
  }
}

function markWelcomeSeen() {
  try {
    localStorage.setItem(WELCOME_KEY, "1");
  } catch {
    // Storage blocked: the welcome screen simply shows again next time.
  }
}

export function App({ version }: { version: string }) {
  const { ready, platform, role } = usePlatform();
  const { library, memoryOnly } = useLibrary();
  const home = (): Screen => (library.activeId ? { name: "sheet", id: library.activeId } : { name: "list" });
  const [screen, setScreen] = useState<Screen>(() => (welcomeSeen() ? home() : { name: "welcome" }));
  // Quick switch between a sheet and the GM tools (user request 2026-12-14: running an NPC hero in a fight meant
  // Menu → character → Menu → GM tools every time). Each stays alive, hidden, while the other is in front, so the
  // open monster, the tab and what was typed are still there on the way back. Going to the menu ends that.
  const [gmAlive, setGmAlive] = useState(false);
  const [lastSheet, setLastSheet] = useState<string | null>(() => library.activeId);
  const isGm = role === "GM" || platform.host === "standalone";
  // Each of the two remembers how far down it was scrolled.
  const scrolls = useRef<Record<string, number>>({});
  const front = screen.name === "sheet" || screen.name === "gm" ? screen.name : "";
  // The listener reads which one is in front from a ref: the scroll event caused by the switch itself arrives
  // before React swaps listeners, and must not be written down for the one just left.
  const frontRef = useRef(front);
  useLayoutEffect(() => {
    frontRef.current = front;
    if (front) (document.scrollingElement ?? document.documentElement).scrollTop = scrolls.current[front] ?? 0;
  }, [front]);
  useEffect(() => {
    const note = () => {
      if (frontRef.current) scrolls.current[frontRef.current] = (document.scrollingElement ?? document.documentElement).scrollTop;
    };
    window.addEventListener("scroll", note, { passive: true });
    return () => window.removeEventListener("scroll", note);
  }, []);

  // Badge on the Owlbear icon while the open character has unsaved changes.
  const active = library.activeId ? library.get(library.activeId) : undefined;
  const unsaved = active ? isUnsaved(active) : false;
  useEffect(() => {
    if (ready) void platform.setUnsavedBadge(unsaved);
  }, [ready, platform, unsaved]);

  if (!ready) return <p className="screen" role="status">Loading…</p>;

  const importText = async (text: string) => setScreen({ name: "import", plan: await library.prepareImport(text) });
  const openSheet = (id: string) => {
    void library.setActive(id);
    setLastSheet(id);
    setScreen({ name: "sheet", id });
  };
  const toList = () => {
    void library.setActive(null);
    setGmAlive(false);
    scrolls.current = {};
    setScreen({ name: "list" });
  };
  const openGm = () => {
    setGmAlive(true);
    setScreen({ name: "gm" });
  };
  // Shown, or kept alive behind the other one.
  const sheetId = screen.name === "sheet" ? screen.id : screen.name === "gm" && lastSheet && library.activeId === lastSheet ? lastSheet : null;
  const gmMounted = screen.name === "gm" || (gmAlive && isGm && screen.name === "sheet");
  const sheetLinks: SheetLink[] = library
    .list()
    .flatMap((e) => (e.status === "ok" ? [{ id: e.id, name: e.character.name }] : []))
    .sort((a, b) => Number(b.id === lastSheet) - Number(a.id === lastSheet));
  // Only offer "back to <hero>" for a hero opened this session; others are in the list beside it.
  const links = sheetLinks[0]?.id === lastSheet ? sheetLinks : [];

  return (
    <RollProvider>
    <HeroCopiesProvider>
    <div className="app">
      <UpdateBanner version={version} />
      {memoryOnly && (
        <p className="banner error" role="alert">
          This browser won't let Nimble Bear store data ({memoryOnly}). Changes last only until you close it. Save your character file often.
        </p>
      )}
      {library.notice && (
        <p className="banner" role="status">
          {library.notice}{" "}
          <button type="button" className="mini" onClick={() => library.dismissNotice()}>
            OK
          </button>
        </p>
      )}
      <main>
        {screen.name === "welcome" && (
          <Welcome
            onContinue={() => {
              markWelcomeSeen();
              setScreen(home());
            }}
          />
        )}
        {screen.name === "list" && (
          <CharacterList
            onOpen={openSheet}
            onCreate={() => setScreen({ name: "create" })}
            onImportText={(t) => void importText(t)}
            onRecover={() => setScreen({ name: "snapshots", back: { name: "list" } })}
            onGm={isGm ? openGm : undefined}
          />
        )}
        {sheetId && (
          <div hidden={screen.name !== "sheet"}>
            <CharacterSheet
              key={sheetId}
              id={sheetId}
              onBack={toList}
              onGm={isGm ? openGm : undefined}
              onSnapshots={(id) => setScreen({ name: "snapshots", characterId: id, back: { name: "sheet", id } })}
              onLevelUp={(id) => setScreen({ name: "levelup", id })}
            />
          </div>
        )}
        {screen.name === "create" && <CreationWizard onDone={openSheet} onCancel={() => setScreen({ name: "list" })} />}
        {screen.name === "levelup" && (
          <LevelUpWizard id={screen.id} onDone={() => setScreen({ name: "sheet", id: screen.id })} />
        )}
        {screen.name === "import" && (
          <ImportReview plan={screen.plan} onDone={(id) => (id ? openSheet(id) : setScreen({ name: "list" }))} onCancel={() => setScreen({ name: "list" })} />
        )}
        {screen.name === "snapshots" && (
          <Snapshots
            {...(screen.characterId !== undefined ? { characterId: screen.characterId } : {})}
            onBack={() => setScreen(screen.back)}
            onRestored={openSheet}
          />
        )}
        {screen.name === "about" && <About version={version} onBack={() => setScreen(home())} onCheck={() => setScreen({ name: "check" })} />}
        {screen.name === "check" && <StorageCheck onBack={() => setScreen({ name: "about" })} />}
        {gmMounted && (
          <div hidden={screen.name !== "gm"}>
            <GmHome version={version} onBack={toList} sheets={links} onOpenSheet={openSheet} />
          </div>
        )}
      </main>
      {screen.name !== "welcome" && (
        <footer>
          <span className="lab-badge" title="Nimble Bear Lab: test version with UI experiments. It keeps its own saved data, separate from Nimble Bear.">Lab</span>{" "}
          <span>Free, unofficial fan tool.</span>{" "}
          <button type="button" className="link" onClick={() => setScreen({ name: "about" })}>
            About &amp; license
          </button>
        </footer>
      )}
    </div>
    </HeroCopiesProvider>
    </RollProvider>
  );
}
