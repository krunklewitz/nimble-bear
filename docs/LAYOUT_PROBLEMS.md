# Layout problems (step 2 of docs/LAYOUT_BRIEF.md)

2026-12-12, Lab v0.9.43. The user's complaint comes first; the rest is what was seen walking the app as a player
with test heroes (Hexbinder 6, Mage 7, Commander 5) in the dev preview. Code-reading observations are in the
appendix of LAYOUT_INVENTORY.md.

## The user's complaint (priority)

> Visual clarity and organization of the character options, menus, and submenus needs serious improvement.

So the redesign starts with the **character sheet**: how a hero's options (attacks, spells, class abilities,
features, choices) are organized and shown, and how its menus and folds work. GM tools and start screens come after,
unless the user says otherwise.

## A. Organization of character options

1. **The same option is listed in up to four places.** Hexbinder example: the Withered affliction appears under
   Combat → Afflictions, Abilities → Class abilities, Abilities → Features → Class Features ("Afflictions") and
   Abilities → Features → Chosen Abilities. Hex is in Combat → Attacks, Class abilities and Features. Nothing says
   which copy is the one to use.
2. **Things used in a fight are split across two tabs.** Attacks, spells and reactions are on Combat; class
   abilities with Roll/Use buttons (Bramble Mark, Soothsayer) are on Abilities.
3. **Options are grouped by where they came from, not by what you do with them.** Features are filed under Class,
   Subclass, Ancestry, Background and Chosen. A player in a fight is asking "what can I do on my turn / as a
   reaction / what's always on / what's for outside combat?".
4. **Usable and passive options look identical.** In Class abilities, ten rows look the same; one has a small
   "Use" button at the far right. Limited uses ("Uses 0/1", "Futuresight Dice 0/1") are small grey text.
5. **Choices to make** only appear on the Abilities tab; there is no sign of them elsewhere.

## B. Menus and submenus

6. **Up to four levels of folding.** Tab → section → group → item → details. Spells: six spells sit behind three
   tier folds that say only "2 spells · 1 mana"; each spell is another fold; Diminution and upcasting are inside that.
7. **The fold marker is a tiny triangle** (about 6 px) at the left edge; rows don't look pressable.
8. **Four different ways to open things that look alike:** fold rows (▸), drop-down menus ("Assess ▾"), buttons
   that only scroll ("Attack ↓"), and dialogs (HP, Wounds, Rest), plus the save panel behind the "Unsaved" pill.
9. **Section headers carry three small unlabelled things on the right:** a bare number (3, 6, 10), a "Rules" link
   and a ▾.
10. **The Assess and Grapple menus cover the attack list** and don't close on Escape or an outside click.
11. **Saving is a hidden submenu.** "Save character file" and "End session" are behind the Saved/Unsaved pill.

## C. Visual clarity

12. **Every row is a full-width box with a purple border, alternating grey and lavender.** The alternation has no
    meaning but reads as "selected" or "different kind"; the borders make everything equally loud.
13. **Flat hierarchy.** Section headings, row names and body text are close in weight. The numbers a player needs
    (damage dice, action cost, mana cost) are small grey text far to the right of the name.
14. **Unexplained symbols:** ◆ (actions), ✦ after Hex, ± on the HP bar, ↶, the shield chip with a bare number,
    "T1 · 1 mana · 1◆".
15. **Header chips look alike but behave differently** (tooltip only, dialog, −/+ stepper, display only).
16. **Two visual styles.** The sheet uses bordered rows; the level-up and new-hero wizards use white cards and
    read more clearly.
17. **Height.** One option per full-width line: with every group folded shut, a level 6 Hexbinder's Combat and
    Abilities tabs are each about one and a half screens (1266 and 1179 px in an 889 px window), and they grow with
    every fold opened.

## D. Other menus

18. **Main menu** mixes the character list, GM tools and settings; the colour scheme picker takes most of the
    page; "Snapshots and deleted characters" is a small link.
19. **Settings are in three places** (Main menu, roll window, GM tools → Settings).
20. **New hero wizard** steps are bare numbers 1–8.

## Decision needed from the user (from step 1)

- The players' "Creatures" card has had no GM controls since v0.8.10. Bring reveal controls back in the new layout,
  or retire the card?

## Next (step 3)

Two or three mockups of the character sheet in docs/mockups/, addressing A–C, for the user to choose from.
No app code before that.
