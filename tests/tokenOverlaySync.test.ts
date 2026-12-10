// The Owlbear side of token overlays (v0.8.4), run against a stand-in scene: the real SDK item
// builders, a pretend item list. Checks what gets added, changed and removed on the map.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Item } from "@owlbear-rodeo/sdk";

const scene = vi.hoisted(() => ({
  ready: true,
  items: [] as Record<string, unknown>[],
  calls: [] as string[],
}));

vi.mock("@owlbear-rodeo/sdk", async (importActual) => {
  const real = await importActual<typeof import("@owlbear-rodeo/sdk")>();
  // The builders stamp items with the player's id, which Owlbear fills in once it is ready.
  (real.default.player as unknown as { messageBus: { userId: string } }).messageBus.userId = "gm";
  const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
  const items = {
    getItems: async (filter?: string[] | ((i: Item) => boolean)) => {
      const all = scene.items as unknown as Item[];
      if (Array.isArray(filter)) return clone(all.filter((i) => filter.includes(i.id)));
      return clone(filter ? all.filter(filter) : all);
    },
    getItemBounds: async (ids: string[]) => {
      const t = scene.items.find((i) => i.id === ids[0]) as { position: { x: number; y: number } };
      return { min: { x: t.position.x - 75, y: t.position.y - 75 }, max: { x: t.position.x + 75, y: t.position.y + 75 }, width: 150, height: 150, center: t.position };
    },
    addItems: async (add: Item[]) => {
      scene.calls.push(`add ${add.length}`);
      scene.items.push(...clone(add as unknown as Record<string, unknown>[]));
    },
    updateItems: async (ids: string[], update: (drafts: Item[]) => void) => {
      scene.calls.push(`update ${ids.length}`);
      const drafts = scene.items.filter((i) => ids.includes(i.id as string)) as unknown as Item[];
      update(drafts);
    },
    deleteItems: async (ids: string[]) => {
      scene.calls.push(`delete ${ids.length}`);
      scene.items = scene.items.filter((i) => !ids.includes(i.id as string));
    },
  };
  return { ...real, default: { scene: { isReady: async () => scene.ready, items } } };
});

const { syncTokenOverlays, OVERLAY_KEY } = await import("../src/platform/tokenOverlays");

const token = (id: string, x = 200, y = 200) => ({ id, type: "IMAGE", layer: "CHARACTER", name: id, position: { x, y }, metadata: {} });
const ours = () => scene.items.filter((i) => (i.metadata as Record<string, unknown>)[OVERLAY_KEY]);
interface Drawn {
  id: string;
  zIndex: number;
  width: number;
  position: { x: number; y: number };
  text: { plainText: string };
}
const part = (tokenId: string, p: string): Drawn => {
  const found = ours().find((i) => {
    const m = (i.metadata as Record<string, { tokenId: string; part: string } | undefined>)[OVERLAY_KEY];
    return m?.tokenId === tokenId && m.part === p;
  });
  if (!found) throw new Error(`no ${p} on ${tokenId}`);
  return found as unknown as Drawn;
};
const partOf = (i: Record<string, unknown>) => (i.metadata as Record<string, { part: string }>)[OVERLAY_KEY]?.part;

beforeEach(() => {
  scene.ready = true;
  scene.items = [token("ogre"), token("bat", 600, 200)];
  scene.calls = [];
});

