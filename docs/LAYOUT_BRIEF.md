# Brief: layout, organization and clarity (Nimble Bear Lab only)

Written 2026-12-12 at the user's request, for a new session that will redesign the app's layout. Read CLAUDE.md,
nimble-sheet-prompt.md, docs/DESIGN.md (§12–13 especially) and docs/PROGRESS.md first, then this.

## ⛔ The one rule above all others: Nimble Bear Lab only. Never touch Nimble Bear.

The user's words: they are **not to modify Nimble Bear. Only Nimble Bear Lab.**

Nimble Bear (the `main` branch, https://krunklewitz.github.io/nimble-bear/) is the version the user's players use
in real sessions. It must stay exactly as it is (v1.2.3 at the time of writing). In practice:

- Work only on the `lab` branch. Check with `git branch --show-current` before every edit and every commit.
- Never commit to `main`, never edit files while `main` is checked out, never merge or cherry-pick anything into
  `main`, never push `main`, never fast-forward `main` to `lab`. CLAUDE.md describes how Lab work is brought into
  main: **don't do that**, even if it seems like the natural next step, unless the user asks for it in their own
  words in a later conversation.
- Never change main's names, storage or Owlbear keys (`nimble-bear`, `com.krunklewitz.nimble-bear`). Lab uses its
  own (`nimble-bear-lab`, `com.krunklewitz.nimble-bear-lab`), so nothing in Lab can touch real characters.
- Deploy only by pushing `lab`. The workflow rebuilds both sites from their own branches, so main's site is rebuilt
  from main's unchanged code; that's expected and fine. Afterwards check that the main manifest
  (https://krunklewitz.github.io/nimble-bear/manifest.json) still says the same version as before.
- If anything seems to need a change in main, stop and ask the user. Don't do it.

## What the user wants

**Major improvements in layout, organization and clarity, without losing any functionality.**

- Layout: what goes where on each screen, how much scrolling, what's visible at a glance during play.
- Organization: which tab or screen things live on, so players and the GM find them where they'd look.
- Clarity: plain labels, obvious controls, nothing important hidden or unlabelled.
- Without losing functionality: every feature that exists today still exists afterwards, even if it moves.

The user is a GM who is new to dev tools: explain plainly, show rather than tell (mockups, screenshots), and ask
before installing anything.

## How to work

1. **Inventory first.** Before proposing anything, write a checklist of every feature and control in Lab, by
   screen (start from the map below and the code). Save it as `docs/LAYOUT_INVENTORY.md`. This is how "no lost
   functionality" gets checked at the end.
2. **Find the problems.** Use the app in the browser preview (the `dev` server in .claude/launch.json) as a player
   and as the GM (`?role=gm`), and list what's cluttered, buried, unclear or inconsistent. Ask the user for their
   own complaints and their players' feedback; those come first.
3. **Propose before building.** Two or three layout options as HTML mockups in `docs/mockups/` (as with
   sheet-v2.html and tracker-v2.html), with the trade-offs in plain words. The user picks. No app code until then.
4. **Build in slices**, one screen or area at a time, following CLAUDE.md's gate for each: typecheck, lint, tests,
   build, browser check, bump Lab's version in package.json, a PROGRESS line, commit, push `lab`, check Lab is live,
   then stop for the user's approval before the next slice.
5. **At the end**, go through LAYOUT_INVENTORY.md and confirm every item still works, with where it now lives.

## What must not change

- **Saving.** Persistence is the top priority (CLAUDE.md). Autosave, character files, snapshots and backups work
  exactly as before. Avoid save format changes; a layout change shouldn't need one. If one is truly needed, follow
  CLAUDE.md's migration rules and ask first.
- **Rules.** Layout work doesn't change rules or game data. Rule text and numbers keep their PDF sources.
- **Code layers** (enforced by ESLint): rules/ pure TS, platform/ the only code touching Owlbear, app/ no React,
  ui/ no rules logic.
- **Tests.** Moving things will break tests that find controls by name or place. Update them to the new layout,
  but don't weaken them: every behaviour a test checks today must still be checked.
- **Desktop Chrome only.** No mobile work.

## Decisions already made (keep them)

- Font: Georgia with the Parchment scheme; light and dark schemes via the scheme picker. Text contrast high
  (the roll card colours are contrast ≥ 7).
- Plain wording throughout; no design notes like "by hand" on players' sheets.
- Every roll starts shown to Everyone, even after a hidden roll (first session, v0.8.6). "Show to" must be visibly
  labelled (it was an unlabelled dropdown and players missed "GM only").
- Players' roll log and simple dice live on the sheet's Rolls tab (the log used to be buried at the bottom of the
  Hero tab and players didn't find it).
- Roll card for others' rolls: bottom centre, the extension's font, shrinks to its text; dark text on the miss colour.
- Monster rolls shown to Everyone hide unrevealed names ("Unknown creature N").
- Minions have no advantage dial (v1.2.3).
- The monster builder was removed (v0.9.43) and is not part of this work.

The pattern behind several of these: important controls ended up buried or unlabelled. Look for more of that.

## Current map (Lab v0.9.43)

**Start:** Welcome, character list (new, open, load file, copies), creation wizard, import review, storage check,
update banner, About.

**Character sheet:** header with name, one-line summary, undo, save state, ⛺ Rest (Field/Safe), HP bar (HP panel),
action circles and turn buttons in a fight, chips (Defense, Wounds, resources, conditions). Tabs:
- Combat: the players' Creatures card, Heroic Actions (Move, Attack, Cast, Assess, Grapple), Attacks, Spells,
  Heroic Reactions, Conditions (with Situations).
- Abilities: Choices to make (when there are any), Class abilities, Features.
- Skills: Stats & saves, Skills.
- Gear: items, Add an item.
- Rolls: Dice (simple roller), Roll log.
- Hero: Level (level up, undo level), Notes, Table rules & adjustments, Backups.
Roll window (advantage, Show to, 3D dice or Dice+), level-up wizard, snapshots.

**Players also see:** revealed creatures (the reveal board).

**GM tools:** Tracker, Party, Encounters, Monsters, Campaign, Settings. Monster rolls from the tracker and the
Monsters tab; what tokens show (HP bar, conditions, name); the GM's roll log. The reveal tick boxes were removed in
v0.8.10, so the players' Creatures card has no controls today (see LAYOUT_INVENTORY.md's appendix).

**Owlbear:** background script with roll cards and notifications for others' rolls.

This map is a summary. The full checklist (910 items) is docs/LAYOUT_INVENTORY.md.
