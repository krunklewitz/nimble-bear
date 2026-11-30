# Progress

## Current: v0.7.0: full audit by 7 checkers and its fixes (see "Audit fixes, v0.7.0"). Phase 5 and 6 gates need the user in Owlbear. Still to do in Phase 6: keyboard/accessibility pass, player guide.

### Phase 0 (Plan), done 2026-11-26
- Setup check: Windows 11 Home. Installed Git 2.56.1, Node 26.13.1 LTS / npm 11.20.0, Poppler 26.09.0, qpdf 12.4.2 (winget). Target browser: desktop Chrome 158.
- Moved the 7 rulebook PDFs into `reference/`; `.gitignore` excludes `reference/` and `private/`.
- PDF reading confirmed, incl. the weapon table on Core p.35 checked against the rendered image.
- Read: Core Rules mechanics, the four class files, GMG encounter guidelines and boons, Monsters & More structure, Owlbear extension docs, Nimble 3rd Party Creator License v2.0.
- Wrote `docs/DESIGN.md`, `docs/SOURCE_INDEX.md`, `docs/RULES_QUESTIONS.md`, `CLAUDE.md`.
- Brief Ember Vault review (cloned to a temp folder outside the project; no code reused).
- Design approved with decisions (DESIGN.md §11): name **Nimble Bear**; classes Cheat/Hexbinder/Shepherd/Zephyr only; Phase 3 = Cheat + Shepherd; no homebrew, no multiclassing; desktop Chrome only; GitHub Pages; build on the 3.2/3.0/3.1 files.

### Accounts and repo (2026-11-26)
- Git identity: krunklewitz / GitHub noreply email (private email blocked on push).
- Repository: https://github.com/krunklewitz/nimble-bear (public), `main` pushed; Git Credential Manager signed in.
- Owlbear Rodeo account: user has one.
- Extension URL will be https://krunklewitz.github.io/nimble-bear/ (Pages set up in Phase 1).

- Optional rules: only **Deflect!** (Core p.33). No other optional rules.

### Phase 1, built 2026-11-26
- Vite 8 + React 19 + TypeScript 6 (strict) + Zod 4 + Vitest 5 + ESLint 10. Extra dev deps: jsdom, @testing-library/react (UI tests), globals.
- `manifest.config.ts` builds the Owlbear manifest with absolute URLs (dev: localhost:5173, prod: krunklewitz.github.io/nimble-bear/). Served in dev, written to dist/ on build.
- `src/platform/`: Owlbear implementation + mock (normal tab) + storage capability checks. ESLint blocks React/SDK/storage in `src/rules/` and the SDK in `src/ui/`.
- UI: welcome screen with the exact license notice, About page (notice, attribution, unofficial statement, SRD 5.1 notice), placeholder home, Storage check screen.
- GitHub Actions: typecheck, lint, test, build, no-PDF guard, deploy to Pages.
- npm audit: 2 moderate (uuid inside @owlbear-rodeo/sdk; advisory only affects v3/v5/v6 with a caller-supplied buffer). No fix available upstream.

### Phase 1 gate, passed 2026-11-27
- Deployed by GitHub Actions to https://krunklewitz.github.io/nimble-bear/ (manifest served with CORS *).
- Installed in Owlbear and opened in a real room in desktop Chrome 158.
- Storage check inside Owlbear: download, file picker, IndexedDB (incl. surviving popover close/reopen), persistent storage, clipboard read/write and pop-out all work. Save dialog (showSaveFilePicker) is blocked in cross-origin iframes. Details: DESIGN.md §5.4.
- Paw icon confirmed easy to see in Owlbear.

