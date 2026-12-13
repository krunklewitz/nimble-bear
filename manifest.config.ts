// Builds the Owlbear Rodeo manifest (https://docs.owlbear.rodeo/extensions/reference/manifest).
// URLs are absolute because the docs don't say how relative paths resolve when the
// site lives in a subfolder (GitHub Pages: /nimble-bear/).

import { DICE_ROLLER, type DiceRoller } from "./src/platform/variant.ts";

export const PROD_SITE_URL = "https://krunklewitz.github.io/nimble-bear/";
export const DEV_SITE_URL = "http://localhost:5173/";

export interface OwlbearManifest {
  name: string;
  version: string;
  manifest_version: 1;
  description: string;
  author: string;
  homepage_url: string;
  icon: string;
  action: { title: string; icon: string; popover: string; width: number; height: number };
  background_url?: string;
  permissions: { name: "clipboard-write" | "clipboard-read"; reason: string }[];
}

export function buildManifest(siteUrl: string, version: string, dice: DiceRoller = DICE_ROLLER): OwlbearManifest {
  const base = siteUrl.endsWith("/") ? siteUrl : `${siteUrl}/`;
  return {
    name: "Nimble Bear Lab",
    version,
    manifest_version: 1,
    description: "Test version of Nimble Bear (UI experiments; its own saved data). Unofficial Nimble 2 sheet. Not affiliated with Nimble Co.",
    author: "krunklewitz",
    homepage_url: base,
    icon: `${base}icon.svg`,
    action: {
      title: "Nimble Bear Lab",
      icon: `${base}icon.svg`,
      // Versioned so a manifest refresh bypasses the browser cache (GitHub Pages: max-age=600).
      popover: `${base}index.html?v=${version}`,
      // Lab 2026-12-10 (user request): 30% bigger than Nimble Bear's 400 x 600. Owlbear reads it when the
      // extension is added, so a bigger window needs the extension removed and added again.
      width: 520,
      height: 780,
    },
    // Built-in dice only: shows other players' rolls as roll cards, even with the window closed (rollNotices.ts).
    // With Dice+ the dice on the map are the announcement, so there is no background script.
    ...(dice === "built-in" ? { background_url: `${base}background.html?v=${version}` } : {}),
    permissions: [
      { name: "clipboard-write", reason: "Copy your character file to the clipboard as a backup." },
      { name: "clipboard-read", reason: "Paste a character file to load it." },
    ],
  };
}
