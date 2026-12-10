// Draws monster HP bars and conditions on Owlbear tokens (v0.8.4). Checked against the docs
// (docs.owlbear.rodeo/extensions/reference/items/item, …/items/shape, 2026-11-30) and the SDK's
// own types (3.1.0): buildShape, buildLabel, attachedTo (moves, hides and deletes with the token:
// the default attachment behaviors POSITION, VISIBLE, DELETE), layer "ATTACHMENT", disableHit,
// scene.items.getItems/addItems/updateItems/deleteItems/getItemBounds. Items are scene items, so
// everyone in the room sees them; ours are found by a metadata key.
// Lab 2026-12-10: the name and conditions are Text items (docs …/items/text and …/text-content, checked 2026-12-10:
// fontSize in map pixels, strokeColor/strokeWidth outline, textAlign, width/height), so they scale with the map like
// the token. Labels "are scaled in screen-space" (…/items/label), which made them huge next to a zoomed-out token.
// Older Label items from before are replaced.
import OBR, { buildShape, buildText, isShape, isText, type Item } from "@owlbear-rodeo/sdk";
import { layout, type TextBox } from "./overlayLayout";
import type { TokenOverlay } from "./types";

export const OVERLAY_KEY = "com.krunklewitz.nimble-bear-lab/overlay";
// Stacking order within the layer. The builder's default zIndex is the current time, so both
// parts set theirs: the coloured fill must sit above the dark back (v0.8.4 got this wrong).
const BACK_Z = 0;
const FILL_Z = 1;
type Part = "hp-back" | "hp-fill" | "name" | "conditions" | "ring";
interface Mark {
  tokenId: string;
  part: Part;
}

const markOf = (item: Item): Mark | undefined => {
  const m = item.metadata[OVERLAY_KEY];
  if (typeof m !== "object" || m === null) return undefined;
  const { tokenId, part } = m as Record<string, unknown>;
  return typeof tokenId === "string" && (part === "hp-back" || part === "hp-fill" || part === "name" || part === "conditions" || part === "ring") ? { tokenId, part } : undefined;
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
    // An old item of another kind (a Label from before) isn't kept: it's deleted and drawn again.
    const want = (part: Part, make: () => Item, change: (item: Item) => void, fits: (item: Item) => boolean = () => true) => {
      const old = find(part);
      if (old && fits(old)) {
        keep.add(old.id);
        updates.set(old.id, change);
      } else adds.push(make());
    };
    // Lab 2026-12-10: a ring round the token, mustard when Bloodied, red in a Last Stand. CIRCLE shapes are placed by
    // their centre (the docs, …/items/shape, don't say; confirmed on an Owlbear map by the GM, 2026-12-10).
    if (l.ring) {
      const r = l.ring;
      want(
        "ring",
        () => buildShape().shapeType("CIRCLE").width(r.width).height(r.height).position({ x: r.x, y: r.y }).fillOpacity(0).strokeColor(r.color).strokeOpacity(0.95).strokeWidth(r.strokeWidth).layer("ATTACHMENT").attachedTo(tokenId).disableHit(true).locked(true).zIndex(BACK_Z).name("Bloodied ring").metadata(base(tokenId, "ring").metadata).build(),
        (i) => {
          if (!isShape(i)) return;
          i.width = r.width;
          i.height = r.height;
          i.position = { x: r.x, y: r.y };
          i.style.strokeColor = r.color;
          i.style.strokeWidth = r.strokeWidth;
        },
      );
    }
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
    // Name, then conditions: white text with a dark outline (Text has no background), readable on any map.
    const text = (part: "name" | "conditions", b: TextBox, weight: number) =>
      want(
        part,
        () =>
          buildText()
            .plainText(b.text)
            .textType("PLAIN")
            .width(b.width)
            .height(b.height)
            .position({ x: b.left, y: b.y })
            .fontSize(b.fontSize)
            .fontWeight(weight)
            .textAlign("CENTER")
            .textAlignVertical("TOP")
            .padding(0)
            .fillColor("#ffffff")
            .strokeColor("#000000")
            .strokeOpacity(0.85)
            .strokeWidth(Math.max(1, b.fontSize * 0.12))
            .layer("ATTACHMENT")
            .attachedTo(tokenId)
            .disableHit(true)
            .locked(true)
            .name(part === "name" ? "Name" : "Conditions")
            .metadata(base(tokenId, part).metadata)
            .build(),
        (i) => {
          if (!isText(i)) return;
          i.text.plainText = b.text;
          i.text.width = b.width;
          i.text.height = b.height;
          i.position = { x: b.left, y: b.y };
          i.text.style.fontSize = b.fontSize;
          i.text.style.strokeWidth = Math.max(1, b.fontSize * 0.12);
        },
        isText,
      );
    if (l.name) text("name", l.name, 700);
    if (l.conditions) text("conditions", l.conditions, 500);
  }

  const gone = ours.filter((i) => !keep.has(i.id)).map((i) => i.id);
  if (gone.length) await OBR.scene.items.deleteItems(gone);
  if (updates.size) await OBR.scene.items.updateItems([...updates.keys()], (drafts) => drafts.forEach((d) => updates.get(d.id)?.(d as Item)));
  if (adds.length) await OBR.scene.items.addItems(adds);
}