describe("drawing on the Owlbear map", () => {
  it("adds a bar (back and fill) and conditions text, attached under the token, unclickable", async () => {
    await syncTokenOverlays({ ogre: { hp: { current: 10, max: 40 }, conditions: ["Prone", "Dazed"] } });
    expect(ours()).toHaveLength(3);
    for (const i of ours()) {
      expect(i).toMatchObject({ attachedTo: "ogre", layer: "ATTACHMENT", disableHit: true, locked: true });
    }
    const back = part("ogre", "hp-back");
    const fill = part("ogre", "hp-fill");
    const label = part("ogre", "conditions");
    expect(back).toMatchObject({ type: "SHAPE", shapeType: "RECTANGLE", width: 150, position: { x: 125 } });
    expect(back.position.y).toBeGreaterThan(275); // below the token's bottom edge
    expect(fill).toMatchObject({ width: 37.5, position: back.position, style: { fillColor: "#f85149" } });
    expect(fill.zIndex).toBeGreaterThan(back.zIndex);
    // Text (map units, scales with the token), not a Label (one size on screen).
    expect(label).toMatchObject({ type: "TEXT", text: { plainText: "Prone · Dazed", style: { textAlign: "CENTER" } } });
    expect(label.position.y).toBeGreaterThan(back.position.y);
  });

  it("a change updates the same items instead of adding more", async () => {
    await syncTokenOverlays({ ogre: { hp: { current: 10, max: 40 }, conditions: ["Prone"] } });
    const ids = ours().map((i) => i.id).sort();
    scene.calls = [];
    part("ogre", "hp-back").zIndex = Date.now(); // as v0.8.4 drew it: the back above the fill
    await syncTokenOverlays({ ogre: { hp: { current: 36, max: 40 }, conditions: ["Prone", "Grappled"] } });
    expect(part("ogre", "hp-fill").zIndex).toBeGreaterThan(part("ogre", "hp-back").zIndex);
    expect(ours().map((i) => i.id).sort()).toEqual(ids);
    expect(scene.calls).toEqual(["update 3"]);
    expect(part("ogre", "hp-fill")).toMatchObject({ width: 135, style: { fillColor: "#3fb950" } });
    expect(part("ogre", "conditions").text.plainText).toBe("Prone · Grappled");
  });

  it("the name goes under the bar, above the conditions", async () => {
    await syncTokenOverlays({ ogre: { hp: { current: 40, max: 40 }, name: "Ogre Chief", conditions: ["Prone"] } });
    const name = part("ogre", "name");
    expect(name).toMatchObject({ type: "TEXT", attachedTo: "ogre", layer: "ATTACHMENT", disableHit: true, text: { plainText: "Ogre Chief" } });
    expect(name.position.y).toBeGreaterThan(part("ogre", "hp-back").position.y);
    expect(part("ogre", "conditions").position.y).toBeGreaterThan(name.position.y);
  });

  it("a ring: a circle outline centred on the token, mustard, then red for a Last Stand on the same item", async () => {
    await syncTokenOverlays({ ogre: { ring: "bloodied", conditions: [] } });
    const ring = part("ogre", "ring") as unknown as { id: string; shapeType: string; position: { x: number; y: number }; style: { strokeColor: string; fillOpacity: number } };
    expect(ring).toMatchObject({ type: "SHAPE", shapeType: "CIRCLE", attachedTo: "ogre", disableHit: true, position: { x: 200, y: 200 }, style: { strokeColor: "#d4a72c", fillOpacity: 0 } });
    await syncTokenOverlays({ ogre: { ring: "last-stand", conditions: [] } });
    expect(part("ogre", "ring")).toMatchObject({ id: ring.id, style: { strokeColor: "#e5534b" } });
    await syncTokenOverlays({ ogre: { conditions: ["Prone"] } });
    expect(ours().map(partOf)).toEqual(["conditions"]);
  });

  it("an old conditions Label from before is replaced by Text", async () => {
    scene.items.push({ id: "old", type: "LABEL", attachedTo: "ogre", position: { x: 0, y: 0 }, text: { plainText: "Prone" }, metadata: { [OVERLAY_KEY]: { tokenId: "ogre", part: "conditions" } } });
    await syncTokenOverlays({ ogre: { conditions: ["Prone"] } });
    expect(ours()).toHaveLength(1);
    expect(part("ogre", "conditions")).toMatchObject({ type: "TEXT" });
    expect(scene.items.some((i) => i.id === "old")).toBe(false);
  });

  it("follows the token when it has moved", async () => {
    await syncTokenOverlays({ ogre: { hp: { current: 20, max: 40 }, conditions: [] } });
    (scene.items[0] as { position: { x: number } }).position.x = 1000;
    await syncTokenOverlays({ ogre: { hp: { current: 20, max: 40 }, conditions: [] } });
    expect(part("ogre", "hp-back").position.x).toBe(925);
  });

  it("hiding the bar removes it and keeps the conditions; nothing left removes everything", async () => {
    await syncTokenOverlays({ ogre: { hp: { current: 20, max: 40 }, conditions: ["Prone"] } });
    await syncTokenOverlays({ ogre: { conditions: ["Prone"] } });
    expect(ours().map(partOf)).toEqual(["conditions"]);
    await syncTokenOverlays({});
    expect(ours()).toHaveLength(0);
    expect(scene.items.map((i) => i.id)).toEqual(["ogre", "bat"]); // the tokens themselves untouched
  });

  it("two monsters each get their own; a token not on the map gets nothing", async () => {
    await syncTokenOverlays({ ogre: { conditions: ["Prone"] }, bat: { hp: { current: 1, max: 4 }, conditions: [] }, gone: { conditions: ["Dazed"] } });
    expect(ours().map((i) => i.attachedTo).sort()).toEqual(["bat", "bat", "ogre"]);
    expect(part("bat", "hp-back").position.x).toBe(525);
  });

  it("leaves the map alone while no scene is open, and running twice adds nothing new", async () => {
    scene.ready = false;
    await syncTokenOverlays({ ogre: { conditions: ["Prone"] } });
    expect(scene.calls).toEqual([]);
    scene.ready = true;
    await syncTokenOverlays({ ogre: { conditions: ["Prone"] } });
    await syncTokenOverlays({ ogre: { conditions: ["Prone"] } });
    expect(ours()).toHaveLength(1);
  });
});
