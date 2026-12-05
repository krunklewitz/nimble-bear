// Draws monster HP bars and conditions on Owlbear tokens (v0.8.4). Checked against the docs
// (docs.owlbear.rodeo/extensions/reference/items/item, …/items/shape, 2026-11-30) and the SDK's
// own types (3.1.0): buildShape, buildLabel, attachedTo (moves, hides and deletes with the token:
// the default attachment behaviors POSITION, VISIBLE, DELETE), layer "ATTACHMENT", disableHit,
// scene.items.getItems/addItems/updateItems/deleteItems/getItemBounds. Items are scene items, so
// everyone in the room sees them; ours are found by a metadata key.
import OBR, { buildLabel, buildShape, isLabel, isShape, type Item } from "@owlbear-rodeo/sdk";
import { layout } from "./overlayLayout";
import type { TokenOverlay } from "./types";

export const OVERLAY_KEY = "com.krunklewitz.nimble-bear-lab/overlay";
// Stacking order within the layer. The builder's default zIndex is the current time, so both
// parts set theirs: the coloured fill must sit above the dark back (v0.8.4 got this wrong).
const BACK_Z = 0;
const FILL_Z = 1;
type Part ="hp-back" | "hp-fill" | "conditions";
interface Mark {
  tokenId: string;
  part: Part;
}

const markOf = (item: Item): Mark | undefined => {
  const m = item.metadata[OVERLAY_KEY];
  if (typeof m !== "object" || m === null) return undefined;
  const { tokenId, part } = m as Record<string, unknown>;
  return typeof tokenId === "string" && (part === "hp-back" || part === "hp-fill" || part === "conditions") ? { tokenId, part } : undefined;
};

export async function syncTokenOverlays(overlays: Record<string, TokenOverlay>): Promise<void> {
  if (!(await OBR.scene.isReady())) return;
  const ours = await OBR.scene.items.getItems((i) => markOf(i) !== undefined);
  const tokenIds = Object.keys(overlays);
  const present = new Set((tokenIds.length ? await OBR.scene.items.getItems(tokenIds) : []).map((i) => i.id));
  const keep = new Set<string>();
  const adds: Item[] = [];
  const updates = new Map<string, (item: Item) => void>();

  const base = (tokenId: string, part: Part) => ({ metadata: { [OVERLAY_KEY]: { tokenId, part } }, tokenId });
  for (const tokenId of tokenIds) {
    const overlay = overlays[tokenId];
    if (!overlay || !present.has(tokenId)) continue;
    const bounds = await OBR.scene.items.getItemBounds([tokenId]);
    const l = layout(bounds, overlay);
    const find = (part: Part) => ours.find((i) => markOf(i)?.tokenId === tokenId && markOf(i)?.part === part);
    const want = (part: Part, make: () => Item, change: (item: Item) => void) => {
      const old = find(part);
      if (old) {
        keep.add(old.id);
        updates.set(old.id, change);
      } else adds.push(make());
    };
    if (l.bar) {
      const bar = l.bar;
      want(
        "hp-back",
        () => buildShape().shapeType("RECTANGLE").width(bar.width).height(bar.height).position({ x: bar.x, y: bar.y }).fillColor("#000000").fillOpacity(0.55).strokeWidth(0).layer("ATTACHMENT").attachedTo(tokenId).disableHit(true).locked(true).zIndex(BACK_Z).name("HP bar").metadata(base(tokenId, "hp-back").metadata).build(),
        (i) => {
          if (!isShape(i)) return;
          i.width = bar.width;
          i.height = bar.height;
          i.position = { x: bar.x, y: bar.y };
          i.zIndex = BACK_Z;
        },
      );
      want(
        "hp-fill",
        () => buildShape().shapeType("RECTANGLE").width(bar.fillWidth).height(bar.height).position({ x: bar.x, y: bar.y }).fillColor(bar.color).fillOpacity(0.9).strokeWidth(0).layer("ATTACHMENT").attachedTo(tokenId).disableHit(true).locked(true).zIndex(FILL_Z).name("HP").metadata(base(tokenId, "hp-fill").metadata).build(),
        (i) => {
          if (!isShape(i)) return;
          i.width = bar.fillWidth;
          i.height = bar.height;
          i.position = { x: bar.x, y: bar.y };
          i.style.fillColor = bar.color;
          i.zIndex = FILL_Z;
        },
      );
    }
    if (l.conditions) {
      const c = l.conditions;
      want(
        "conditions",
        () => buildLabel().plainText(c.text).position({ x: c.x, y: c.y }).fontSize(c.fontSize).fillColor("#ffffff").backgroundColor("#000000").backgroundOpacity(0.6).pointerDirection("UP").pointerHeight(0).pointerWidth(0).layer("ATTACHMENT").attachedTo(tokenId).disableHit(true).locked(true).name("Conditions").metadata(base(tokenId, "conditions").metadata).build(),
        (i) => {
          if (!isLabel(i)) return;
          i.text.plainText = c.text;
          i.position = { x: c.x, y: c.y };
          i.text.style.fontSize = c.fontSize;
        },
      );
    }
  }

  const gone = ours.filter((i) => !keep.has(i.id)).map((i) => i.id);
  if (gone.length) await OBR.scene.items.deleteItems(gone);
  if (updates.size) await OBR.scene.items.updateItems([...updates.keys()], (drafts) => drafts.forEach((d) => updates.get(d.id)?.(d as Item)));
  if (adds.length) await OBR.scene.items.addItems(adds);
}