### Phase 2, built 2026-11-27 (v0.2.0)
- Character format v1 (Zod, strict): choices + play state only. File envelope nimble-bear/character with SHA-256 checksum of canonical JSON; names like Name_L1_2026-11-27.nimble.json.
- Load rules: new or same load directly; a newer file replaces only when nothing local is unsaved (snapshot first); anything else shows both copies (keep local / use file / keep both). Invalid files change nothing. After loading, the stored copy is read back and compared to the file checksum (shown as "Restored exactly").
- IndexedDB store (characters, snapshots, settings) with in-memory fallback; autosave on every change; snapshots before load, restore, delete and stored-data migration (20 per character kept, migration ones kept forever); deleted characters recoverable.
- Screens: character list, test sheet (stand-in fields), load review / compare, snapshots, End session; badge on the Owlbear icon while unsaved.
- Migrations framework + v1 fixture (tests/fixtures/saves/v1/). New dev dep: fake-indexeddb (tests run the real IndexedDB code).
- Deferred to Phase 3: per-change undo stack (comes with rules events), level-up save prompt and snapshots (level-up doesn't exist yet).

### Phase 2 gate, passed 2026-11-27
- In Owlbear (Chrome): test character autosaved, saved to file, survived closing/reopening the panel and a page reload.
- After deleting owlbear.rodeo site data in Chrome: welcome screen and empty list (data really cleared); loading the file showed "Restored exactly", fingerprint 823cf2b2.
- In a second, fresh Chrome profile joining the same room: loading the file showed "Restored exactly", fingerprint 823cf2b2.
- Part A fingerprint not recorded by the user; "Restored exactly" compares against the file checksum written in Part A, so B and C match it.


### Phase 3, in progress (2026-11-27)
Done and committed (127 tests passing):
- Content schema (src/data/schema.ts), extraction guide (docs/EXTRACTION.md), validation test (tests/content.test.ts).
- Data extracted by subagents and independently reviewed against page images (no errors found; review fixes applied): ancestries, backgrounds, conditions, armor/shields/weapons/gear, Radiant/Necrotic/Fire spells (+utility), Lifebinding Spirit, The Cheat and Shepherd levels 1-3 with all subclasses at level 3. Core rules values in core/rules.json.
- Rules engine: formula language (rules/formula.ts), dice engine per Core p.9/p.14 (rules/dice.ts), derivation (rules/derive.ts; quick builds Stabs! and Grace match printed numbers at L1-2), play rules (rules/play.ts: damage/Wounds/Dying, healing, Hit Dice, Field/Safe Rest, combat turns, costs, Rushed Attacks), creation and level-up rules (rules/build.ts).
- Save format v2 with v1 migration + fixtures; undo (last 50 per session) in the library.
- Platform: crypto RNG (platform/random.ts), roll broadcast sendRoll/onRoll on channel com.krunklewitz.nimble-bear/roll (platform/owlbear.ts).
- Roll service (app/rolls.ts) with tests.
- UI: creation wizard (8 steps in rulebook order, resumable draft, legal choices only, live preview), real sheet (vitals, damage/heal/temp HP, Wounds, resources, combat bar, rests, conditions, situation toggles; tabs Play/Actions/Spells/Features/Gear/Log/More; overrides; Deflect note for shields), roll window (advantage, bonuses auto/toggle/by hand, Rushed Attacks, costs with warnings, privacy, change Primary Die), roll log incl. other players's rolls, level-up wizard (snapshot first, roll with advantage or average, skill point and move, choices, save prompt after), undo last level.
- docs/AUTOMATION.md generated by scripts/automation-report.mjs (64 features with manual parts).

### Phase 3 rework after first gate test (2026-11-27, v0.3.1)
- User feedback: HP buttons unusable (they stayed disabled until an amount was typed), wanted a new layout, a full re-check of the rules, and rules text on every item.
- Second independent check: class/spell/condition data had no rule errors (2 page citations fixed). Engine audit found 7 errors, all fixed with tests: Elf Initiative advantage applied twice; 1/turn abilities usable again on others' turns (Core p.13); harmful spells/abilities count as attacks for Rushed Attacks; off-turn attacks don't count toward Rushed; Dying caps actions at once; Unarmed Strike always available, crits only with proficiency; gold/potion slots. Added: reactions (1/round, Defend +1 action in non-proficient armor), start-my-turn, ranged-adjacent toggle, no invented d20 level-up average. New rules questions RQ-015 to RQ-019.
- Equipment rules: 39 verbatim entries (core/equipment-rules.json); every item shows its facts, warnings and book rules (rules/items.ts).
- New layout (user choices): compact sticky bar (HP with −1/+1 and a tap-to-open HP panel, Wounds, Defense, actions, resources, save pill, undo), 4 tabs Combat / Character / Gear / More, compact expandable rows.

### Phase 3 gate (needs the user)
In Owlbear (Chrome): create The Cheat and a Shepherd, roll attacks/checks/saves/Initiative (also seen by a second browser), take damage, rest, level up to 3, reload.

Open rules questions added: RQ-007 to RQ-014 (docs/RULES_QUESTIONS.md).

### Phase 4 (2026-11-28)
Done: schema for pools/pool swaps/school choice/grantOptions/boons; engine (pool picks, swaps, granted options hidden from picks, Coven tiered-only, class spell lists, maxMana, +5 stat cap, levelChoices follows picks); data via subagents: Cheat and Shepherd 4-20, Hexbinder and Zephyr full, Ice/Lightning/Wind + Hexbinder spells, Boons (GMG p.75). All 4 classes x 17 subclasses build to level 20 (tests/rules/fullbuild.test.ts); docs/COVERAGE.md and AUTOMATION.md regenerated. Reviews: Hexbinder (1 error fixed: Pestilential Reign grants Pestilent), Cheat/Shepherd 4-20 (0 errors; Supreme Underdog keeps stats, RQ-022). New RQ-020..025.
Zephyr/spells/Boons review: no transcription errors; fixed behaviour: Bursts of Speed can exceed DEX (uncapped resources), Iron Defense (2) and Unyielding Resolve supersede earlier levels, Way of Pain keeps Momentum on damage (resourceChange effect), Sniper partial, Traveling Robes & Sandals added. New RQ-026..029.

### Phase 4 gate, browser run 2026-11-28 (v0.4.6 → v0.4.7)
Run by Claude on the live site in the built-in browser (outside Owlbear, user request). Passed: Elf Hexbinder 1→19 (Coven of the Sight; Afflictions, Mystic Marks incl. Coven → Fire school, stat picks, Epic Boon list of 12, Epic Mind gives mana 31 = WIL 4 + 19 + 8), Tier 1 cast spends mana, Futuresight Dice 0 before combat / fill on Initiative / empty after; Dwarf Zephyr 1→3 (Way of Iron): Momentum 0/30, lost on damage, Bursts 0 → DEX on Initiative → spent by Windstep → reset at combat end, Tempered starts 0; ✦ upgrades show (Hex, Doomed, Soothsayer, Momentum, Unarmed Strike); autosave survives reload. Cheat/Shepherd regression checked earlier the same day in the preview.
Fixed (v0.4.7): no-roll abilities rolled a meaningless d20 (now a Use window with cost); roll window shows costs; Hex listed twice; stray "·" in row summaries; lowercase school/language names; "Highest tier 0".
In Owlbear (user, 2026-11-28): deleting a character, saving the character file and loading it back all work. Still to check: close and reopen the panel with a hero open.

### Phase 5 (2026-11-28), part 1 built (v0.5.0)
Sources read: GMG PDF 12 (encounter guidelines; minion table from the page image), GMG PDF 3 and 15 (stat block format, Bestiary), Core PDF 7 (turn order), Core PDF 8 (monster armor, minions). Owlbear docs checked for part 2 (context menu, scene items, scene ready, player).
Done: rules/encounter.ts (budget, bands, fractional levels, minion cost RQ-030, warnings, minion die); campaign format v1 (rules/persistence/campaign.ts: monsters, encounters, tracker; campaign file nimble-bear/campaign and monster file nimble-bear/monsters; no monster data in the app); app/campaign.ts (autosave to the device store, undo, file save/load keeping a backup of the replaced copy); rules/tracker.ts (heroes first then numbered monsters, armor −10/−20 unless crit, minions die to any damage, rounds, turn ticks, conditions, reorder); GM tools UI (Tracker / Encounters / Monsters / Campaign), shown to the GM in Owlbear and to everyone in a normal browser tab. New RQ-030, RQ-031.
Scope change (user, 2026-11-28): part 2 is importing the GMG and Monsters & More monsters. Token links and party summaries wait until the character sheet and the encounter builder/tracker are fully working.

### Phase 5 (2026-11-28), part 2 built (v0.5.1): monster import
Sources read: GMG PDF 14–29 and 44–57 (Bestiary, Legendary monsters and builder, adventure monsters), Monsters & More PDF 2–101, both as text with positions and fonts (pdftohtml -xml) and spot-checked against page images (Kobolds, Goblins, oozes and mimics, Druid, Ul'vek, Bandits, Mimics, Polar Bear/Mammoth/Avalanche, Bugbears, Vampires).
Done: scripts/extract-monsters.mjs (reads the GM's PDFs from reference/, writes private/monsters/<book>.nimble-monsters.json plus a report of blocks to check; hand fixes go in private/monsters/<book>.fixes.json; nothing from the books is committed). Results: GMG 112 monsters, Monsters & More 446. Monster format gained group, type, legendary (Legendary/Solo), hpPerHero, lastStandHpPerHero (all optional: v1 campaign files still read). Monster files load monster by monster (bad entries are listed and skipped). Monsters tab: search by name/group/type, book filter, notes and tactics, legendary fields in the editor, paging. Encounters: monster search picker; legendary fights judged by level against the party (GMG p.40), not the budget. Tracker: legendary HP per hero, Bloodied at half, Last Stand starts at 0 HP with the per-hero HP. New RQ-032, RQ-033, RQ-034. Monsters & More page numbers: PDF 2–38 are 2n−2, PDF 39 on 2n−6 (CLAUDE.md and SOURCE_INDEX corrected).
Known limits of the extraction: family-wide abilities printed once above a group (e.g. an elemental family's shared traits) aren't copied into each monster; a few special layouts (some Solo monsters, monster teams) come out partly or not at all and are listed in the report; book misprints are kept (RQ-034).

### Phase 5 (2026-11-28), part 2b (v0.5.2): checked monsters, roll buttons
Checked every extracted monster against its PDF page (text and page images), in 8 page ranges, plus a review of the GM rules code against the books. Fixes are in private/monsters/scrub/<book>-<pages>.fixes.json (+ notes.md); the extractor merges them over <book>.fixes.json, can add monsters it missed ("add": true) and removes fields set to null. Results: GMG 112 monsters (0 flagged), Monsters & More 454 (8 added; 13 flagged are traps/hazards with no HP, two blocks checked by hand, and Adamantine Golem's "*" armor icon). Fixed: adventure text swallowed into abilities, family abilities copied to each member, missing HP/abilities/notes, wrong groups, garbled blocks, drop-cap names.
Rules check (sources: GMG PDF 4 printed 6; GMG PDF 12 printed 22; GMG PDF 20–21 printed 38–41; Core PDF 8 printed 14): page cites for the stat block/minion rules corrected to GMG p.6; minion warning reworded; new Armor Variety warning (no Medium Armor before level 3, no Heavy before 8); Monsters & More Solo monsters get their fixed Last Stand (new optional monster field lastStandHp: "20 more damage and he dies", "LAST STAND (80)").
Roll buttons: dice in monster ability text ("2d6+2", "(3×) 1d4", d66) are buttons (rules/monsterRolls.ts, ui/gm/MonsterRoll.tsx). Monster attacks roll like hero attacks (Core p.14: Primary Die 1 misses, max crits and explodes; Vicious; advantage); "can't crit"/"Vicious" are read from the text; saves, AoE/area and other effects default to plain dice; the GM can change these before rolling. Minions (GMG p.6): one die each, can't crit, 1s miss, no advantage, several on one target roll together. Rolls go to the roll log (now shown on the Tracker tab) and are shared like player rolls (default GM only).

v0.5.3 (2026-11-28): browser test of 25 random monsters (GMG and Monsters & More: Solo, Legendary, minion, armored): every card matched the monster file (stats line, type/saves, abilities, notes, Last Stand, source), every dice expression had a button, and every roll added up (advantage drop, Primary Die miss/crit/exploding, repeats, minion groups); tracker: per-combatant rolls, roll log, Solo Bloodied → fixed Last Stand → death. Fixed from the test: repeats written in the ability name ("Claws (2×)"), minion die sizes ("10 tiny d4 minions") and same-sentence saves ("half on STR save") were read as attacks, and the advantage control showed on plain rolls without applying.

v0.5.4 (2026-11-28): same browser test on every Goblin, Bandit and Orc in both books (53 monsters, including the adventure copies and Krogg/Vermis/Kerem Solos): all cards matched and all rolls added up. Tracker fight (2 goblin minions, 2 goblins, Bandit Captain, Bugbear vs three level 2 heroes): Very Deadly 150% budget, Armor Variety warning, rolls named per combatant, minion group roll, Medium Armor −10 and crits ignoring it, minion and goblin defeat. Fixed: a Bloodied damage boost ("damage increases to 2d8+2") now rolls as an attack.

### Phase 5 (2026-11-29), part 3 (v0.5.5): token links, party summaries, 3D dice
Sources checked: Owlbear docs (party, player, metadata, context menu, scene, scene items; SDK 3.1 types for Item, Image text, Player.selection, viewport.animateToBounds); Dice+ guide, Extension Integration (ready check, roll request, roll result and roll error channels), read 2026-11-28; the official Owlbear Dice extension's source (github.com/owlbear-rodeo/dice) has no way for another extension to roll, so only Dice+ is supported.
Done:
- Token links: each tracker row can link the token selected on the map ("Link selected token"), find it ("Find on map" selects it and moves the view), or unlink. One token links to one combatant. The row whose token is selected on the map is outlined and opened. Without a map open the tracker works as before.
- Party summaries: the open hero is shared with the GM through Owlbear player metadata (com.krunklewitz.nimble-bear/hero: name, level, class, ancestry, HP, temp HP, Wounds, Dying/dead, conditions). The Encounters tab offers "Use these heroes" and "Use their levels for the budget"; tracker heroes show live HP, Wounds and conditions, and "Add them" adds shared heroes missing from the fight. Combatants gained an optional characterId (still schema v1, like the other optional fields).
- 3D dice: when Dice+ is in the room, hero rolls, monster rolls, minion rolls, Catch Breath hit dice and level-up HP throw their dice in the Dice+ tray (a switch in each roll dialog, remembered per device). Nimble Bear reads the dice values back and applies the Nimble rules itself (Primary Die, a 1 misses, crits explode with a follow-up throw, advantage drops the lowest, minions). Dice+ popups are off (showResults false) because its own total doesn't know these rules. Show to maps to Dice+ targets: Everyone → everyone, Only me → self, GM only → dm (player) or self (GM). If Dice+ errors or doesn't answer in 30 s, the roll is made in the app with a warning.
- In a normal browser tab, ?tray=mock and ?tokens=mock add a pretend tray and map for testing (browser test 2026-11-29: hero and monster rolls through the pretend tray, including crit explosions, repeats and minions; shared hero added to the tracker with live HP; token linked).
- Fixed: on-crit options (Sneak Attack) were listed as "Applied" on attacks that didn't crit.
Gate (user, in Owlbear with Dice+ added to the room): a GM window and a player window; the player opens a hero and the GM sees it on Encounters and Tracker; link tokens and use Find on map; roll from both windows with the tray on and off, with each Show to setting.

### Phase 6 (2026-11-29), part 1 (v0.6.0): monster reveals, party view
Sources checked: Owlbear docs, room (metadata under 16 kB in total, shared by all extensions).
Done:
- Reveals: each monster row in the tracker has "Show to players" tick boxes: name (else "Unknown creature N"), how it's doing in a word (Unhurt, Hurt, Bloodied, Last Stand, Defeated, or Standing for minions; no HP numbers), its conditions, and chosen abilities (name and text). Nothing is shown until something is ticked. The GM tools keep the players' board in step with the tracker through Owlbear room metadata (com.krunklewitz.nimble-bear/reveals), kept under 6 kB (long ability text is shortened, and players are told). Ending the fight clears it. Players see a Creatures panel at the top of their Combat tab. Combatants gained an optional reveal field (still schema v1).
- Party view: a Party tab in GM tools lists every shared hero (player, level, class, HP, temp HP, Wounds, Dying/dead, conditions, last update) and who is in the room without a hero open.
- Browser test 2026-11-29 (normal tab, pretend map): Party tab showed the open hero; ticking name, status and one ability on a monster showed exactly those on the player's Combat tab.
Gate (user, in Owlbear): GM ticks reveals and the player window shows them (and nothing else); ending the fight clears them; the Party tab lists the player's hero and updates when they take damage.

## Deferred until stable
- Update check: drop the 5-minute repeat in src/ui/UpdateBanner.tsx (CHECK_EVERY_MS) and check only when the panel opens. User decision 2026-11-27; do it in Phase 6 polish or when the user calls a version stable.

### Roll window fixes, v0.6.1 (2026-11-29)
- Set-the-Primary-Die abilities (Vicious Opportunist, Tenacious Fighter, Feinting Attack) are chosen before rolling, with a value (default: max, a crit). They apply only when the roll qualifies (a hit; a miss for Feinting Attack, new `primaryOn` content field) and only then use up the 1/turn. The after-the-roll Apply box is gone.
- New "Primary Die −/+" in attack roll windows: added after rolling, kept between 1 and max; 1 misses, max crits (Hexbinder 3.0 PDF 3 "Changing Dice"). For a Futuresight Die (same page), Sunder Armor +2 (The Cheat 3.0 PDF 4), Barrier of Wind −3 (Core 3.2 PDF 25).
- 3D tray: a crit's extra dice (crit die, Vicious, Sneak Attack…) now go in one follow-up throw instead of one throw per die. New "Faster crits" tick box rolls those extra dice instantly in the app instead.
- Gate (user, in Owlbear with Dice+): tick Vicious Opportunist before a Dagger roll and check a hit becomes a crit with one follow-up throw; check a 1 still misses and the use isn't spent; try Primary Die +2 on a roll; try Faster crits.

### Audit fixes, v0.7.0 (2026-11-29)
Seven read-only checkers (sheet, Cheat+Shepherd, Hexbinder+Zephyr, GM tools, monsters, dice roller, browser click-through), then fixes (two helpers took the monster and GM-tool files).
- Saving: a second window or an old tab can't overwrite newer data (revision check before every write; the stale window's version becomes a "before-other-window" snapshot and the newer copy is shown; windows re-read storage on focus). Failed saves retry (2 s doubling to 30 s). Snapshot before "Undo last level". A restored snapshot gets a new revision and clears Undo. Repeat migration snapshots stopped. Campaign: writes recover after a failure with a banner; an unreadable campaign is kept in `campaign:unreadable` (3 copies) and never overwritten; `campaign:writtenBy` records the schema/app version, and data from a newer version isn't touched.
- In-app "Are you sure?" dialog (src/ui/Confirm.tsx) replaces every window.confirm (it may be blocked in the Owlbear iframe).
- Rules: Safe Rest doesn't revive the dead; Wounds stop at max; ancestry languages need INT ≥ 0 (`languagesNeedInt`); level-up refills Safe-Rest resources (mana); weapon Load costs actions; blades = daggers and swords (RQ-008 table ruling); AoE class actions and spells can't miss or crit (Noxious Cloud); level-up picks no longer on offer are flagged.
- Class abilities: Cunning Strike (+2×INT on crit, was NaN), Hex +LVL (toggle, automatic on a crit), Blightwielder's Touch only on Hex, Tenacious Fighter damage only with it, Deathbringer's Touch crits on 1, Spirit Harm/Mend scale (High Levels, Twilight Sage), cantrip High Levels and "+N damage" upcasts, Diminution in the Cast row, spell limits (Frogify), Reactive Force, Blur, Windborne (+1 action), Conduit of Death, Shield of Light free Mend, Volatile Toxins and Odds Maker 2/encounter, Hand of Fate's extra die, Life Bloom spends a Hit Die, potions can be drunk. New effect types: `limitChange`, `resourceChange.addRecover`; roll option fields `action`, `autoOnCrit`, `onlyWith`.
- Dice: only options that applied are used up; out of combat 1/turn and 1/round don't count; table rolls (Low Blow) roll as plain dice; adjacent-enemy disadvantage for any Range attack; advantage on mixed dice compares only Primary-type dice; d66 plain rolls read tens/ones; a tray failure after the first throw keeps the thrown dice; heal breakdowns show the formula.
- GM tools: GM-only monster rolls aren't broadcast; data from other clients is validated (src/platform/validate.ts); shared heroes are withdrawn when leaving the sheet and show their age; the GM's own hero isn't offered; reveal boards always fit their budget; legendary HP rescales when heroes join/leave; monsters with no HP count damage (stored as negative hp); older campaign files are flagged; ability names keep their "S".
- Monsters: cones/lines are areas; "save to Interpose" no longer makes an attack plain; repeats like "(2x, Reach 2)"; on-death bursts and non-damage dice are plain; d44/d66/d88 read tens/ones with advantage; minion die sizes no longer get buttons; "miss on 8"-style rules show as reminders. Private data fixed: Oathsworn/Zephyr level 4, Ettin/Oni Last Stand, Cricket & Hamshake and Kelebek & Poppy HP, Mist Wyrm, Iron Legion.
- Small UI: per-hero remembered tab (new heroes open on Combat), copy-as-text feedback, snapshot rows show the level, no leftover dev text, wizard skill totals include background, free languages can't be picked twice, steady +/− buttons, Faster crits only on attacks.
- Open rules questions added: RQ-035 (Soothsayer Savant), RQ-036 (Rampant Blooms).
- Gate (user, in Owlbear): End combat / Safe Rest / End fight ask in-app and work; open the same hero in two windows, change it in both, and check the notice and snapshot; a GM-only monster roll doesn't show in a player window; a Hexbinder Dagger crit; Hex with "+LVL"; Noxious Cloud never misses; drink a potion.

### Leaner roll window, v0.7.1 (2026-11-29)
User request: the roll window had too much text (a level 1 Cheat had to scroll to Roll). Now it shows only Advantage, class bonuses (name and badge or checkbox), the Primary Die box, and one row with Roll, Cancel, Show to and "3D dice". Removed: rules and flavour notes, the costs line, the adjacent-enemy checkbox, the Primary Die example text, Faster crits (crits always throw again in the tray), and the "Roll anyway" step when you're out of actions (it just rolls; costs never go below 0). Rushed Attack disadvantage now starts in the Advantage counter instead of being a note.
- Gate (user, in Owlbear): open a Cheat's Dagger roll; Roll is visible without scrolling; with 0 actions left, Roll rolls at once.
- v0.7.2: "by hand" reminders (That Was Just a Practice Roll) moved from before the roll to the result ("By hand: …"); the bonus list before rolling shows only automatic and tick-box bonuses. Checked in the browser at the Owlbear popover size (400×600): all 90 roll windows on the four test heroes (Cheat, Hexbinder, Shepherd, Zephyr) open, and Roll is visible without scrolling (tallest 261 px). A level-20 Cheat would have at most about 7 bonus lines (about 450 px).
- v0.7.3 (user request): limits never block. A used-up bonus can still be ticked; a used-up automatic bonus (Sneak Attack) becomes an unticked box instead of applying by itself. Each limited bonus or ability shows a bold "Uses (x/y)", red when used up, and counts can go past the max. Taking a used reaction no longer asks "Use it anyway?". (Out of actions, mana etc. already didn't block since v0.7.1.) Tests: two new ones in tests/rolls.test.ts.
- v0.7.4 (user request): the Combat tab's ability, attack and spell rows show the same bold "Uses (x/y)" (red when used up), including roll bonuses like Sneak Attack and Vicious Opportunist. A feature with several limits shows its first in the row and all of them by name when opened. Checked at 400×600 on all four test heroes: no row runs off the edge.
- v0.7.5 (user request: counters for all four classes): 13 apply-by-hand abilities whose limit was only in their text now have a Use button that counts uses and shows "Uses (x/y)": Doomed, Renewed Vision, Siphon Essence, Sigil of Root, Soul Reaper, Merciful Healing (free Spirit action while Dying), Quench the Blaze, Revitalizing Blessing, Share My Pain, Cleaving Gale (Wound for a crit), Exploding Soul (suffer a Wound), Chain Reaction, Kinetic Barrage. Hexcaster makes Doomed 2/encounter (limitChange). Abilities kept off the Combat tab (Consult the BONES) get Use buttons and counters in a new "Other abilities" list on the Character tab. Iron Body stays by hand (its 2/round is Tempered's, which isn't counted). New test tests/usesShown.test.ts levels every class to 20 once per subclass and checks that every limited ability shows a counter.
- v0.7.6 (user request): the Character tab's Features list is a player reference, not a record of levelling. Class and subclass features the leveler fully handles are left out (stat increases, "choose a 2nd X" where the pick is listed under Chosen Abilities, "gain your subclass feature", spell tiers and the mana pool, upgrades that only change a number shown elsewhere such as Sneak Attack (2)); replaced features are left out too. Rule: `isBookkeeping` in src/rules/combat.ts, tested in tests/rules/featureList.test.ts. Anything partly or fully by hand stays. The "Other abilities" list is gone: Consult the BONES has its Use button and "Uses (x/1)" on its own row in Class Features. (Nimble has no ritual-spell rule, so there's no "Ritual spells" section; Core Rules 3.2 never uses the word.)
