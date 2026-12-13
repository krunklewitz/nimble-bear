# Layout inventory: every feature in Nimble Bear Lab v0.9.43

Step 1 of docs/LAYOUT_BRIEF.md (2026-12-12). A checklist of everything a player or the GM can see or do today,
read from the code (file:line after each item) and spot-checked against the running app. The redesign may move
anything, but at the end every box must be ticked with where the feature now lives.

910 items: Part 1 start screens, wizards and rolls (316), Part 2 the character sheet (274), Part 3 GM tools (320).
A few things are listed in two parts where they meet (the players' Creatures card, the roll log); tick both.

Line numbers are as of v0.9.43 and will drift; the labels in quotes are what to search for.

---

# Part 1: Start screens, wizards, roll windows and what others see

## App shell: banners, routing, footer (`src/ui/App.tsx`, `src/main.tsx`)

- [ ] "Loading…" status text (role=status) until the platform is ready (App.tsx:62)
- [ ] First run opens the Welcome screen; later runs open the last open character's sheet, or the Main menu if none is open (App.tsx:52-53)
- [ ] Remembered: welcome seen, localStorage `nimble-bear-lab:welcome-seen`; if storage is blocked the welcome simply shows again (App.tsx:31-47)
- [ ] Remembered: the open (active) character, so the app reopens on its sheet (App.tsx:52, 66, 70)
- [ ] Opening a character makes it the active one; going back to the list clears it (App.tsx:65-72)
- [ ] Screens routed here: welcome, list (Main menu), sheet, create, levelup, import, snapshots, about, check, gm (App.tsx:19-29)
- [ ] Update banner sits above everything on every screen, including Welcome (App.tsx:78)
- [ ] Footer on every screen except Welcome (App.tsx:136)
- [ ] Footer "Lab" badge with hover tooltip "Nimble Bear Lab: test version with UI experiments. It keeps its own saved data, separate from Nimble Bear." (App.tsx:138)
- [ ] Footer text "Free, unofficial fan tool." (App.tsx:139)
- [ ] Footer link "About & license" opens About (App.tsx:140-142)
- [ ] Snapshots "← Back" returns to wherever it was opened from (Main menu or the sheet) (App.tsx:106, 114, 128)
- [ ] After a snapshot restore the restored character's sheet opens (App.tsx:129)
- [ ] About "← Back" goes to the open sheet, or the Main menu if none (App.tsx:132)
- [ ] Storage check "← Back" returns to About (App.tsx:133)
- [ ] GM tools "back" returns to the Main menu (App.tsx:134)
- [ ] Level-up finish or cancel returns to that character's sheet (App.tsx:120)
- [ ] Wizard finish opens the new hero's sheet; wizard cancel returns to the Main menu (App.tsx:118)
- [ ] Import finish opens the loaded character, or returns to the Main menu when the local copy was kept; cancel returns to the Main menu (App.tsx:123)
- [ ] All "Are you sure?" questions use the in-app Confirm dialog (provider wraps the whole app) (main.tsx:17)
- Only when the browser can't store data (IndexedDB failed)
  - [ ] Red banner (role=alert): "This browser won't let Nimble Bear store data (<reason>). Changes last only until you close it. Save your character file often." (App.tsx:79-83)
- Only when the library has a notice (the character was changed in another window)
  - [ ] Banner (role=status): "<name> was changed in another window, so that newer copy is shown. This window's last changes were kept as a snapshot (More → Snapshots)." (App.tsx:84-91, src/app/library.ts:216)
  - [ ] "OK" mini button dismisses the notice (App.tsx:87-89)
- Only when the open character has unsaved changes (inside Owlbear)
  - [ ] "!" badge on the extension's Owlbear toolbar icon, amber background; removed once saved (App.tsx:55-60, src/platform/owlbear.ts:110-117)

## Update banner (`src/ui/UpdateBanner.tsx`)

- [ ] Checks the deployed version at start and every 5 minutes (UpdateBanner.tsx:4, 10-22)
- [ ] Shows nothing when up to date, offline, or the version can't be read (UpdateBanner.tsx:24, src/platform/updates.ts:18-29)
- Only when a newer version is deployed
  - [ ] Text (role=status): "Nimble Bear <latest> is available (you have <version>)." (UpdateBanner.tsx:26-29)
  - [ ] "Update now" primary button reloads the app at the new version (data is kept) (UpdateBanner.tsx:30-32)

## Welcome (`src/ui/Welcome.tsx`, `src/ui/legalText.ts`)

- [ ] Heading "Welcome to Nimble Bear" (Welcome.tsx:6)
- [ ] Highlighted notice (role=note): "This app is free to use for anyone who already owns the content, is trying the system out, or cannot afford to buy it right now. If you enjoy Nimble and are able, please support the game by purchasing the official content at nimbleRPG.com." (Welcome.tsx:7-9, legalText.ts:7-8)
- [ ] Link "Visit nimbleRPG.com" opens https://nimbleRPG.com in a new tab (Welcome.tsx:11-13)
- [ ] Small text: "Nimble Bear is an unofficial fan tool. It is not made, approved or endorsed by Nimble Co. or Owlbear Rodeo." (Welcome.tsx:15, legalText.ts:12-13)
- [ ] Small text: "Nimble Bear is an independent product published under the Nimble 3rd Party Creator License. Nimble © Nimble Co." (Welcome.tsx:16, legalText.ts:10)
- [ ] "Continue" primary button, focused on open so Enter continues; marks the welcome as seen (Welcome.tsx:17-19)
- [ ] No footer on this screen (App.tsx:136)

## Main menu / character list (`src/ui/CharacterList.tsx`)

- [ ] Heading "Main menu" (CharacterList.tsx:35)
- [ ] Section heading "Characters" (CharacterList.tsx:37)
- [ ] One row per character, a single button that opens its sheet: name, "Level N", status badge (CharacterList.tsx:46-50)
- [ ] Status badge "Saved <time ago>" (green): "just now", "N min ago", "N h ago", "N days ago", a date after 14 days, or "never" (CharacterList.tsx:21, src/ui/format.ts:3-14)
- [ ] "+ New hero" primary wide button opens the creation wizard (CharacterList.tsx:66-68)
- [ ] "Load character file" button opens a file picker (.json only) and goes to the import check (CharacterList.tsx:71-73, 78-88)
- [ ] The same file can be picked twice in a row (the picker is reset after each pick) (CharacterList.tsx:85)
- [ ] "Paste character file" button shows or hides the paste panel (CharacterList.tsx:74-76)
- [ ] Link "Snapshots and deleted characters" opens Snapshots for all characters (CharacterList.tsx:116-118)
- [ ] Section heading "Settings" with the colour scheme picker (CharacterList.tsx:131-134)
- Only when there are no characters
  - [ ] Empty text: "No characters on this computer yet. Make a new hero, or load a character file." (CharacterList.tsx:39-40)
- Only when a character has unsaved changes
  - [ ] Status badge "Unsaved changes" (amber) instead of "Saved …" (CharacterList.tsx:20)
- Only when a stored character can't be opened (broken record)
  - [ ] Row is not clickable; shows the name, a red "Can't open" badge and the error text (CharacterList.tsx:19, 52-55)
  - [ ] "Download raw backup" button downloads "<name>-raw-backup.json" (CharacterList.tsx:56-58)
- Only when the paste panel is open
  - [ ] Text area labelled "Paste the character file text here" (CharacterList.tsx:92-95)
  - [ ] "Paste from clipboard" button fills the text area from the clipboard (CharacterList.tsx:97-106)
  - [ ] "Load pasted text" primary button, disabled while the text area is empty; goes to the import check (CharacterList.tsx:107-109)
  - [ ] Message when the clipboard can't be read (role=status): "Couldn't read the clipboard; paste with Ctrl+V instead." (CharacterList.tsx:102, 111)
- Only for the GM (or in a normal browser tab outside Owlbear)
  - [ ] Section heading "GM Tools" (CharacterList.tsx:122-124, App.tsx:107)
  - [ ] Wide button "GM tools: encounters, combat tracker, monsters and campaign" opens the GM tools (CharacterList.tsx:125-127)

## Settings: colour scheme picker (`src/ui/SchemePicker.tsx`, `src/ui/prefs.ts`, `src/ui/PlatformContext.tsx`)

- [ ] Group label "Colour scheme (this computer only)" (SchemePicker.tsx:9)
- [ ] Radio "Owlbear" with text "Follows Owlbear's light or dark theme" and an Owlbear swatch (SchemePicker.tsx:11-18, prefs.ts:44)
- [ ] Radio "Frost" with text "Icy blues on snow white, for a blizzard" and a four-colour swatch (prefs.ts:45-50)
- [ ] Radio "Parchment" with text "Brown ink and deep red on old paper" and a four-colour swatch (prefs.ts:51-56)
- [ ] Each swatch shows background, paper, primary and text colours; hidden from screen readers (SchemePicker.tsx:13-15)
- [ ] The chosen option is highlighted as selected (SchemePicker.tsx:11)
- [ ] Picking a scheme recolours the whole app at once (PlatformContext.tsx:33-41)
- [ ] With "Owlbear", the app follows Owlbear's theme live when it changes between light and dark (PlatformContext.tsx:52)
- [ ] Parchment also switches the font to a serif (Georgia) (src/ui/rollCard.ts:21)
- [ ] Remembered: scheme in localStorage `nimble-bear-lab:color-scheme`, default Owlbear (prefs.ts:11, 36-40)

## New hero wizard: frame (`src/ui/CreationWizard.tsx`)

- [ ] "Loading…" status while a saved draft is read (CreationWizard.tsx:67)
- [ ] Remembered: the draft (step and every answer) autosaves on each change and resumes next time, stored in the library setting `creationDraft` (CreationWizard.tsx:49-64)
- [ ] The draft is cleared once the hero is created (CreationWizard.tsx:78)
- [ ] Link "← Characters" leaves the wizard (draft kept) (CreationWizard.tsx:85-87)
- [ ] Link "Start over" clears every answer and returns to step 1, with no confirmation (CreationWizard.tsx:88-96)
- [ ] Heading "New hero: <step title>"; titles are Class, Ancestry, Background, Stats, Skills, Languages, Equipment, Name & review (CreationWizard.tsx:12-21, 98)
- [ ] Step list (aria-label "Steps") of 8 numbered buttons 1-8; any step can be opened at any time (CreationWizard.tsx:99-107)
- [ ] The current step button is highlighted (aria-current); earlier steps with no problems are marked done (CreationWizard.tsx:102)
- [ ] Problem list for the current step under its content (steps 1-7) (CreationWizard.tsx:118-124)
- [ ] "Back" button, disabled on step 1 (CreationWizard.tsx:126-128)
- [ ] "Next" primary button on steps 1-7, disabled while the current step has problems (CreationWizard.tsx:130-132)
- [ ] "Create hero" primary button on the last step, disabled while any step has problems; adds the hero and opens its sheet (CreationWizard.tsx:134-136, 75-80)
- [ ] Problem messages: "Choose a class.", "Choose an ancestry.", "Choose a background.", "<Background> needs <STAT> <n> or lower at character creation.", "Spend exactly 4 skill points (<n> spent).", "You can learn <n> extra language(s).", "Give your hero a name.", stat-assignment messages, and the prompt of any unanswered ancestry or background choice (src/rules/build.ts:98-121)

## New hero wizard: step 1 Class (`src/ui/CreationWizard.tsx`)

- [ ] Intro: "This shapes your hero the most. Only classes from the books provided are offered." (CreationWizard.tsx:152)
- [ ] One large radio option per available class, selected one highlighted (CreationWizard.tsx:153-161)
- [ ] Each class shows its name, "Key Stats … · Hit Die … · Starting HP … · Saves <stat>▲ <stat>▼" (CreationWizard.tsx:163-166)
- [ ] Each class shows "Armor: … · Weapons: …" (CreationWizard.tsx:167-169)
- [ ] Each class shows a source tag "<Book> p.<page>" (plus " · unverified" when the data is unverified) (CreationWizard.tsx:170, src/ui/common.tsx:3-11)
- [ ] Picking a different class clears the stat array, stat assignment and resets equipment to class gear (CreationWizard.tsx:160)
- Only when a class is picked
  - [ ] Panel "Level 1 features" with a card per feature: name, text, source tag (CreationWizard.tsx:174, 179-192, common.tsx:13-24)

## New hero wizard: step 2 Ancestry (`src/ui/CreationWizard.tsx`)

- [ ] Intro: "Uncommon and exotic ancestries depend on your setting: check with your GM." (CreationWizard.tsx:240)
- [ ] Three collapsible groups: "Common ancestries", "Uncommon ancestries", "Exotic ancestries" (CreationWizard.tsx:241-243)
- [ ] Common is open by default; the group holding the chosen ancestry is also open (CreationWizard.tsx:242)
- [ ] One radio option per ancestry: name, sizes "(Small or Medium)", and each trait's name and text (CreationWizard.tsx:247-256)
- [ ] Picking a different ancestry clears its choices (CreationWizard.tsx:248)
- Only when an ancestry is picked
  - [ ] Panel with the ancestry name, description and a feature card per trait (CreationWizard.tsx:261-267)
  - [ ] A picker for each choice the ancestry needs (size, save, spell, listed options, stat, or free text) (CreationWizard.tsx:268, 201-232)
  - [ ] Choices of a save "from disadvantaged" are not shown (there is only one answer) (CreationWizard.tsx:226)

## New hero wizard: step 3 Background (`src/ui/CreationWizard.tsx`)

- [ ] Intro: "Backgrounds marked “Req.” need that stat at 0 or lower; you'll set stats next." (CreationWizard.tsx:280)
- [ ] One radio option per background: name and its feature text (CreationWizard.tsx:281-289)
- [ ] Badge "Req. <STAT> ≤ <n>" on backgrounds with a stat requirement (CreationWizard.tsx:286)
- [ ] Picking a different background clears its choices (CreationWizard.tsx:283)
- Only when a background is picked
  - [ ] Panel with the background name, a feature card per feature, and a picker for each choice (CreationWizard.tsx:291-298)

## New hero wizard: step 4 Stats (`src/ui/CreationWizard.tsx`)

- [ ] Intro: "Pick an array (Core Rules p.20). The highest values go in your Key Stats (<A> and <B>); you can swap values between Key Stats or between the other two." (CreationWizard.tsx:318-320)
- [ ] One radio option per stat array: name and its values, signed (CreationWizard.tsx:321-328)
- [ ] Picking an array places the highest values in the Key Stats automatically (CreationWizard.tsx:309-314, 323)
- Only when no class is picked
  - [ ] Text "Choose a class first." replaces the step (CreationWizard.tsx:308)
- Only when an array is picked
  - [ ] Table with a row per stat: name, green "Key" badge on Key Stats, signed value (CreationWizard.tsx:330-337)
  - [ ] "Swap with <STAT>" buttons: Key Stats swap with each other, the other two with each other; hidden when both values are equal (CreationWizard.tsx:339-343)

## New hero wizard: step 5 Skills (`src/ui/CreationWizard.tsx`)

- [ ] Intro: "Each skill starts at its stat. Spend 4 skill points (Core Rules p.56). Points left: <n>" (CreationWizard.tsx:380-382)
- [ ] Table with a row per skill: name, "(STAT)", points spent, bold signed total (CreationWizard.tsx:385-405)
- [ ] "−" button per skill (aria-label "Remove a point from <skill>"), disabled at 0 points (CreationWizard.tsx:394-396)
- [ ] "+" button per skill (aria-label "Add a point to <skill>"), disabled when no points are left (CreationWizard.tsx:398-400)
- [ ] Totals include the stat, the points spent and ancestry bonuses (CreationWizard.tsx:358-372, 387)

## New hero wizard: step 6 Languages (`src/ui/CreationWizard.tsx`)

- [ ] Intro: "Everyone speaks Common. Each point of INT grants another language (Core Rules p.21). You can pick <n>." (CreationWizard.tsx:425-426)
- [ ] One checkbox per language: name and who speaks it; Common and ancestry-given languages are left out (CreationWizard.tsx:429-442)
- [ ] Unticked languages are disabled once all picks are used (CreationWizard.tsx:438)
- Only when the ancestry gives languages
  - [ ] Added to the intro: " Your ancestry already gives: <names>." (CreationWizard.tsx:427)
- Only when the class gives a language at some level
  - [ ] Hint on that language: " · your class gives this at level <n>" (CreationWizard.tsx:443)

## New hero wizard: step 7 Equipment (`src/ui/CreationWizard.tsx`)

- [ ] Intro: "Start with your class's gear, or 50 gp to buy your own (Core Rules p.20)." (CreationWizard.tsx:457)
- [ ] Radio "Class gear" with the class's starting gear text (or "Choose a class first.") (CreationWizard.tsx:458-463)
- [ ] Radio "50 gp" with "Add items later on the Gear tab." (CreationWizard.tsx:464-469)

## New hero wizard: step 8 Name & review (`src/ui/CreationWizard.tsx`)

- [ ] Text field "Hero name", up to 80 characters, focused on open (CreationWizard.tsx:485-488)
- [ ] Panel "Preview": "<Ancestry> <Class>, level 1 · HP … · Defense … · Initiative … · Speed …" (CreationWizard.tsx:501-506)
- [ ] Preview second line: all four stats, "Hit Die …", "Save DC …" (CreationWizard.tsx:507-509)
- [ ] The preview is hidden when the hero can't be worked out yet (CreationWizard.tsx:476-482, 501)
- Only when any step has problems
  - [ ] List of every problem from every step, each with a "Fix" link that jumps to its step (CreationWizard.tsx:489-500)

## Choice picker and feature card, shared by both wizards (`src/ui/common.tsx`)

- [ ] Feature card: bold name, text, optional small note, source tag (common.tsx:13-24)
- [ ] Source tag: "<Book> p.<printed page>", plus " · unverified" when not verified (common.tsx:3-11)
- [ ] Choice group with the prompt as its legend, and "(choose N)" when more than one is needed (common.tsx:47-50)
- [ ] Pick-one choices are radios; pick-several are checkboxes that stop at the limit (common.tsx:42-45, 54)
- [ ] Each option: bold label, optional detail text (for spells, the spell text); selected ones highlighted (common.tsx:52-59)
- [ ] Free-text choices are a text field labelled with the prompt (common.tsx:34-41)
- Only when a choice has no options
  - [ ] "No options available." (common.tsx:51)
  - [ ] Or, for known-schools spell choices: "Nothing left to learn from the schools you know, so there is nothing to pick." (common.tsx:51)

## Check before loading / import (`src/ui/ImportReview.tsx`)

- [ ] Safe loads apply at once with no questions: a new character, a newer file with no local changes, or an identical file, when the checksum matches (ImportReview.tsx:42-64)
- [ ] "Loading…" status while a load is applied (ImportReview.tsx:104)
- Only when the file can't be read
  - [ ] Heading "Couldn't load that file" (ImportReview.tsx:69)
  - [ ] Red banner (role=alert) with the error (ImportReview.tsx:70)
  - [ ] "Nothing on this computer was changed, and your file is untouched." (ImportReview.tsx:71)
  - [ ] "Back" button returns to the Main menu (ImportReview.tsx:72)
- Only when a question is needed (conflict, or the checksum doesn't match)
  - [ ] Heading "Check before loading" (ImportReview.tsx:111)
  - [ ] Small text "File saved <date and time>." when the file has a save time (ImportReview.tsx:141)
  - [ ] Red banner (role=alert) with the error if applying fails (ImportReview.tsx:157)
- Only when the file's checksum doesn't match
  - [ ] Red banner (role=alert): "This file's contents don't match its checksum: it may have been edited by hand or damaged." (ImportReview.tsx:112-116)
- Only when there is a local copy to compare
  - [ ] Compare table, columns "On this computer" and "In the file", rows "Name", "Level", "Health" (HP and Wounds), "Changes made", "Last changed" (ImportReview.tsx:119-135)
  - [ ] Rows that differ are highlighted (ImportReview.tsx:17)
- Only when there is no local copy (new character with a bad checksum)
  - [ ] "Load <name> (level N) anyway?" (ImportReview.tsx:137-139)
- Only when the copies conflict
  - [ ] Reason, then " Choose which copy to keep.": "This computer has changes that aren't in the file." / "The copy on this computer is newer than the file." / "Both copies have changed since they were last the same." (ImportReview.tsx:117, src/rules/persistence/loadDecision.ts:36-40)
  - [ ] Button "Keep this computer's copy" (ImportReview.tsx:146)
  - [ ] Button "Use the file (a snapshot of this computer's copy is kept)" (ImportReview.tsx:147)
  - [ ] Primary button "Keep both (load the file as a copy)" (ImportReview.tsx:148)
- Only when there is no conflict (but a question is still needed)
  - [ ] Primary button "Load it" (ImportReview.tsx:152)
  - [ ] Button "Cancel" returns to the Main menu (ImportReview.tsx:153)
- After a load is applied (result screen)
  - [ ] Heading "Loaded", or "Kept this computer's copy" (ImportReview.tsx:82)
  - [ ] "This computer already has exactly this version of <name>." when the file was identical (ImportReview.tsx:83)
  - [ ] Green banner (role=status): "✓ Restored exactly: the copy stored on this computer matches the file (fingerprint <code>)." (ImportReview.tsx:84-88)
  - [ ] Red banner (role=alert): "The stored copy doesn't match the file. Keep your file safe and report this." (ImportReview.tsx:89-93)
  - [ ] "This file was made by an older version and was upgraded. Save a new character file to keep the upgraded copy." for upgraded files (ImportReview.tsx:94-96)
  - [ ] Primary button "Open character" (opens the sheet), or "Back" when the local copy was kept (ImportReview.tsx:97-99)

## Level-up wizard (`src/ui/LevelUpWizard.tsx`)

- [ ] Link "← Cancel" returns to the sheet with nothing changed (LevelUpWizard.tsx:87-89)
- [ ] Heading "Level up: <name> → level <N>" (LevelUpWizard.tsx:90-92)
- [ ] "The GM may let you level up while Safe Resting (Core Rules p.21). You gain:" (LevelUpWizard.tsx:93)
- [ ] Panel "New features" with a feature card per new feature, or "No new class features this level." (LevelUpWizard.tsx:95-101)
- [ ] Panel "More HP": "Roll your Hit Die (<die>) with advantage, or take the average (+N) (Core Rules p.21)." (LevelUpWizard.tsx:103-107)
- [ ] Button "Roll <die> with advantage"; uses the 3D dice tray when it is on, and the roll is private (not shared, not in the roll log) (LevelUpWizard.tsx:47-51, 109-111)
- [ ] Button "Take +N", shown only when the book gives an average for that die (LevelUpWizard.tsx:112-116)
- [ ] Both HP buttons are disabled once the die has been rolled (no re-roll, no switching to the average) (LevelUpWizard.tsx:109, 113)
- [ ] After a roll: "Rolled <a> and <b>: keep <n>." (LevelUpWizard.tsx:118)
- [ ] Once HP is chosen: "Max HP <old> → <new>. Max Hit Dice <old> → <old+1>." (LevelUpWizard.tsx:119-123)
- [ ] Panel "Skill point": select "Add 1 point to" with "Choose a skill…" and every skill with its signed total (LevelUpWizard.tsx:126-138)
- [ ] Checkbox "Also move 1 point from one skill to another (not from a negative skill)" (LevelUpWizard.tsx:139-142)
- [ ] Problem list above the confirm button; before HP is chosen it reads "Choose how to raise your max HP." (LevelUpWizard.tsx:32, 174-180)
- [ ] Other problem messages: "Choose a skill for your new skill point.", "Choose two different skills to move a point between.", "You can't move a point out of <skill>: it's already negative.", "<STAT> can't go above +N (Core Rules p.6).", "Choose different stats for <prompt>", "Pick again: <prompt> …", and the prompt of any unanswered choice (src/rules/build.ts:171-195)
- [ ] Primary button "Confirm level <N>", disabled while there are problems (LevelUpWizard.tsx:181-183)
- [ ] Confirming takes a snapshot first ("Before levelling up"), then applies the level as one undoable change named "Level up to <N>" (LevelUpWizard.tsx:53-57)
- Only when the move checkbox is ticked
  - [ ] Select (aria-label "Move from") with "From…" and skills at 0 or higher, with totals (LevelUpWizard.tsx:145-152)
  - [ ] Select (aria-label "Move to") with "To…" and every skill (LevelUpWizard.tsx:153-160)
- Only when the level offers choices
  - [ ] Panel "Choices" with a picker per choice (subclass, spells, stats, options) (LevelUpWizard.tsx:165-172)
  - [ ] Subclass options show their tagline and " (story-based)" where it applies; spell options show the spell text (LevelUpWizard.tsx:39-44)
  - [ ] Options update as earlier choices on the same level are made (LevelUpWizard.tsx:34-38)
- After confirming
  - [ ] Heading "Level <N>!" (LevelUpWizard.tsx:62)
  - [ ] "Save your character file now, so this level is safe on any computer." (LevelUpWizard.tsx:63)
  - [ ] Primary button "Save character file" downloads the file, then returns to the sheet (LevelUpWizard.tsx:65-76)
  - [ ] Button "Later" returns to the sheet (LevelUpWizard.tsx:77-79)
- Only when something is wrong
  - [ ] "Character not found." (LevelUpWizard.tsx:24)
  - [ ] "This hero can't level up further yet." (LevelUpWizard.tsx:27)

## Snapshots (`src/ui/Snapshots.tsx`, `src/ui/format.ts`)

- [ ] Link "← Back" (Snapshots.tsx:43-45)
- [ ] Heading "Snapshots" (Snapshots.tsx:46)
- [ ] Intro: "Nimble Bear keeps a copy before loading a file, restoring, deleting, levelling up, or an app update. Restoring also keeps a snapshot of the current copy first." (Snapshots.tsx:47-49)
- [ ] Opened from the Main menu it lists every character's snapshots, including deleted characters; opened from a sheet, only that character's (Snapshots.tsx:7-8, 27)
- [ ] "Loading…" status while the list is read (Snapshots.tsx:50)
- [ ] Empty state "No snapshots yet." (Snapshots.tsx:51)
- [ ] One panel per snapshot: character name, reason, date and time, and " · level N" when it can be read (Snapshots.tsx:56-61)
- [ ] Reasons shown: "Before loading a file", "Before restoring a snapshot", "Before an app update changed the format", "Before deleting", "Before levelling up", "Before undoing a level", "This window's version, replaced by a newer one from another window" (format.ts:18-26)
- [ ] "Restore" button per snapshot starts an inline confirmation (Snapshots.tsx:73-75)
- [ ] Inline confirmation: "Replace the current copy with this snapshot?" with primary "Restore" and link "Cancel"; only one snapshot is in confirmation at a time (Snapshots.tsx:62-71)
- [ ] Restoring opens the restored character's sheet (Snapshots.tsx:35-39)
- Only when the snapshot's character has been deleted
  - [ ] Red "Deleted" badge beside the name (Snapshots.tsx:57)
  - [ ] The button reads "Bring back" instead of "Restore" (Snapshots.tsx:74)
- Only when a restore fails
  - [ ] Red banner (role=alert) with the error, e.g. "Snapshot not found." (Snapshots.tsx:81, src/app/library.ts:504)

## About (`src/ui/About.tsx`, `src/ui/legalText.ts`)

- [ ] Link "← Back" (About.tsx:6-8)
- [ ] Heading "About" (About.tsx:9)
- [ ] Highlighted free-app notice (role=note), same text as on Welcome (About.tsx:10-12)
- [ ] Link "Buy Nimble at nimbleRPG.com" opens https://nimbleRPG.com in a new tab (About.tsx:14-16)
- [ ] Attribution: "Nimble Bear is an independent product published under the Nimble 3rd Party Creator License. Nimble © Nimble Co." (About.tsx:18)
- [ ] Unofficial notice: "Nimble Bear is an unofficial fan tool. It is not made, approved or endorsed by Nimble Co. or Owlbear Rodeo." (About.tsx:19)
- [ ] SRD 5.1 / Creative Commons notice in small text (About.tsx:20, legalText.ts:16-17)
- [ ] "Version <version>" (About.tsx:21)
- [ ] Link "Storage check (diagnostics)" opens the Storage check (About.tsx:23-25)

## Storage check (`src/ui/StorageCheck.tsx`, `src/platform/capabilities.ts`)

- [ ] Link "← Back" (to About) (StorageCheck.tsx:66-68)
- [ ] Heading "Storage check" (StorageCheck.tsx:69)
- [ ] "Running in: inside Owlbear" or "normal browser tab", then "Click each test button below, then copy the results for the developer." (StorageCheck.tsx:52, 70-72)
- [ ] Automatic checks run on open and list their results (StorageCheck.tsx:28-36)
- [ ] Automatic results: "IndexedDB write and read", "IndexedDB kept data from an earlier visit", "Persistent storage (browser won't auto-clear)", "Storage quota" (usage of quota), "localStorage", "Running inside an iframe", "Secure context (HTTPS)", "File System Access API (save dialog)", "Iframe permissions" (capabilities.ts:41-148)
- [ ] Button "Test download" starts a test download of nimble-bear-test.json (StorageCheck.tsx:75, capabilities.ts:168-181)
- [ ] Button "Test open file" opens a file picker (.json) and reports what was read (StorageCheck.tsx:76, 82-92)
- [ ] Button "Test save dialog" tries the browser save dialog (StorageCheck.tsx:77)
- [ ] Button "Test copy" writes test text to the clipboard (StorageCheck.tsx:78)
- [ ] Button "Test paste" reads the clipboard (StorageCheck.tsx:79)
- [ ] Button "Test pop-out" opens the app in a new window or tab (StorageCheck.tsx:80)
- [ ] Results list (aria-live polite): status word "Works" / "Failed" / "Info" / "Confirm", label and detail per result; running a test again replaces its row (StorageCheck.tsx:15-20, 38-45, 94-99)
- [ ] Primary button "Copy results" copies the results as text (StorageCheck.tsx:110-112)
- [ ] Message after copying (role=status): "Results copied." or "Couldn't copy; select the text below instead." (StorageCheck.tsx:54-62, 113)
- [ ] Read-only text area (aria-label "Results as text") with the results, for copying by hand (StorageCheck.tsx:114)
- Only when a result needs the user to confirm (download, pop-out)
  - [ ] "Yes" and "No" buttons; the result becomes "Works" with "Confirmed by you." or "Failed" with "You reported it didn't work." (StorageCheck.tsx:47-50, 100-105)

## Confirm dialog, used for every "are you sure?" (`src/ui/Confirm.tsx`)

- [ ] Modal dialog over a dimmed backdrop (role=alertdialog, aria-modal, aria-label "Please confirm") showing the question (Confirm.tsx:51-62)
- [ ] Primary yes button, default label "Yes"; callers can set their own label (Confirm.tsx:64-66)
- [ ] No button, default label "Cancel"; callers can set their own label (Confirm.tsx:67-69)
- [ ] The yes button is focused on open, so Enter or Space confirms (Confirm.tsx:43-45)
- [ ] Escape answers no (while focus is inside the dialog) (Confirm.tsx:58-60)
- [ ] Clicking the backdrop answers no; clicking inside the dialog does not close it (Confirm.tsx:51, 57)
- [ ] A new question while one is open answers the old one "no" and replaces it (Confirm.tsx:29-33)

## Creatures the GM has shown, players' panel on the sheet's Play tab (`src/ui/RevealedCreatures.tsx`)

- [ ] Hidden completely when the GM has shown no creatures (RevealedCreatures.tsx:12)
- [ ] Not shown on read-only sheets (src/ui/sheet/PlayTab.tsx:465)
- [ ] Card (aria-label "Creatures the GM has shown") that updates live as the GM reveals things (RevealedCreatures.tsx:11, 14)
- [ ] Collapsible, open by default; summary "Creatures" and "round <N>" (RevealedCreatures.tsx:15-18)
- [ ] One row per creature with its name (RevealedCreatures.tsx:20-23)
- [ ] Status badge when the GM shares it: red for "Defeated", green for "Unhurt" or "Standing", amber for anything else (RevealedCreatures.tsx:24)
- [ ] Conditions as a comma-separated line, when shared (RevealedCreatures.tsx:26)
- [ ] Each revealed ability: bold name and its text, when shared (RevealedCreatures.tsx:27-32)
- Only when the data was cut to fit Owlbear's room storage
  - [ ] "Some details were shortened to fit Owlbear's room storage", plus ", and N more creature(s) isn't/aren't listed" when some are left out (RevealedCreatures.tsx:36-40)

## Heroes sent to the GM, behind the scenes (`src/ui/HeroCopiesContext.tsx`)

- [ ] The GM's copy of the app (or a normal browser tab) receives heroes players send even while the GM tools are closed, and keeps them on this device (HeroCopiesContext.tsx:22-39)
- [ ] The GM's app can ask players' apps to send their open heroes, at most once every 15 seconds (HeroCopiesContext.tsx:16, 41-46)
- [ ] The GM's hero list combines sent copies with heroes in this computer's own character list (HeroCopiesContext.tsx:56-62)

## Roll dialog (`src/ui/RollDialog.tsx`)

- [ ] Modal dialog over a dimmed backdrop (role=dialog, aria-modal, aria-label "Roll <label>") (RollDialog.tsx:126-127)
- [ ] Clicking the backdrop closes it at any stage; clicking inside does not (RollDialog.tsx:126-127)
- [ ] No Escape or Enter key handling in this dialog (RollDialog.tsx:126-127)
- [ ] Heading: the roll's label (RollDialog.tsx:128-131)
- [ ] "Advantage" row: "−" (aria-label "Less advantage"), counter, "+" (aria-label "More advantage"); no upper or lower limit (RollDialog.tsx:146-155)
- [ ] Advantage counter reads "none", "+N" or "−N (disadvantage)"; changes are announced (aria-live polite) (RollDialog.tsx:151)
- [ ] Advantage starts at what the rules give (e.g. an advantaged save) minus any rushed-attack penalty (RollDialog.tsx:59-60)
- [ ] "Roll" primary button; reads "Rolling…" and is disabled while dice are thrown (RollDialog.tsx:188-190)
- [ ] "Cancel" button closes without rolling or paying (RollDialog.tsx:191-193)
- [ ] Select "Show to" (labelled on its own row): "Everyone", "GM only", "Only me" (RollDialog.tsx:197-204)
- [ ] "Show to" always starts at "Everyone"; it is deliberately not remembered (RollDialog.tsx:62-64)
- [ ] Rolling pays the action's costs (actions, mana, resource, limited uses), marks used options, and for initiative starts combat, all as one undoable change (RollDialog.tsx:99-117)
- [ ] 1/turn and 1/round option limits are not counted out of combat; 1/turn limits are not counted off-turn (RollDialog.tsx:109-112)
- [ ] The roll is added to the roll log, sent to the table per "Show to", and announced to screen readers (RollDialog.tsx:86-91)
- Only when the action has limited uses
  - [ ] "Uses (used/max)" in bold beside the heading, red once used up; never blocks rolling (RollDialog.tsx:130, src/ui/common.tsx:67-70)
- Only when there is nothing to roll (a plain action with no dice)
  - [ ] "Use" primary button pays the cost and closes (RollDialog.tsx:79-84, 133-137)
  - [ ] "Cancel" button (RollDialog.tsx:138-140)
- Only when the hero has options that apply to this roll
  - [ ] Checkbox per optional (toggle) option, with its label (RollDialog.tsx:156-161, 164)
  - [ ] Green badge "auto" or "on crit" for options that apply by themselves (RollDialog.tsx:162-163)
  - [ ] "Uses (used/max)" beside options with limited uses (RollDialog.tsx:165)
- Only for attacks with a Primary Die
  - [ ] "Primary Die" row: "−" (aria-label "Lower the Primary Die by 1 more"), counter starting "+0", "+" (aria-label "Raise the Primary Die by 1 more"); counter announced (aria-live polite) (RollDialog.tsx:175-186)
  - [ ] Number field "Set the Primary Die to" (1 to the die's size), shown only while a set-the-die option is ticked (RollDialog.tsx:169-174)
- Only when a 3D dice tray (Dice+) is in the room
  - [ ] Checkbox "3D dice" with tooltip "Throw the dice in <tray name>" (src/ui/DiceTray.tsx:94-101, RollDialog.tsx:194)
- Only when "Show to" is not Everyone
  - [ ] Warning under the select: "Only you and the GM will see this roll." (GM only) (RollDialog.tsx:36, 205)
  - [ ] Warning under the select: "Only you will see this roll. The GM won't." (Only me) (RollDialog.tsx:37, 205)
- After rolling (result view replaces the controls)
  - [ ] The dice shown tumbling, then landing (RollDialog.tsx:211)
  - [ ] Big total that pops in as the dice land; styled as crit or miss (RollDialog.tsx:212-215, src/ui/DiceRoll.tsx:64-65)
  - [ ] Suffix on the total: " · miss", " · natural 20" (d20 rolls) or " · crit!" (damage rolls) (RollDialog.tsx:214)
  - [ ] List of detail lines explaining the roll (RollDialog.tsx:216-220)
  - [ ] "Not included in this roll: <reminder options>" with their uses, for choices made after seeing the roll (rerolls) (RollDialog.tsx:122-123, 221-232)
  - [ ] "Done" primary button closes (RollDialog.tsx:233-235)
- Only when the roll can't be shared
  - [ ] Owlbear warning notification: "This roll couldn't be shared with the table." (RollDialog.tsx:89)

## Action cost text helper, shown where actions are listed (`src/ui/RollDialog.tsx`)

- [ ] Cost in words joined by " · ": "N action(s)", "N mana", "<Resource>: N (M left)", "X of Y uses left (per <period>)" (RollDialog.tsx:40-52)

## Dice animation in the roll result (`src/ui/DiceRoll.tsx`)

- [ ] 3D dice in the app's own colours where the browser supports WebGL2; flat dice otherwise, or if the 3D dice fail to load (DiceRoll.tsx:23-36, 42-53, 66-67)
- [ ] 3D dice are fetched shortly after the app opens so the first roll doesn't wait (DiceRoll.tsx:38-39)
- [ ] Flat dice tumble through random faces for 450 ms, then land on the real numbers (DiceRoll.tsx:18, 83-97)
- [ ] With the system's reduced-motion setting, dice are shown still, with no tumbling (DiceRoll.tsx:21, 66, 80)
- [ ] Flat dice: shape by size (d4, d6, d8, d10, d12, d20), highest face and 1 highlighted, dice dropped by advantage or disadvantage faded (DiceRoll.tsx:104-106, 118-125)
- [ ] Flat dice: hover tooltip "d<sides>" or "d<sides> (dropped)" (DiceRoll.tsx:106)
- [ ] At most 12 dice are drawn; beyond that "+N more" (DiceRoll.tsx:19, 49-50, 112)
- [ ] The dice are decoration only for screen readers (aria-hidden); the result is announced separately (DiceRoll.tsx:76, 101)

## 3D dice tray (Dice+) rolling (`src/ui/DiceTray.tsx`)

- [ ] Remembered: the "3D dice" switch for hero rolls, localStorage `nimble-bear-lab:3d-dice`, on by default (DiceTray.tsx:9, 43-47, 63-66)
- [ ] Remembered: a separate switch for monster rolls, `nimble-bear-lab:3d-dice-monsters`, off by default (set in the GM tools) (DiceTray.tsx:10-11)
- [ ] When the switch is on and the tray is in the room, dice are thrown in the tray, with the label "<character>: <roll>" and the chosen "Show to" (DiceTray.tsx:68-83, RollDialog.tsx:96)
- [ ] When no tray has ever answered in this room, rolls are made in the app without waiting (DiceTray.tsx:69-70)
- Only when the tray fails
  - [ ] Owlbear warning: "<tray> didn't answer, so this roll was made in Nimble Bear (no 3D dice)." (DiceTray.tsx:76-79)
  - [ ] Owlbear warning: "<tray>: <error>. The dice already thrown were kept; the rest were rolled in Nimble Bear." (DiceTray.tsx:82)
  - [ ] Owlbear warning: "<tray>: <error>. Rolled in Nimble Bear instead." (DiceTray.tsx:85)

## Roll log list, shown on the sheet's Rolls tab and the GM tracker (`src/ui/RollDialog.tsx`, `src/ui/RollContext.tsx`)

- [ ] Empty state: "No rolls yet this session." (RollDialog.tsx:246)
- [ ] One line per roll: bold character name, roll label, bold total; crit and miss rows are styled differently (RollDialog.tsx:249-253)
- [ ] Amber badge "GM only" or "Only me" on rolls that weren't shown to everyone (RollDialog.tsx:253)
- [ ] Each roll expands (click the summary line) to show its detail lines (RollDialog.tsx:255-262)
- [ ] The log holds this device's own rolls and rolls other players share, up to 100 (RollContext.tsx:11-12)
- [ ] Remembered for the browser tab's session: the log survives a reload and reopening the window (sessionStorage `nimble-bear-lab:rolls`), and ends when the tab closes (RollContext.tsx:13-16, src/platform/rollHistory.ts:1-26)
- [ ] GM-only rolls from players appear only in the GM's log; "Only me" rolls are never sent (src/platform/owlbear.ts:119-135)

## Screen reader announcements (`src/ui/announce.ts`)

- [ ] One always-present hidden live region (aria-live polite, role=status) (announce.ts:5-13)
- [ ] Each roll is announced as "<label>: <total>", plus ", crit" or ", miss" (announce.ts:21, RollDialog.tsx:90)
- [ ] The same text twice in a row is still read out (announce.ts:15-17)

## What others see when a roll is shared: roll card over the map (`src/platform/background.ts`, `src/platform/rollCardPage.ts`, `src/platform/rollNotices.ts`, `src/ui/rollCard.ts`)

- [ ] Shared rolls show to everyone in the room even when their Nimble Bear window is closed (background script) (background.ts:1-2, 28-36)
- [ ] The card appears at the bottom middle of the screen, above Owlbear's toolbars, with no paper background (background.ts:18-24)
- [ ] The card shows a big total, then "🎲 <character> · <roll label>" (falls back to the player's name, then "Someone") (rollCard.ts:50-56)
- [ ] Second line: the roll summary (e.g. the dice formula); a trailing "→ <total>" is dropped because the total is already shown big (rollCard.ts:57-62)
- [ ] Tag "CRIT!" or "MISS" in bold capitals after the summary (rollCard.ts:63-69, 30)
- [ ] Tag "(GM ONLY)" on GM-only rolls (rollCard.ts:70-75)
- [ ] Card colours: white with a purple border (normal), light green with a green border (crit), light orange with an orange border (miss); always dark text (rollCard.ts:6-10)
- [ ] The card uses the viewer's own colour scheme font (serif with Parchment) (rollCardPage.ts:10, rollCard.ts:20-21)
- [ ] The card is sized to fit its text, up to 640px wide; long names wrap (rollCardPage.ts:18-22, rollCard.ts:15, 33-38)
- [ ] Clicking the card closes it (pointer cursor); clicks elsewhere on the map don't (rollCardPage.ts:43, background.ts:24)
- [ ] The card has role=status for screen readers (rollCard.ts:46)
- [ ] A card stays up 8 seconds, or at least 2.5 seconds when another roll is waiting; cards show one at a time in order (rollNotices.ts:31-32, 91-109)
- [ ] An empty card (no roll to show) closes itself (rollCardPage.ts:40-41)
- [ ] GM-only rolls show only to the GM; this follows a role change during the session (rollNotices.ts:58-66)
- [ ] "Only me" rolls are never shown to anyone else (rollNotices.ts:66)
- [ ] The GM's own GM-only rolls are never broadcast at all (src/platform/owlbear.ts:121-124)
- Only when more than 3 rolls are waiting, or a card can't open
  - [ ] The roll shows as an Owlbear notification instead: "🎲 <who> · <label>: <summary> · crit!/· miss (GM only)", cut at 240 characters (rollNotices.ts:42-49, 96-98, 111)
  - [ ] Notification colour: success for a crit, warning for a miss, default otherwise (rollNotices.ts:51)

---

# Part 2: The character sheet

## Sheet shell: fallback screens (`src/ui/CharacterSheet.tsx`)

- Only when the character isn't found on this computer
  - [ ] Message "This character isn't on this computer." (CharacterSheet.tsx:135)
  - [ ] Button "Back to characters" returns to the character list (CharacterSheet.tsx:136)
- Only when the character has no class (old Phase 2 test character)
  - [ ] Link "← Characters" back to the list (CharacterSheet.tsx:174)
  - [ ] Hero name as the page heading (CharacterSheet.tsx:177)
  - [ ] Card: "This is a test character from before classes existed (Phase 2), so there's no sheet to show. Make a new hero from the character list." (CharacterSheet.tsx:178)
  - [ ] Red button "Remove from this computer" opens the Remove dialog (CharacterSheet.tsx:179)

## Sheet header, sticky (`src/ui/CharacterSheet.tsx`)

### Top row

- [ ] The whole header (name, vitals, chips, save panel, tabs) stays stuck to the top while scrolling (CharacterSheet.tsx:196)
- [ ] Back button "←" (aria-label "Back to characters") (CharacterSheet.tsx:198)
- [ ] Hero name as the page heading; the sheet region is labelled by it (CharacterSheet.tsx:193, 201)
- [ ] Undo button "↶": undoes the last change; tooltip and aria-label "Undo: <what>" naming the change (CharacterSheet.tsx:204)
- [ ] Undo button is disabled with tooltip "Nothing to undo" when there is nothing to undo (CharacterSheet.tsx:204)
- [ ] Every change on the sheet is undoable and carries a label (e.g. "Spend action", "Mana −1", "Add Dazed") shown in the Undo tooltip (CharacterSheet.tsx:144-145)
- [ ] Save pill: "✓ Saved" (green) or "● Unsaved" (pending colour); click opens/closes the save panel; aria-expanded (CharacterSheet.tsx:207-209)
- [ ] Button "⛺ Rest" opens the Rest dialog (CharacterSheet.tsx:210)
- [ ] One-line hero summary: ancestry · "<Class> <level>" · "Speed N" · "Hit Dice remaining/max die" (CharacterSheet.tsx:214-216)

### Vitals row

- [ ] HP meter button "♡ current/max HP" with a fill bar showing HP percent and a "±" mark; click opens the Change HP dialog; aria-label "HP X of Y. Change HP" (CharacterSheet.tsx:219-232)
- [ ] HP meter small label shows "HP", or "HP +N temp" when there is temp HP (CharacterSheet.tsx:227)
- Only when Bloodied
  - [ ] HP meter gets the "bloodied" colour (CharacterSheet.tsx:221)
- Only when Dying or Dead
  - [ ] HP meter gets the "dying" colour and its label reads "Dying" or "Dead" (CharacterSheet.tsx:221, 227)
- Only in a fight (combat active)
  - [ ] Action pips: at least 3 shown (more if the hero has more actions); group aria-label "N actions left" (CharacterSheet.tsx:235-236)
  - [ ] Click a filled pip: spends actions down to that pip (tooltip/aria "Spend an action") (CharacterSheet.tsx:239-246)
  - [ ] Click an empty pip: gets actions back up to that pip (tooltip "Get an action back", aria "Gain an action") (CharacterSheet.tsx:239-246)
  - [ ] Button "End turn" (on your turn): actions come back, 1/turn and 1/round uses reset, switches to others' turns (CharacterSheet.tsx:255)
  - [ ] Button "Start my turn" (on others' turns): round +1, attack count and 1/turn uses reset (CharacterSheet.tsx:251)

### Chips row

- [ ] Defense chip "🛡 N" (not clickable); tooltip lists what Defense is made of ("Defense: label value, …"); aria-label "Defense N" (CharacterSheet.tsx:264-266)
- [ ] Wounds chip "Wounds current/max" (number in warning colour when above 0); click opens the Wounds dialog; aria-label "Wounds X of Y. Change Wounds" (CharacterSheet.tsx:267-269)
- [ ] One resource chip per class/ancestry resource: "−" button, name, "current/max" (just "current" for uncapped resources, max ≥ 99), "+" button; aria-labels "Spend 1 <name>" / "Add 1 <name>" (CharacterSheet.tsx:270-280)
- [ ] Resource chips by class: Mana (Mage, Hexbinder, Shepherd, one Commander subclass); "Elemental Surge mana" (Mage); "Futuresight Dice" (Hexbinder); "Mend", "Veilwalker's Blessing", "Powerful Healer" (Shepherd); "Momentum", "Bursts of Speed", "Tempered" (Zephyr); "Combat Dice", "Coordinated Strike (Safe Rest uses)" (Commander); "Optimistic" (Gnome), "Draconic Heritage" (Dragonborn) (CharacterSheet.tsx:270; src/data/content/classes/*.json)
- [ ] The Cheat has no resource chips of its own (CharacterSheet.tsx:270)
- [ ] Turn hint text at the end of the row, see "Only in a fight" (CharacterSheet.tsx:190, 286)
- Only when the hero has conditions
  - [ ] One warning chip listing all conditions, comma-separated, with X filled in (e.g. "Empowered 2"); tooltip "Conditions"; not clickable (CharacterSheet.tsx:281-285)
- Only in a fight
  - [ ] Hint "N action(s) left" on your turn (CharacterSheet.tsx:190)
  - [ ] Hint "No actions left: End turn" at 0 actions on your turn (CharacterSheet.tsx:190)
  - [ ] Hint "Others' turns" after ending your turn (CharacterSheet.tsx:190)

### Save panel (opens under the chips from the save pill)

- [ ] Region labelled "Saving" (CharacterSheet.tsx:290)
- [ ] Status text: "Changes since your last file save are only in this browser." or "Saved to a file <time ago>." (CharacterSheet.tsx:292)
- [ ] "Fingerprint <code>" of the current data ("…" while it is worked out) (CharacterSheet.tsx:292)
- [ ] Primary button "Save character file": downloads the file, shows "Saved <file> to your Downloads folder." and an Owlbear notification "Saved <file>" (CharacterSheet.tsx:148-153, 295)
- [ ] Button "End session": ends the session and replaces the panel with the ended message (CharacterSheet.tsx:298)
- [ ] After End session: "Session ended. You can close Owlbear." with " (your latest changes aren't in a file yet)" added when unsaved (CharacterSheet.tsx:306)
- [ ] Message line under the buttons; also shows the result of "Copy as text" from the Hero tab ("Copied the character file as text. This doesn't replace saving a file." / "Couldn't copy to the clipboard."), visible only while this panel is open (CharacterSheet.tsx:303, 341-345)
- Only when unsaved
  - [ ] Note "Ending a session without saving keeps everything in this browser only." (CharacterSheet.tsx:302)

### Tabs

- [ ] Tab bar (tablist "Sheet sections") with six tabs: "Combat", "Abilities", "Skills", "Gear", "Rolls", "Hero" (CharacterSheet.tsx:26-34, 308-314)
- [ ] Current tab is highlighted and has aria-selected (CharacterSheet.tsx:310)
- [ ] The open tab is remembered per hero on this device; a new hero opens on "Combat" (CharacterSheet.tsx:35-44, 123-130)

### Banners (under the header, on every tab)

- [ ] Error banner "Couldn't save to this browser: <reason>. Save your character file now." when browser storage fails (CharacterSheet.tsx:317)
- [ ] One error banner per sheet warning: "Not proficient with <armor>: Defending costs 1 additional action (Core p.32).", "Not proficient with shields.", "Unknown ancestry …", "Unknown background …", "Missing class feature …", "Chosen option … isn't in …" (CharacterSheet.tsx:318-322; src/rules/derive.ts:185-254, 453-454)

### Behind the scenes but visible to others

- [ ] The hero's summary is shared with the GM's party view shortly after each change, and withdrawn on leaving the sheet or deleting the hero (CharacterSheet.tsx:67-92)
- [ ] The whole hero is sent to the GM about 2 seconds after a change and whenever the GM asks (feeds the GM's read-only hero view) (CharacterSheet.tsx:96-121)

### Dialogs opened from the shell

- [ ] Roll window (RollDialog) opens for every Roll/Use/Cast/check/save/initiative button on the tabs (other area) (CharacterSheet.tsx:357)
- [ ] Remove dialog (aria-label "Remove character"): "Remove <name> from this computer? A snapshot is kept, and your saved files aren't touched." (CharacterSheet.tsx:155-158)
- [ ] Remove dialog: red "Remove" button deletes and returns to the list; "Cancel" button; clicking the backdrop cancels (CharacterSheet.tsx:156-166)

## Change HP dialog (`src/ui/sheet/HpPanel.tsx`)

- [ ] Opened by the HP meter in the header; modal dialog labelled "Change HP" with heading "Change HP" (HpPanel.tsx:48-50; CharacterSheet.tsx:223)
- [ ] "Close" link; clicking the backdrop also closes (HpPanel.tsx:47, 51)
- [ ] Quick "−1" button (aria "Lose 1 HP"): takes 1 damage at once (HpPanel.tsx:57)
- [ ] Current "X / Y HP" readout, with " · N temp" when there is temp HP (HpPanel.tsx:60-62)
- [ ] Quick "+1" button (aria "Heal 1 HP"): heals 1 at once (HpPanel.tsx:63)
- [ ] "Amount" number input, focused when the dialog opens, never below 0 (HpPanel.tsx:67-70)
- [ ] Keypad buttons "+1", "+2", "+3", "+5", "+10" add to the amount (HpPanel.tsx:72-76)
- [ ] Keypad "Clear" button sets the amount to 0 (HpPanel.tsx:77)
- [ ] Red "Damage" button (disabled at amount 0): temp HP absorb first, then HP; Wounds, Dying and death are applied automatically (HpPanel.tsx:14-31, 88)
- [ ] Green "Heal" button (disabled at amount 0) (HpPanel.tsx:32-37, 91)
- [ ] "Set temp HP" button (disabled at amount 0) (HpPanel.tsx:38-44, 94)
- [ ] Confirmation when temp HP already exist: "Temp HP don't stack (Core Rules p.9). Replace your N temp HP with M?" with "Replace" / "Cancel" (HpPanel.tsx:40)
- [ ] Result line (role status) after Damage: e.g. "3 absorbed by temp HP, lost 5 HP, gained 1 Wound, you're Dying, you have died." or "No damage." (HpPanel.tsx:18-28, 98-102)
- [ ] Result line after Heal: "Healed N HP." (HpPanel.tsx:35)
- [ ] Result line after temp HP: "Temp HP set to N." (HpPanel.tsx:42)
- [ ] Amount resets to 0 after Damage, Heal or Set temp HP; the dialog stays open (HpPanel.tsx:29, 36, 43)
- Only when Dying
  - [ ] Checkbox "That hit was a crit (3 Wounds while Dying instead of 2)"; clears itself after Damage (HpPanel.tsx:81-86, 30)

## Wounds dialog (`src/ui/sheet/WoundsPanel.tsx`)

- [ ] Opened by the Wounds chip in the header; modal dialog labelled "Wounds" with heading "Wounds" (WoundsPanel.tsx:10-12; CharacterSheet.tsx:267)
- [ ] "Close" link; clicking the backdrop also closes (WoundsPanel.tsx:9, 13)
- [ ] Wound pips, one per max Wound, filled red for each current Wound, plus "current/max"; aria-label "X of Y Wounds" (WoundsPanel.tsx:17-25)
- [ ] Red "Gain a Wound" button, disabled at max (WoundsPanel.tsx:27)
- [ ] Green "Remove a Wound" button, disabled at 0 (WoundsPanel.tsx:30)
- [ ] Help text: "Dropping to 0 HP adds a Wound automatically, and a Safe Rest heals 1 (Core Rules p.9, p.17). Use these buttons for anything else that causes or heals Wounds." (WoundsPanel.tsx:35-37)
- Only when Dead (at max Wounds)
  - [ ] Error banner "At N Wounds your hero dies (Core Rules p.9)." (WoundsPanel.tsx:34)

## Rest dialog (`src/ui/sheet/HeroTab.tsx`, RestPanel)

- [ ] Opened by "⛺ Rest" in the header; modal dialog labelled "Rest" with heading "Rest" (HeroTab.tsx:127-129; CharacterSheet.tsx:210)
- [ ] "Close" link; clicking the backdrop also closes (HeroTab.tsx:126, 130)
- [ ] Text: "Hit Dice remaining/max (die). Field Rest (Core Rules p.16): Catch Breath rolls each die, Make Camp (8 hours with food and sleep) takes its max; add STR to each." (HeroTab.tsx:134-136)
- [ ] "Dice" number input: how many Hit Dice to spend (0 up to what remains; starts at 1) (HeroTab.tsx:138-141)
- [ ] "Catch Breath" button: rolls that many Hit Dice (in the 3D dice tray when it is on, seen only by this player), heals, and takes a Field Rest (HeroTab.tsx:142-158)
- [ ] "Make Camp" button: spends that many Hit Dice at their max, heals, and takes a Field Rest (HeroTab.tsx:159-173)
- [ ] With 0 dice both buttons still take a Field Rest: "Field Rest taken (no Hit Dice spent)." (HeroTab.tsx:152, 167)
- [ ] Result line (role status): "Rolled a, b: healed N." (Catch Breath) or "Healed N." (Make Camp) (HeroTab.tsx:152, 167, 189)
- [ ] Text: "Safe Rest (p.17): full HP, Hit Dice, mana and class resources; heal 1 Wound; temp HP expire." (HeroTab.tsx:175)
- [ ] "Safe Rest" button with confirmation "Take a Safe Rest?" ("Take a Safe Rest" / "Cancel") (HeroTab.tsx:176-187)
- [ ] Result line after a Safe Rest: "Safe Rest taken." or "Safe Rest taken, 1 Wound healed." (HeroTab.tsx:183)
- Only when Dead (at max Wounds)
  - [ ] "Safe Rest" is disabled (HeroTab.tsx:178)
  - [ ] Note "At max Wounds your hero is dead (Core Rules p.9); resting won't bring them back. Lower Wounds by hand if your GM allows it." (HeroTab.tsx:188)

## Foldable section frame, used on every tab (`src/ui/sheet/SheetSection.tsx`)

- [ ] Each section has a bold heading (with a ◆ marker from the styles) and folds open/closed by clicking the heading (SheetSection.tsx:20-35)
- [ ] Open or closed is remembered per section on this device, shared by all heroes; sections start open (SheetSection.tsx:3, 11-17, 24-33)
- [ ] Optional small note after the title in brackets, e.g. "(on your turn only)" (SheetSection.tsx:38)
- [ ] Optional extra on the heading line: a count or status, e.g. number of attacks, "Round N", "N used" (SheetSection.tsx:40)
- [ ] Optional "Rules" link on the heading: shows/hides a rules box without folding the section, and opens the section if it was folded; aria-expanded, aria-label "<section> rules" (SheetSection.tsx:41-57, 59)
- [ ] The "Rules" box always starts hidden (not remembered) (SheetSection.tsx:18)
- [ ] Each section is labelled for screen readers by its title (or a given label) (SheetSection.tsx:22)
- [ ] Confirmation questions are drawn inside the app (alert dialog "Please confirm"): Yes button is focused, Escape or a backdrop click answers no (src/ui/Confirm.tsx:43-71)

## Combat tab (`src/ui/sheet/PlayTab.tsx`)

### Creatures the GM has shown (`src/ui/RevealedCreatures.tsx`)

- Only when the GM has revealed creatures (never in the GM's read-only view)
  - [ ] Card "Creatures" with "round N", foldable, open by default (not remembered) (RevealedCreatures.tsx:14-18; PlayTab.tsx:465)
  - [ ] Per creature: name and a status badge (e.g. "Unhurt"/"Standing" green, "Defeated" red, others amber) (RevealedCreatures.tsx:23-24)
  - [ ] Per creature: its conditions, comma-separated (RevealedCreatures.tsx:26)
  - [ ] Per creature: revealed abilities, name in bold with text (RevealedCreatures.tsx:27-32)
  - [ ] Note "Some details were shortened to fit Owlbear's room storage", plus ", and N more creature(s) isn't/aren't listed" (RevealedCreatures.tsx:36-40)

### Heroic Actions (on your turn only)

- [ ] Section heading "Heroic Actions (on your turn only)"; screen-reader label "Combat" (PlayTab.tsx:295-304)
- [ ] "Rules" link: 3 actions per turn, Rushed Attacks, "Core Rules p.14"; Move (shows your Speed, Difficult Terrain doubles); Assess (DC 10, not the same skill twice, the three choices with their text); Grapple (DC 10 Might or Finesse, breaking free, "Core Rules p.10") (PlayTab.tsx:264-288)
- Only out of a fight
  - [ ] Wide primary button "Roll Initiative +N · starts combat": opens the roll window for an Initiative roll (PlayTab.tsx:305-308)
- Only in a fight
  - [ ] "Round N" on the heading line (PlayTab.tsx:303)
  - [ ] Quick button "Move <Speed>": spends 1 action (tooltip "Move up to your Speed: 1 action") (PlayTab.tsx:312-314)
  - [ ] Quick button "Attack ↓": scrolls smoothly to the Attacks section; spends nothing (tooltip "Your attacks are below; Roll spends the action") (PlayTab.tsx:315-317)
  - [ ] "Attack ↓" becomes "Attack ✓" (used style) once an attack has been made this turn (PlayTab.tsx:256, 315-316)
  - [ ] Quick menu "Assess ▾" (tooltip "1 action and a DC 10 skill check"; aria-expanded; opens a menu panel) (PlayTab.tsx:233-246, 323)
  - [ ] Assess step 1: pick "Ask a Question", "Create an Opening" or "Anticipate Danger", each with its rule text; the pick is highlighted (radio menu items) (PlayTab.tsx:326-331; src/rules/play.ts:253-257)
  - [ ] Assess step 2: "With which skill? (DC 10)" and one button per skill "<Skill> +N" (PlayTab.tsx:332-357)
  - [ ] Picking a skill opens the roll window for "Assess: <choice> (<Skill>, DC 10)" and closes the menu; the action and the skill's use are paid when the roll is made, not if it is cancelled (PlayTab.tsx:289-293, 345-350)
  - [ ] Skills already used to Assess this encounter show " ✓", used style and tooltip "Already used to Assess this encounter (the GM may still allow it)"; still clickable (PlayTab.tsx:337-354)
  - [ ] Quick menu "Grapple ▾" (tooltip "1 action and a DC 10 Might or Finesse check") (PlayTab.tsx:363)
  - [ ] Grapple menu: "Grapple with Might" and "Grapple with Finesse", each "+N vs DC 10, a creature your size or smaller"; opens a check roll "Grapple (<Skill>, DC 10)"; 1 action paid on rolling (PlayTab.tsx:366-383)
  - [ ] Grapple menu: "Break free: STR save" and "Break free: DEX save", each "+N, when you're grappled"; opens a save roll "Break free (STR/DEX save)" with the save's own advantage; 1 action paid on rolling (PlayTab.tsx:384-398)
  - [ ] Quick menus close after picking; they do not close on an outside click or Escape (PlayTab.tsx:233-246)
  - [ ] Small "End combat" button, right-aligned, with confirmation "End combat?" ("End combat" / "Cancel"); ends the fight, resets round, actions, reactions and Assess uses (PlayTab.tsx:404-408; src/rules/play.ts:285-288)
- Only in a fight, for heroes who know spells (Mage, Hexbinder, Shepherd, spell-casting subclasses)
  - [ ] Quick button "Cast ↓": scrolls to the Spells section (tooltip "Your spells are below") (PlayTab.tsx:318-322)
- Only in a fight when Dying
  - [ ] Note "Dying: max 1 action." (PlayTab.tsx:403)
- Only in the GM's read-only view
  - [ ] The whole section is replaced by one line "Round N · others' turns/their turn · N action(s) left" in a fight, and by nothing out of a fight (PlayTab.tsx:257-263)

### Attacks

- [ ] Section "Attacks" with the number of attacks on the heading (PlayTab.tsx:469)
- [ ] One row per attack (weapons, unarmed strike, attack abilities; Shepherd's companion attacks from "My Buddy" included): name, dice (e.g. "1d8+3"), action cost "N◆" (PlayTab.tsx:471-486)
- [ ] Row unfolds (tap the name) to show "Reach N." / "Range N." and the rules text (PlayTab.tsx:475, 487-491)
- [ ] Button "Roll" (or "Use" when it has no dice) per row: opens the roll window as an attack (melee or ranged group for weapons; thrown counts as melee; heal and plain rolls for those kinds) (PlayTab.tsx:41-50, 494-496)
- [ ] Shepherd: attacks from "My Buddy" roll as the companion, not the hero (PlayTab.tsx:48)
- [ ] "Uses (used/max)" in bold after the meta for limited attacks, red once used up; never blocks using it again (PlayTab.tsx:484; src/ui/common.tsx:67-70)
- [ ] "✦" mark after the name when the hero's features change this attack; tooltip "Changed by <feature names>"; counters of counter-only features shown beside it as "<name> Uses (x/y)" (PlayTab.tsx:70-80, 479)
- [ ] Unfolded row: block "✦ Changed by your features" listing each feature "<Name> (level N)." with its text, and a "Use" button for a counter-only feature (opens the roll window) (PlayTab.tsx:83-109, 492)
- [ ] No empty-state text when there are no attacks (just the count 0) (PlayTab.tsx:469-500)

### Afflictions (reference list)

- Only for a Hexbinder who knows Afflictions
  - [ ] Section "Afflictions" with the count on the heading (PlayTab.tsx:503-508; src/rules/play.ts:387-396)
  - [ ] "Rules" link: "Afflict 1 creature at a time, with up to INT (+N) different Afflictions. They last while you keep Concentration (DC 10 STR save when crit)." plus source "Hexbinder 3.0 p.6" (PlayTab.tsx:509-513; src/rules/play.ts:393-395)
  - [ ] List of known Afflictions, A to Z: name and full text, reference only (no buttons) (PlayTab.tsx:515-521)

### Spells

- Only when the hero knows spells (Mage, Hexbinder, Shepherd, spell-casting subclasses)
  - [ ] Section "Spells" with the number of known spells on the heading (PlayTab.tsx:525-528)
  - [ ] Summary line: "Mana current/max · Highest tier N · <schools known>" (PlayTab.tsx:529-531)
  - [ ] Spells grouped in foldable groups "Cantrips", "Tier 1", "Tier 2", …, "Utility spells"; each shows "N spell(s)" and "· N mana" for tiers (PlayTab.tsx:24-32, 532-540)
  - [ ] Only "Cantrips" starts open; group folding is not remembered (PlayTab.tsx:533)
  - [ ] Spell row: name; "cantrip", "utility" or "T<tier> · N mana" (mana includes upcast); action cost "N◆" or the casting time (PlayTab.tsx:551-561)
  - [ ] Spell row: "Uses (used/max)" for a spell with its own limit (e.g. 1/encounter) (PlayTab.tsx:559)
  - [ ] Spell row: "✦" mark and "✦ Changed by your features" block when features change the spell (PlayTab.tsx:547, 554, 567)
  - [ ] Unfolded spell: restriction in italics, rules text, "Upcast: …" text, "High Levels: …" text (PlayTab.tsx:563-566)
  - [ ] Unfolded spell: source tag "<Book> p.N" with " · unverified" when not checked (PlayTab.tsx:598; src/ui/common.tsx:3-11)
  - [ ] Unfolded spell: "Upcast with + [number] mana" input (0 up to highest tier minus the spell's tier), only for tiered spells with an upcast and room to upcast; not saved, resets on leaving the tab (PlayTab.tsx:421, 568-581)
  - [ ] Upcast and cantrip "High Levels" damage bonuses are added to the rolled dice automatically (PlayTab.tsx:437-440)
  - [ ] Button "Cast" per spell: opens the roll window with the spell's dice, mana cost, actions and limit; area spells can't miss or crit (PlayTab.tsx:428-461, 600-607)
  - [ ] Spell above the hero's tier: warning "Not yet: you can cast it once you can cast tier N spells."; "Cast" is disabled with tooltip "You can cast it once you can cast tier N spells" (PlayTab.tsx:562, 603-604)
- Only for a Hexbinder with Diminution, on spells that cost mana
  - [ ] Box "Diminution: −1 mana each" inside the unfolded spell (PlayTab.tsx:424, 582-584)
  - [ ] Checkbox "Humble" "Range/Reach halved" (only on spells with a reach or range) (PlayTab.tsx:36, 585-594)
  - [ ] Checkbox "Slow" "Spend 1 more action" (only on spells with an action cost); adds 1 action to the cast (PlayTab.tsx:37, 457)
  - [ ] Checkbox "Weak" "Roll with disadvantage" (only on spells with a roll); the cast opens with disadvantage (PlayTab.tsx:38, 605)
  - [ ] Each ticked Diminution lowers the mana paid on Cast by 1 (not below 0); the row's "N mana" does not change; ticks are not saved (PlayTab.tsx:423, 432-433, 557)

### Heroic Reactions (only on others' turns)

- [ ] Section heading "Heroic Reactions (only on others' turns)"; screen-reader label "Reactions" (PlayTab.tsx:618-622)
- [ ] "N used" on the heading line when reactions have been taken this round (PlayTab.tsx:638)
- [ ] "Rules" link: cost and 1/round rule with "Core Rules p.13, p.15", "Defense N", and the text of Defend, Interpose, Opportunity Attack and Help (PlayTab.tsx:16-21, 623-637)
- [ ] Rules box adds "; Defend costs 2 actions in this armor (Core Rules p.32)" when not proficient with the worn armor (PlayTab.tsx:627)
- [ ] Intro "1 action each, once a round each. Tap one when you take it; tap again to take it back." (second sentence hidden in the read-only view) (PlayTab.tsx:640)
- [ ] Four toggle buttons "Defend", "Interpose", "Opportunity Attack", "Help"; tooltip is the reaction's rule text (PlayTab.tsx:646-659)
- [ ] Tapping a reaction marks it used ("✓ " prefix, used style, aria-pressed, aria-label "<name> (used this round)") and spends its action cost (PlayTab.tsx:427, 648-655)
- [ ] Tapping a used reaction takes it back (undoable as "Take back <name>") (PlayTab.tsx:427)
- [ ] Reactions are never blocked: usable out of a fight, on your own turn, at 0 actions, or when already used (PlayTab.tsx:426-427)
- [ ] "Defend 2◆" cost shown on the button when the reaction costs more than 1 action (non-proficient armor) (PlayTab.tsx:650, 655)
- [ ] "✦" mark on a reaction button changed by the hero's features (PlayTab.tsx:649, 656)
- [ ] Foldable line "✦ <Reaction>: changed by <features>" under the buttons, opening the features' text and any counter "Use" button (PlayTab.tsx:661-669)
- Only with a shield equipped and the Deflect! table rule on (Hero tab)
  - [ ] Note "Deflect! Instead of adding your shield's +N, you may reduce one attack's damage by N for free, 1/round (Core Rules p.33)." (PlayTab.tsx:641-645)

### Conditions

- [ ] Section "Conditions" with the number of conditions on the heading (blank at 0) (PlayTab.tsx:672)
- [ ] Empty state "None" (PlayTab.tsx:674)
- [ ] One chip per condition with its name (X filled in); tooltip is the condition's rule text (PlayTab.tsx:675-679)
- [ ] "×" button on each chip removes it (aria-label "Remove <condition>"); hidden in the read-only view (PlayTab.tsx:680-682)
- [ ] Select "Add a condition…" listing every condition (aria-label "Add a condition") (PlayTab.tsx:689-696)
- [ ] Number input for X (1 to 99, aria-label "X") appears only for numbered conditions ("Empowered X", "Weakened X") (PlayTab.tsx:697-699)
- [ ] "Add" button, disabled until a condition is chosen; the select and X reset afterwards (PlayTab.tsx:700-717)
- [ ] Adding a numbered condition again replaces its old number; other conditions can be added more than once (PlayTab.tsx:708-710)
- [ ] List under the controls with each current condition's name and full rule text (X filled in) (PlayTab.tsx:720-731)
- Only when the hero has features that depend on a situation
  - [ ] Subheading "Situations" with one checkbox per situation; ticking is saved and undoable ("Set: …" / "Clear: …"); these switch the matching bonuses on for rolls (PlayTab.tsx:732-742; src/rules/derive.ts:316-323)
  - [ ] Situations come from class, subclass, ancestry and background features, e.g. "Attacking with Hex at Reach 1" (Hexbinder), "You hit a Distracted target with a melee attack" (The Cheat), "Casting a damaging spell" (Mage), "You moved on your last turn" (Zephyr), "Attack made with Coordinated Strike" (Commander), "Against poison" (ancestry) (PlayTab.tsx:735; src/data/content/**/*.json "situation")
- Only when the hero has reminder hooks (Zephyr, Shepherd and some subclasses)
  - [ ] Note with each reminder's text, prefixed "When you gain a Wound: " for wound reminders (PlayTab.tsx:743-747)
- Only in the GM's read-only view
  - [ ] The add-condition select, X input and "Add" button are hidden (PlayTab.tsx:687)

## Abilities tab (`src/ui/sheet/AbilitiesTab.tsx`)

### Choices to make

- Only when a level's choices are unanswered (hidden in the read-only view)
  - [ ] Highlighted card "Choices to make" at the top of the tab (AbilitiesTab.tsx:27-29)
  - [ ] One picker per open choice: its prompt, "(choose N)" when more than one, options as radio buttons (pick 1) or checkboxes (pick several, capped at N) with name and detail text (AbilitiesTab.tsx:30-43; src/ui/common.tsx:33-63)
  - [ ] Free-text choices show a text field under the prompt instead (src/ui/common.tsx:34-41)
  - [ ] Empty options text: "Nothing left to learn from the schools you know, so there is nothing to pick." or "No options available." (src/ui/common.tsx:51)
  - [ ] Picks save at once (undoable "Choose: <prompt>"); the card goes away when everything is answered (AbilitiesTab.tsx:12, 36-41)

### Class abilities (`src/ui/sheet/PlayTab.tsx`, ClassAbilitiesSection and AbilityRows)

- [ ] Section "Class abilities" with the number of abilities on the heading (PlayTab.tsx:216)
- [ ] Empty state "No combat abilities yet." (PlayTab.tsx:217)
- [ ] Class and subclass abilities listed first; then subheading "From ancestry & background" with those abilities (PlayTab.tsx:218-224)
- [ ] Single-action ability row: action name, "Uses (x/y)", dice, action cost "N◆", and its resource "Name current/max" (PlayTab.tsx:139-152)
- [ ] Single-action row unfolds: "Reach N." / "Range N.", the action's text, "✦ Changed by your features" block, source tag (PlayTab.tsx:153-159)
- [ ] Single-action row button "Roll" (has dice) or "Use" (no dice): opens the roll window (PlayTab.tsx:161-163)
- [ ] Multi-part ability row: feature name, first "Uses (x/y)" counter, and its resources "Name current/max" (PlayTab.tsx:167-179)
- [ ] Multi-part row unfolds: every limited use by name ("<name>: Uses (x/y)") when there are several (PlayTab.tsx:127-136, 180)
- [ ] Multi-part row unfolds: "how the sheet handles it" bullet list, the feature's full text, "✦ Changed by your features" block, source tag (PlayTab.tsx:181-191)
- [ ] Multi-part row unfolds: note "Its attacks are under Attacks: <names>." when the feature grants attacks (PlayTab.tsx:190)
- [ ] Multi-part row buttons: one per action; labelled with the action's name when there are several, else "Roll"/"Use"; tooltip is the action's text; opens the roll window (PlayTab.tsx:193-201)
- [ ] Use counters include roll bonuses limited per turn/round (e.g. The Cheat's Sneak Attack 1/turn), counted with the turn state (PlayTab.tsx:116-123)
- [ ] "✦" mark with tooltip "Changed by …" and counter-only "Uses" beside the name (PlayTab.tsx:146, 173)
- [ ] Class-specific rows appear here by data: e.g. Shepherd's "My Buddy" companion and healing abilities, Commander's Combat Dice and Coordinated Strike abilities, Zephyr's Momentum and Bursts of Speed abilities, Mage's Elemental Surge, Hexbinder's Futuresight, The Cheat's Sneak Attack (PlayTab.tsx:112-205; src/rules/combat.ts:103-115)

### Features

- [ ] Section "Features" (no count on the heading) (AbilitiesTab.tsx:49)
- [ ] Foldable groups, shown only when not empty: "Class Features (<class>)", "Subclass Features (<subclass>)", "Ancestry (<ancestry>)", "Background (<background>)", "Chosen Abilities", "Boons"; each shows "N feature(s)" (AbilitiesTab.tsx:17-24, 50-60)
- [ ] Only "Class Features" starts open; group folding is not remembered (AbilitiesTab.tsx:54)
- [ ] Feature row: name and "Lv N"; unfolds to the full text and source tag (AbilitiesTab.tsx:66-76)
- [ ] Replaced features and level-up bookkeeping (stat increases, picks, spell tiers, subclass pick) are left out of the list (AbilitiesTab.tsx:16)
- [ ] Abilities kept off the Class abilities list (marked non-combat, e.g. Hexbinder's Consult the BONES; some Cheat, Commander and Hexbinder features) get "Uses (x/y)" and a "Roll"/"Use" button on their feature row here (AbilitiesTab.tsx:14, 63, 71, 77-81)

### Languages

- [ ] Line "Languages: <names>" at the bottom of the tab, outside any section (AbilitiesTab.tsx:92-95)
- [ ] Adds " · you can learn N more" when language slots are unfilled; there is no control here to pick them (AbilitiesTab.tsx:94)

## Skills tab (`src/ui/sheet/AbilitiesTab.tsx`, SkillsTab)

### Stats & saves

- [ ] Section "Stats & saves" (AbilitiesTab.tsx:104)
- [ ] Hint "Tap a save to roll it. ▲ advantage · ▼ disadvantage." (only the legend in the read-only view) (AbilitiesTab.tsx:105)
- [ ] One button per stat (STR, DEX, INT, WIL): stat name, signed value, "Save" with ▲ or ▼ when the save has advantage or disadvantage (AbilitiesTab.tsx:107-119)
- [ ] The class's key stats are highlighted (AbilitiesTab.tsx:110-111)
- [ ] Clicking a stat opens the roll window for "<STAT> save" with the save modifier and its advantage (AbilitiesTab.tsx:111)
- [ ] Line "Speed N · Initiative +N · Size X · Save DC N · KEY +N" (AbilitiesTab.tsx:121-123)

### Skills

- [ ] Section "Skills" (AbilitiesTab.tsx:127)
- [ ] One button per skill: name, its stat in small letters, signed total (AbilitiesTab.tsx:129-136)
- [ ] Clicking a skill opens the roll window for "<Skill> check" (AbilitiesTab.tsx:130)

## Gear tab (`src/ui/sheet/GearTab.tsx`)

- [ ] This tab has no foldable sections; nothing here is remembered as folded (GearTab.tsx:20-151)
- [ ] Line "Inventory slots used/max (Core Rules p.20)." with " · over your limit" when over (GearTab.tsx:22-25)

### Inventory list

- [ ] One row per item: name, "×N" when more than one, " ⚠" when it has warnings, and a summary of its stats (GearTab.tsx:27-40)
- [ ] Row unfolds to: warnings ("⚠ …"), facts, a "Rules from the book" box (each rule's name, " (optional rule)" mark, text, source tag) and the item's source tag (GearTab.tsx:49-76)
- [ ] Unfolded row: "−" button (aria "One fewer <item>"): lowers the count; removes the item at 1, with no confirmation (undoable) (GearTab.tsx:78-85)
- [ ] Unfolded row: "+" button (aria "One more <item>") (GearTab.tsx:86-88)
- [ ] Weapons, armor and shields: checkbox on the row labelled "ready" (weapons) or "worn" (armor, shields) to equip/unequip; changes attacks, Defense and warnings (GearTab.tsx:29, 91-96)
- [ ] No empty-state text for an empty inventory (GearTab.tsx:26-100)
- Only for items that can be drunk (e.g. healing potions)
  - [ ] Button "Drink (1 action, heals <dice>)" inside the unfolded row: opens the roll window as a heal (GearTab.tsx:41-48)

### Add an item

- Hidden in the GM's read-only view
  - [ ] Heading "Add an item" (GearTab.tsx:104)
  - [ ] Select "Choose…" (aria-label "Choose an item") grouped "Weapons", "Armor", "Shields", "Gear"; Unarmed Strike is left out (GearTab.tsx:11-17, 105-118)
  - [ ] Preview card for the chosen item: name, summary, facts, warnings (e.g. not proficient) (GearTab.tsx:119-131)
  - [ ] Primary button "Add <item>": adds 1, not equipped; the select resets (GearTab.tsx:132-141)
  - [ ] Only items from the catalog can be added; there is no custom item, rename or item notes control (GearTab.tsx:11-16, 136)

### Gold

- [ ] "Gold (gp)" number input, never below 0, saved on each change (GearTab.tsx:147-150)

## Rolls tab (`src/ui/sheet/RollsTab.tsx`)

### Dice

- [ ] Section "Dice" (RollsTab.tsx:44)
- [ ] Die buttons "d4", "d6", "d8", "d10", "d12", "d20", "d100" (group "Add a die"): each adds one die to the formula (RollsTab.tsx:45-50; src/app/simpleRoll.ts:10)
- [ ] "Clear" button empties the formula (RollsTab.tsx:51-53)
- [ ] "Dice" text field, starts at "1d20", placeholder "2d6+3"; marked invalid when it can't be read (RollsTab.tsx:26, 56-66)
- [ ] Keyboard: Enter in the Dice field rolls (RollsTab.tsx:61-63)
- [ ] "Show to" select: "Everyone" (default each visit), "GM only", "Only me" (RollsTab.tsx:28, 68-75)
- [ ] Primary button "Roll <formula>", disabled while the formula is invalid (RollsTab.tsx:76-78)
- [ ] Error text under the field when not blank: "Use dice and numbers only, like 2d6+3 or 1d20-1.", "Add at least one die, like 1d20.", "At most N dice at once.", "Dice from d2 to dN." (RollsTab.tsx:80; src/app/simpleRoll.ts:15-24)
- [ ] Privacy warning: "Only you and the GM will see this roll." (GM only) or "Only you will see this roll. The GM won't." (Only me) (RollsTab.tsx:16-20, 81)
- [ ] Result under the controls: animated dice, a big total, and a summary line; replays on each new roll (RollsTab.tsx:82-88)
- [ ] Each roll is added to the roll log, shared with the table by the chosen privacy, and announced to screen readers (RollsTab.tsx:32-39)
- [ ] Owlbear warning "This roll couldn't be shared with the table." if sharing fails (RollsTab.tsx:37)
- [ ] The formula, privacy and last result reset when leaving the tab (RollsTab.tsx:26-29)

### Roll log

- [ ] Section "Roll log" with text "Your rolls and the rolls others share with you this session." (RollsTab.tsx:90-91)
- [ ] The roll log list itself (RollLogView, other area): empty state "No rolls yet this session."; per roll: who, label, total, "GM only"/"Only me" badge, crit/miss colour, summary that unfolds to detail lines (RollsTab.tsx:92; src/ui/RollDialog.tsx:243-267)

## Hero tab (`src/ui/sheet/HeroTab.tsx`)

### Level

- [ ] Section "Level" (HeroTab.tsx:39)
- [ ] Primary button "Level up to N": opens the level-up wizard (other area); disabled when no level-up is available (HeroTab.tsx:41-43; CharacterSheet.tsx:335-336)
- [ ] Button "Undo last level", disabled at level 1 (HeroTab.tsx:44-54)
- [ ] Confirmation "Undo level N? Its choices are removed. A snapshot is taken first, so you can get it back." ("Undo level N" / "Cancel"); a snapshot is taken first (HeroTab.tsx:48-50)

### Notes

- [ ] Section "Notes" with a 5-row free-text box (aria-label "Notes"), saved on every keystroke (HeroTab.tsx:58-60)

### Table rules & adjustments

- [ ] Section "Table rules & adjustments" (HeroTab.tsx:63)
- [ ] Checkbox "Deflect! optional rule (Core Rules p.33)": switches on the Deflect! note under Heroic Reactions when a shield is equipped (HeroTab.tsx:64-69; PlayTab.tsx:641)
- [ ] Text "Override any number the sheet works out. Leave blank for automatic." (HeroTab.tsx:70)
- [ ] Override number inputs (placeholder "auto", aria-label "Override <name>") for: "Defense", "Initiative", "Max HP", "Speed", "Max Wounds", "Max Hit Dice", "Save DC", "Inventory slots" (HeroTab.tsx:13-22, 73-92)
- [ ] Clearing an override input returns that number to automatic (HeroTab.tsx:87)
- [ ] Badge "overridden" beside each number that is overridden (HeroTab.tsx:93)

### Backups

- [ ] Section "Backups" (HeroTab.tsx:101)
- [ ] Button "Copy as text": copies the character file to the clipboard; Owlbear notification "Copied the character file as text. This doesn't replace saving a file." or warning "Couldn't copy to the clipboard. Use Save file instead." (HeroTab.tsx:103-105; CharacterSheet.tsx:338-347)
- [ ] Button "Snapshots": opens the snapshots screen (other area) (HeroTab.tsx:106-108; CharacterSheet.tsx:337)
- [ ] Red button "Remove from this computer": opens the Remove dialog (see Sheet header) (HeroTab.tsx:109-111; CharacterSheet.tsx:348)

## Read-only mode: the GM viewing a hero (`src/ui/sheet/shared.ts`, `src/ui/gm/HeroViewer.tsx`)

- [ ] The GM's hero view reuses the Combat, Abilities, Skills and Gear tabs with read-only on; it has no Rolls or Hero tab and its own simpler header (HeroViewer.tsx:110-129; shared.ts:11-12)
- [ ] All controls inside are disabled (one disabled fieldset) but drawn at full opacity; rows, groups and sections still fold and "Rules" links are disabled (HeroViewer.tsx:124; src/ui/styles.css:351-353)
- [ ] Hidden by style in read-only: every "Roll"/"Use"/"Cast" row button, every small (mini) button (e.g. gear "−"/"+", "Drink", counter "Use"), and the "×" on condition chips (src/ui/styles.css:352)
- [ ] Combat tab read-only: no Creatures card; Heroic Actions replaced by the one-line round status; reaction buttons shown but disabled, still showing "✓" for used ones; no add-condition controls; Situations checkboxes shown, disabled (PlayTab.tsx:257-263, 465, 640, 687)
- [ ] Abilities tab read-only: no "Choices to make" card (AbilitiesTab.tsx:27)
- [ ] Skills tab read-only: stat and skill buttons shown, disabled; hint drops "Tap a save to roll it." (AbilitiesTab.tsx:105)
- [ ] Gear tab read-only: no "Add an item"; equip checkboxes and the Gold input shown, disabled (GearTab.tsx:102)

## Accessibility behaviour across the sheet

- [ ] Tabs use tablist/tab roles with aria-selected (CharacterSheet.tsx:308-310)
- [ ] Icon-only buttons have aria-labels: "←", "↶", HP meter, action pips, resource "−"/"+", gear "−"/"+", condition "×", HP "−1"/"+1" (CharacterSheet.tsx:198, 204, 224, 243, 272, 276; GearTab.tsx:78, 86; PlayTab.tsx:680; HpPanel.tsx:57, 63)
- [ ] HP, Wounds and Rest dialogs are modal dialogs with labels; none of them closes on Escape (only "Close" or a backdrop click) (HpPanel.tsx:47-48; WoundsPanel.tsx:9-10; HeroTab.tsx:126-127)
- [ ] Result notes in the HP and Rest dialogs are status regions read out by screen readers (HpPanel.tsx:99; HeroTab.tsx:189)
- [ ] Quick menus (Assess, Grapple) use aria-expanded, role menu and radio menu items (PlayTab.tsx:237-241, 327)
- [ ] Reaction buttons use aria-pressed and say "(used this round)" (PlayTab.tsx:652)
- [ ] Simple dice rolls are announced to screen readers (RollsTab.tsx:38)
- [ ] The only keyboard shortcuts on the sheet: Enter in the Dice field rolls; Escape answers no in a confirmation (RollsTab.tsx:61-63; src/ui/Confirm.tsx:58-60)

---

# Part 3: GM tools

## GM tools shell (`src/ui/gm/GmHome.tsx`, `src/ui/gm/CampaignContext.tsx`)

### Opening
- [ ] GM tools open only for the Owlbear GM role, or when the app runs standalone (App.tsx:107)
- [ ] "Opening your campaign…" status line while the campaign loads (CampaignContext.tsx:27)
- [ ] Error banner "Couldn't open the campaign: {error}" (role=alert) when it can't be opened; nothing else shows (CampaignContext.tsx:26)
- [ ] Opens on the "Tracker" tab when a fight is running, otherwise on "Encounters" (GmHome.tsx:108)

### Header
- [ ] "← Characters" link: back to the character list (GmHome.tsx:114)
- [ ] Heading "GM tools" (GmHome.tsx:126)
- [ ] Badge "Saved" / "Unsaved": whether there are changes since the campaign file was last saved (GmHome.tsx:123)
- Only when there is something to undo
  - [ ] "↶" undo button; tooltip and screen-reader label "Undo: {last change}" (e.g. "Undo: Damage 12+7: Goblin 1") (GmHome.tsx:119)
  - [ ] Undo goes back one change at a time, up to 50 steps, across all GM tabs (campaign.ts:23, campaign.ts:247)
  - [ ] Undo history is cleared when a campaign file is loaded or the previous campaign is brought back (campaign.ts:304, campaign.ts:335)

### Tab bar
- [ ] Six tabs: "Tracker", "Party", "Encounters", "Monsters", "Campaign", "Settings" (GmHome.tsx:16)
- [ ] Current tab is highlighted; tabs are marked up as a tab list labelled "GM sections" with aria-selected (GmHome.tsx:157)

### Banners
- Only when the campaign was saved by a newer version of the app
  - [ ] Error banner (role=alert): "This campaign was last saved by a newer version of Nimble Bear ({version}). Reload the page to get it; nothing is changed or saved here until then, so it stays safe." (GmHome.tsx:127, campaign.ts:227)
  - [ ] "Reload" button: reloads to that version (GmHome.tsx:130)
  - [ ] Tabs and all tab content are hidden; nothing is saved, and players' reveals and token overlays are left alone (GmHome.tsx:135, GmHome.tsx:59, GmHome.tsx:88)
- Only when the saved campaign on this device couldn't be read
  - [ ] Error banner: "The saved campaign on this device couldn't be read, so a new one was started. The unreadable copy was kept: you can download it on the Campaign tab." (GmHome.tsx:137, campaign.ts:148)
- Only when saving to the browser fails
  - [ ] Error banner (role=alert): "Couldn't save the campaign to this browser: {error}. It keeps trying, but save your campaign file now (Campaign tab)." (GmHome.tsx:138)
  - [ ] "(Campaign tab)" link in that banner: switches to the Campaign tab (GmHome.tsx:141)
  - [ ] Saving is retried in the background until it works (campaign.ts:186)

### Behind the scenes (no control, but user-visible results)
- [ ] Every change autosaves to this device (campaign.ts:232)
- [ ] Players' "Creatures" list (name or "Unknown creature N", status word, conditions, chosen abilities, round) is kept in step with the tracker, half a second after each change; resent on failure; sent at once when GM tools close (GmHome.tsx:40, reveals.ts:16, RevealedCreatures.tsx:8)
- [ ] Players' list is removed when the fight ends or nothing is revealed (reveals.ts:18, reveals.ts:34)
- [ ] Players' list is shortened to fit Owlbear's room storage, and says so to players (reveals.ts:43, RevealedCreatures.tsx:36)
- [ ] Linked monster tokens on the map are kept up to date (HP bar, name, conditions, ring) when the tracker changes, a map opens, or tokens come and go; old overlays are cleared when GM tools open (GmHome.tsx:83)
- [ ] Confirmation dialogs are drawn in-app ("Please confirm" alert dialog): the yes button gets focus, Escape or a click outside cancels (Confirm.tsx:51)

## Tracker tab (`src/ui/gm/TrackerTab.tsx`)

### No fight running
- [ ] Text "No fight running." (TrackerTab.tsx:476)
- [ ] Text "Build one on the Encounters tab and press Start in tracker." with an "Encounters tab" link that switches tab (TrackerTab.tsx:477)

### Fight header (only while a fight is active)
- [ ] Title "{encounter name} · Round {n}" ("Fight" when it has no encounter) (TrackerTab.tsx:497)
- [ ] Count "{n} monster(s) standing" (TrackerTab.tsx:500)
- [ ] Hint "Heroes first, then monsters (Core p.13). Open one and press “Mark as acted”; it greys out until the next round." (TrackerTab.tsx:522)
- [ ] "Next round" button: round +1, everyone's Acted mark and Legendary turn count are cleared (TrackerTab.tsx:525, tracker.ts:373)
- [ ] "End fight" button, with confirmation "End this fight?" ("End fight" / "Cancel"); empties the tracker (TrackerTab.tsx:528)
- Only when the fight has heroes but no monsters
  - [ ] Note "No monsters yet. Start an encounter from the Encounters tab: these heroes join it." with an "Encounters tab" link (TrackerTab.tsx:503)
- Only when every monster is down (and there was at least one)
  - [ ] Status note "All the monsters are down. End the fight or add more below." replaces the hint (TrackerTab.tsx:514)
  - [ ] "End the fight" link, same confirmation as "End fight"; the fight never ends by itself (TrackerTab.tsx:516)

### Combatant groups
- [ ] Three groups with headings and counts: "Heroes", "Monsters", "Out" (defeated monsters); a group with nobody in it is hidden (TrackerTab.tsx:534)
- [ ] Heroes are listed first, then monsters, then Out (TrackerTab.tsx:534)
- [ ] Only one row is open at a time; clicking a row's top line opens or closes it (TrackerTab.tsx:237, TrackerTab.tsx:545)
- [ ] Selecting a linked token on the Owlbear map opens that combatant's row (TrackerTab.tsx:451)
- [ ] A row whose linked token is selected on the map gets an outline (TrackerTab.tsx:168, styles.css:309)
- [ ] A monster that is defeated has its open row closed as it moves to "Out"; it can be reopened there (TrackerTab.tsx:457)

### Folded row (all combatants)
- [ ] Name; defeated ones show " ✝" and are struck through and faded (TrackerTab.tsx:246, styles.css:255)
- [ ] A combatant that has acted this round is greyed out (TrackerTab.tsx:235, styles.css:253)
- [ ] Meta line joins the items below with " · " (TrackerTab.tsx:257)
- [ ] Conditions listed in the meta line (TrackerTab.tsx:260)
- Only for monsters with HP
  - [ ] HP pill "{hp}/{max}" (screen-reader label "{name}: HP x of y") (TrackerTab.tsx:251)
  - [ ] HP pill turns orange at half HP or less, when Bloodied or in a Last Stand; a different style when defeated (TrackerTab.tsx:252)
  - [ ] "BLOODIED" word in the meta line at half HP or less (any non-minion monster, not defeated, not in Last Stand) (TrackerTab.tsx:260, tracker.ts:241)
  - [ ] "LAST STAND" word in the meta line during a Last Stand (TrackerTab.tsx:260)
- Only for monsters
  - [ ] "🛡️ {n}" in the meta line when armor is above 0 (TrackerTab.tsx:260)
  - [ ] "minion" in the meta line for minions (TrackerTab.tsx:259)
  - [ ] "no HP set" or "−{n} (no HP set)" for a monster added without HP (it counts damage taken) (TrackerTab.tsx:259)
  - [ ] "{n} HP" shown when a monster has HP but no maximum (TrackerTab.tsx:259)
  - [ ] "turns {n}/{heroes}" for a Legendary monster while its row is folded and it isn't defeated (TrackerTab.tsx:260)
- Only for heroes
  - [ ] Live hero (player has it open): action pips "◆◆◇ n actions" with "(their turn)", "{hp}/{max} HP (+n temp)", "Wounds x/y", "Dying"/"Dead", conditions, "updated {time ago}" (TrackerTab.tsx:259, party.ts:61, party.ts:68)
  - [ ] Saved copy only: "{hp}/{max} HP (+n temp) · Wounds x/y · updated {time ago}" (or "Dying"/"Dead") (TrackerTab.tsx:116)
  - [ ] Neither: the word "hero" (TrackerTab.tsx:259)
  - [ ] "Sheet" button beside the row (outside the fold) when a copy of the hero is known: opens the read-only hero viewer (TrackerTab.tsx:430)

### Token link on the folded row (Owlbear map)
- Only when a map is open
  - [ ] "Link" button when not linked: links the one token selected on the map (tooltip "Select its token on the map, then press Link") (TrackerTab.tsx:58)
  - [ ] Note "Select its token first" when no token is selected (TrackerTab.tsx:44)
  - [ ] Note "Select just one token" when several are selected (TrackerTab.tsx:44)
  - [ ] A token links to one combatant only: linking it elsewhere unlinks the earlier one (tracker.ts:305)
  - [ ] "🔗 Find" button when linked and the token is on this map: selects the token and centres the view on it at the current zoom (TrackerTab.tsx:54, owlbear.ts:188)
  - [ ] "Link" shown again when linked to a token that isn't on this map (tooltip "Its token isn't on this map. Select a token, then press Link.") (TrackerTab.tsx:58)
  - [ ] Clicking Link or Find doesn't open or close the row (TrackerTab.tsx:37)
- Only when no map is open
  - [ ] A plain "🔗" mark on linked combatants (tooltip "Linked to a token (open its map to find it)"); no button (TrackerTab.tsx:35)

### Opened monster row: acting
- [ ] "Mark as acted" button; becomes "✓ Acted" (pressed state); press again to undo (TrackerTab.tsx:222)
- [ ] Not shown for defeated monsters (TrackerTab.tsx:210)
- Only for Legendary/Solo monsters (or any monster with Last Stand HP)
  - [ ] Turn counter button "Turn {n}/{heroes}" instead: one press per turn, since it acts after each hero's turn (TrackerTab.tsx:211)
  - [ ] Becomes "✓ {n}/{heroes}" after the last hero's turn; pressing again starts the count over (TrackerTab.tsx:219, tracker.ts:145)
  - [ ] Tooltips "Press after each of its turns (it acts after each hero's turn)" / "All its turns this round (press to start over)" (TrackerTab.tsx:216)

### Opened monster row: damage, healing, armor
- [ ] "Damage" box (placeholder "12+7"): type a number and press Enter to apply (TrackerTab.tsx:268)
- [ ] Several attacks at once as "12+7": armor comes off each (up to 20 attacks) (TrackerTab.tsx:273, tracker.ts:48)
- [ ] "!" after a number makes that attack ignore armor ("18!+7") (tracker.ts:48)
- [ ] A negative number heals ("−5" heals 5), up to max HP; healing above 0 un-defeats (TrackerTab.tsx:188, tracker.ts:350)
- [ ] Tooltip on the box explaining the formats (TrackerTab.tsx:273)
- [ ] "Ignore 🛡️" checkbox (label "Ignore armor"): every attack typed ignores armor; tooltip about crits and "ignoring armor" (Core p.15); unticks itself after applying (TrackerTab.tsx:284, TrackerTab.tsx:200)
- [ ] "🛡️" armor number box: the monster's armor for this fight (0–99), saved on Enter or leaving the box; tooltip shows the printed armor ("Printed: Medium Armor / Heavy Armor / No armor") (TrackerTab.tsx:127, tracker.ts:61)
- [ ] Help line when the text isn't understood: "A number, or one per attack: 12+7 (18!+7: the 18 ignores armor)." (TrackerTab.tsx:292)
- [ ] Live preview before Enter when there's armor or several attacks: "12→2, 7→0 (armor −10 each): takes 2." or "12 + 7 = takes 19." (announced politely) (TrackerTab.tsx:293)
- [ ] Damage box empties after applying (TrackerTab.tsx:199)
- [ ] At 0 HP a monster is marked defeated and moves to "Out" automatically (tracker.ts:340)
- Only for a monster with no HP set
  - [ ] Note "No HP was set for it, so the tracker counts the damage it has taken (after armor). Mark it Defeated when it falls." (TrackerTab.tsx:299)
  - [ ] Healing takes back counted damage (tracker.ts:353)
- Only for minions
  - [ ] Note "Minion: any damage kills it; its attacks can't crit and miss on a 1 (GMG p.6)." (TrackerTab.tsx:300)
  - [ ] Any damage above 0 after armor defeats it; no HP pill, no healing (tracker.ts:329)

### Opened monster row: Legendary and Last Stand
- Only for Legendary/Solo monsters that aren't defeated
  - [ ] Note "Legendary: acts after each hero's turn." (TrackerTab.tsx:305)
  - [ ] HP is per hero and follows the number of heroes in the fight as heroes are added or removed, keeping damage taken (tracker.ts:169)
  - [ ] At 0 HP its Last Stand starts by itself (HP become the Last Stand HP) instead of being defeated (tracker.ts:343)
  - [ ] "Start Last Stand now" button (when it has Last Stand HP and isn't in one); tooltip "At 0 HP its Last Stand starts by itself: it is Dying with {n} HP." (TrackerTab.tsx:317)
- Only during a Last Stand
  - [ ] Note "Last Stand: it is Dying, and dies when these HP are gone." (TrackerTab.tsx:305)
  - [ ] "End Last Stand" button: back to its HP before the Last Stand (at least 1); tooltip "Back to {hp}/{max} HP" (TrackerTab.tsx:309)

### Opened monster row: "Actions" section (monsters from the Monsters tab only)
- [ ] Foldable "Actions" section; open/closed remembered on this device for all monsters (TrackerTab.tsx:326, FightSection.tsx:8)
- [ ] Stat block: type and "Saves: …" line, then each ability as "Name. text", with the book's choices indented (MonstersTab.tsx:39)
- [ ] No notes/tactics and no source shown in the tracker (TrackerTab.tsx:324)
- [ ] Every dice expression in the text is a "🎲 {dice}" button (label "Roll {dice} for {ability}") (MonsterRoll.tsx:229)
- [ ] One tap rolls one attack straight away, with the row's Adv/Dis and the current "Show to" (MonsterRoll.tsx:120)
- [ ] Multi-attack dice show " ×{n}" on the button; one tap is still one attack (MonsterRoll.tsx:236)
- [ ] "Adv/Dis" stepper on the Actions heading: "−" and "+" buttons, shows 0, +1…+6, −1…−6; coloured for advantage/disadvantage; disabled at the limits; pressing it doesn't fold the section (TrackerTab.tsx:334)
- [ ] Adv/Dis applies only to attack rolls and d44/d66/d88-style rolls (MonsterRoll.tsx:73)
- [ ] Adv/Dis resets when the row is closed; it is not saved (TrackerTab.tsx:178)
- [ ] Screen-reader labels "Less/More advantage for {name}" and live "{name} rolls: Normal / Adv n / Dis n" (TrackerTab.tsx:338)
- Only for minions
  - [ ] No Adv/Dis stepper (TrackerTab.tsx:332)
  - [ ] Attack dice roll as minion rolls (can't crit, a 1 misses) (MonsterRoll.tsx:51)
- Only when Bloodied or in a Last Stand
  - [ ] The monster's Bloodied abilities are highlighted in the stat block (Last Stand highlights both Bloodied and Last Stand abilities) (MonstersTab.tsx:36, styles.css:296)
  - [ ] Dice buttons changed by a Bloodied ability show and roll the new dice, styled as Bloodied; tooltip "(Bloodied; printed {dice})" (MonsterRoll.tsx:226)

### Opened hero row
- [ ] "Mark as acted" / "✓ Acted" button (TrackerTab.tsx:356)
- [ ] Info line, one of: "{name}: level N {ancestry} {class}. HP, Wounds and conditions update as they play." / "HP and Wounds as of the last copy of this hero. They update while the player has it open in Nimble Bear." / "Heroes track their own HP on their sheets. When the player has this hero open in Nimble Bear, its HP shows here." (TrackerTab.tsx:358)
- [ ] No damage, armor or Defeated controls for heroes (TrackerTab.tsx:263)

### Opened row: "Token" section (only when linked and a map is open)
- [ ] Foldable "Token" section; open/closed remembered on this device (TrackerTab.tsx:74)
- [ ] "Unlink" button (TrackerTab.tsx:78)
- [ ] "not on this map" note when the linked token isn't on the open map (TrackerTab.tsx:76)
- Only for monsters whose token is on this map
  - [ ] "shows" + "HP bar" checkbox (on by default; not offered for minions or monsters without HP) (TrackerTab.tsx:97)
  - [ ] "Name" checkbox: shows the monster's name under its token (off by default unless its name is already revealed) (TrackerTab.tsx:103, tracker.ts:472)
  - [ ] "Conditions" checkbox (on by default) (TrackerTab.tsx:107)

### What linked tokens show everyone on the map
- [ ] HP bar under the token: green above half, amber above a quarter, red below; empty when defeated (tokenOverlays.ts:16, overlayLayout.ts:7)
- [ ] Name under the bar when "Name" is on, shortened to fit (tokenOverlays.ts:18, overlayLayout.ts:18)
- [ ] Conditions under the name (up to 8, joined with " · ") (tokenOverlays.ts:17)
- [ ] Ring round the token: mustard at half HP or less, red in a Last Stand; shows even with the HP bar off; none when defeated (tokenOverlays.ts:21)
- [ ] Bar, name and conditions scale with the token when the map zooms (overlayLayout.ts:2)
- [ ] Hero tokens get no overlay (tokenOverlays.ts:12)

### Opened row: "Conditions" section (heroes and monsters)
- [ ] Foldable "Conditions" section; open/closed remembered on this device (TrackerTab.tsx:369)
- [ ] Each condition as a chip with "×" to remove (label "Remove {condition} from {name}") (TrackerTab.tsx:371)
- [ ] "Condition…" dropdown listing every condition (TrackerTab.tsx:379)
- [ ] Number box (1–99) for conditions that take an X (e.g. "Empowered X") (TrackerTab.tsx:387)
- [ ] "Add" button (disabled until a condition is picked); a numbered condition replaces the same one with another number (TrackerTab.tsx:388, tracker.ts:403)

### Opened row: row tools
- [ ] "↑" and "↓" buttons: move within its own group; disabled at the ends; hidden for defeated monsters (TrackerTab.tsx:404)
- [ ] "Defeated" button (monsters): moves it to "Out" (TrackerTab.tsx:421)
- [ ] "Bring back" button (defeated monsters): back in the fight, at 1 HP if it had none; Acted and turn count cleared (TrackerTab.tsx:417, tracker.ts:281)
- [ ] "Remove" button with confirmation "Remove {name} from the fight?" ("Remove" / "Cancel") (TrackerTab.tsx:425)

### Adding to a running fight
- Only when players' shared heroes aren't in the fight
  - [ ] Line "Shared heroes not in this fight: {names}." with "Add them" link (heroes go after the other heroes; the GM's own shared hero isn't suggested) (TrackerTab.tsx:555)
- [ ] Foldable "Add someone to the fight" (closed by default, not remembered) (TrackerTab.tsx:577)
- [ ] Monster search box "Add a monster: type a name, group or type…" (only when the campaign has monsters): up to 12 matches with stat line, group, source and "(also p.N)", each with "Add"; "No monster matches." (TrackerTab.tsx:580, EncountersTab.tsx:81)
- [ ] Added monsters are numbered after those already in the fight ("Goblin 2"; a lone "Goblin" becomes "Goblin 1"), take the encounter's armor number, and Legendary HP for the heroes in the fight (tracker.ts:118)
- [ ] "Add a hero…" dropdown of known heroes not in the fight (with player name) + "Add" button (only when there are any) (TrackerTab.tsx:586)
- [ ] "Name" box (max 80) + "HP" box + "Add" button: with HP it's a monster without a stat block, blank HP is a hero (TrackerTab.tsx:611)
- [ ] Help line "Or just a name: with HP it's a monster without a stat block; leave HP blank for a hero." (TrackerTab.tsx:629)

### Rolls log
- [ ] Foldable "Rolls" section, open by default (TrackerTab.tsx:631)
- [ ] "No rolls yet this session." when empty (RollDialog.tsx:246)
- [ ] Each roll: who, label, total; "GM only" / "Only me" badge on non-public rolls; crit/miss colouring (RollDialog.tsx:250)
- [ ] Each roll's summary line unfolds to the detail lines (RollDialog.tsx:255)
- [ ] The GM's own log keeps the monster's real name (MonsterRoll.tsx:91)

## Monster roll result sheet (tracker) (`src/ui/gm/MonsterRoll.tsx`)

### Sheet that slides up from the bottom after a one-tap roll
- [ ] Title "{monster}: {ability} {dice}" (MonsterRoll.tsx:141)
- [ ] "✕" close button (label "Close the roll"); closing puts "Show to" back to the Settings default (MonsterRoll.tsx:143)
- [ ] "Rolling…" while waiting (MonsterRoll.tsx:175)
- [ ] Dice faces shown, then the total with " · miss" or " · crit!" (with crit/miss colouring and a pop animation) (MonsterRoll.tsx:157)
- [ ] Detail lines under the total (MonsterRoll.tsx:162)
- [ ] "One of {n} attacks: tap again for the next." for multi-attack abilities (MonsterRoll.tsx:166)
- [ ] "Not applied: {the monster's own miss/crit rules}" reminder when it has any (MonsterRoll.tsx:168)
- [ ] "Roll again" button: same roll, same advantage (disabled while rolling) (MonsterRoll.tsx:178)
- [ ] "Options" button: closes the sheet and opens the roll dialog with the same advantage; "Show to" goes back to the default (MonsterRoll.tsx:181)
- [ ] "Show to" dropdown: "GM only", "Everyone", "Only me"; applies to the next rolls while the sheet stays open (MonsterRoll.tsx:193)
- [ ] The sheet is a region labelled "Roll result" (MonsterRoll.tsx:138)

### What a roll does
- [ ] Each roll is added to the Rolls log and sent to the room according to "Show to" (MonsterRoll.tsx:91)
- [ ] Rolls shown to "Everyone" use the name players know: the real name if revealed or its token shows its name, else "Unknown creature" / "Unknown creature N" (MonsterRoll.tsx:94, reveals.ts:92)
- [ ] Warning notification "This roll couldn't be shared with the table." if sending fails (MonsterRoll.tsx:94)
- [ ] Result is announced to screen readers (MonsterRoll.tsx:95)
- [ ] 3D dice (Dice+) are thrown for monster rolls only when turned on in Settings or the roll dialog (MonsterRoll.tsx:61)
- [ ] Warning notifications when the 3D dice tray doesn't answer or fails; the roll is made in the app instead (DiceTray.tsx:77)

## Monster roll dialog (Options in the tracker; every dice button on the Monsters tab) (`src/ui/gm/MonsterRoll.tsx`)

### Before rolling
- [ ] Modal dialog titled "{monster}: {ability} {dice}"; clicking outside closes it (MonsterRoll.tsx:276)
- [ ] "Times" number box (1–10); starts at the text's count from the Monsters tab, at 1 from the tracker (MonsterRoll.tsx:285, MonsterRoll.tsx:251)
- [ ] "The text says {n}×." hint for multi-attack abilities (MonsterRoll.tsx:289)
- [ ] "Attack roll: a 1 on the first die misses, its max is a crit (Core Rules p.14). Off for area attacks, saves and other plain damage." checkbox (MonsterRoll.tsx:300)
- [ ] "Can't miss", "Can't crit", "Vicious" checkboxes (only while Attack roll is ticked) (MonsterRoll.tsx:316)
- [ ] "Advantage" with "−" / "+" buttons; shows "none", "+n" or "−n (disadvantage)"; no limit here (MonsterRoll.tsx:332)
- [ ] "Show to" dropdown: "GM only", "Everyone", "Only me"; starts from the Settings default every time (MonsterRoll.tsx:344)
- [ ] "3D dice" checkbox, only when a dice tray extension is in the room; for this dialog only, not remembered (MonsterRoll.tsx:352, DiceTray.tsx:93)
- [ ] "Reminder, not applied to the roll:" list of the monster's own miss/crit rules, when it has any (MonsterRoll.tsx:306)
- [ ] "Roll" button ("Rolling…" while rolling) and "Cancel" (MonsterRoll.tsx:354)
- Only for minion attack rolls
  - [ ] Note "Minions: one die each, can't crit, a 1 misses, no advantage. Minions attacking the same target roll together and add up their dice (GMG p.6)." (MonsterRoll.tsx:283)
  - [ ] "Minions attacking this target" number box instead of "Times" (MonsterRoll.tsx:286)
  - [ ] No Attack roll, Can't miss/crit, Vicious or Advantage controls (MonsterRoll.tsx:299)
- Only for d44/d66/d88-style dice
  - [ ] Note "d66: tens and ones, no miss or crit. Advantage rolls 1 extra die and drops the lowest (GMG p.26)."; no attack options, Advantage stays (MonsterRoll.tsx:305)
- Only when Bloodied changed the dice (from the tracker)
  - [ ] "Printed dice: {printed} instead of the Bloodied {dice}" checkbox (MonsterRoll.tsx:291)

### After rolling
- [ ] Dice faces, total with " · miss" / " · crit!", detail lines (MonsterRoll.tsx:363)
- [ ] "Done" button closes; "Roll again" goes back to the options (MonsterRoll.tsx:376)

## Party tab (`src/ui/gm/PartyTab.tsx`)

### Heroes open right now
- [ ] Empty state "No heroes open right now. A hero shows up here while its player has it open in Nimble Bear." (PartyTab.tsx:41)
- [ ] One card per hero (the GM's own shared hero too): name, player name (PartyTab.tsx:49)
- [ ] "Level N {ancestry} {class}" (PartyTab.tsx:53)
- [ ] HP badge "{hp}/{max} HP", or red "Dying" / "Dead" (PartyTab.tsx:56)
- [ ] "+{n} temp" when it has temp HP (PartyTab.tsx:57)
- [ ] "Wounds x/y" (PartyTab.tsx:59)
- [ ] "Round {n} · ◆◆◇ n actions (their turn)" while the hero is in combat on its sheet (PartyTab.tsx:68)
- [ ] Conditions list (PartyTab.tsx:69)
- [ ] "Updated {time ago}" (PartyTab.tsx:70)
- [ ] "Sheet" button (when a copy is known): opens the read-only hero viewer (PartyTab.tsx:62)
- [ ] "Add to tracker" button (no fight running: starts a heroes-only fight) / "Add to fight" (fight running) (PartyTab.tsx:27, tracker.ts:212)
- [ ] "In the fight" text instead of the button once the hero is in the tracker (PartyTab.tsx:25)
- [ ] Line "In the room without a hero open: {player names}." (PartyTab.tsx:76)
- [ ] Fresh copies of open heroes are requested when the tab is shown (PartyTab.tsx:32)

### "Other heroes" (only when there are saved copies or local heroes not open right now)
- [ ] Heading "Other heroes" (PartyTab.tsx:80)
- [ ] Each: name; for a player's copy "{player or 'a player'} · updated {time ago}" (PartyTab.tsx:85)
- [ ] "Sheet" button (PartyTab.tsx:87)
- [ ] "Add to tracker" / "Add to fight" / "In the fight" (PartyTab.tsx:90)
- [ ] "Forget" button (players' copies only), with confirmation "Forget your copy of {name}? It comes back the next time its player opens it." ("Forget" / "Cancel") (PartyTab.tsx:91)

## Hero viewer (read-only sheet, from Party tab and tracker) (`src/ui/gm/HeroViewer.tsx`)

- [ ] Full-screen overlay dialog labelled with the hero's name (HeroViewer.tsx:38)
- [ ] "←" back button (label "Back") (HeroViewer.tsx:71)
- [ ] Escape key closes it (HeroViewer.tsx:33)
- [ ] Title: hero name with "{class} {level}" (HeroViewer.tsx:74)
- [ ] "{player or 'A player'}'s hero · updated {time ago}" for a player's copy (HeroViewer.tsx:78)
- [ ] Vitals: "HP" x/y with "+temp" (or "Dying"/"Dead", in warning colour), "Wounds" x/y (warning colour above 0), "Defense" (HeroViewer.tsx:80)
- [ ] Resource chips "{name} cur/max" (just the current number for unlimited ones) (HeroViewer.tsx:102)
- [ ] Conditions chip (HeroViewer.tsx:107)
- [ ] Tabs "Combat", "Abilities", "Skills", "Gear": the same content as the player's sheet (no Hero tab) (HeroViewer.tsx:18)
- [ ] Everything inside is read-only: controls disabled, roll and change buttons hidden (HeroViewer.tsx:124, styles.css:352)
- [ ] Asks the player's app for the latest copy when opened, and updates as newer copies arrive (HeroViewer.tsx:31)
- [ ] "This hero isn't here any more." with "← Back" link when the copy is gone (HeroViewer.tsx:51)
- [ ] Error banner "This hero can't be shown: {problem}" (HeroViewer.tsx:119)
- [ ] "This hero has no class yet." (HeroViewer.tsx:121)

## Encounters tab (`src/ui/gm/EncountersTab.tsx`)

### List of encounters
- [ ] "+ New encounter" button: creates "Encounter N" with the last encounter's hero levels and opens it (EncountersTab.tsx:335, EncountersTab.tsx:135)
- [ ] Empty state "No encounters yet. The builder uses the GMG's Monster Budget: the total of the heroes' levels." (EncountersTab.tsx:338)
- [ ] One row per encounter (click to open): name, "{n} monsters", badge "{difficulty} {percent}%" / "Legendary" / "no heroes" (EncountersTab.tsx:350)

### Open encounter: details
- [ ] "← All encounters" link (EncountersTab.tsx:146)
- [ ] "Name" box (max 80), saved as typed (EncountersTab.tsx:149)
- [ ] Note "An encounter needs a name, so the old one is kept." when emptied (EncountersTab.tsx:156)
- [ ] "Heroes' levels (e.g. 3, 3, 4, 4)" box, saved as typed (EncountersTab.tsx:167)
- [ ] Warnings under it: "Only the first {12} heroes are kept." / "Not a level from 1 to 20, so left out: …" (EncountersTab.tsx:18)

### Open encounter: budget summary
- [ ] "{difficulty} · {percent}% of a budget of {n} (monsters: {n} levels)." or "No heroes yet" (EncountersTab.tsx:57)
- [ ] Line of every difficulty's threshold for this budget (EncountersTab.tsx:59)
- [ ] Guideline warnings, each with "⚠" (EncountersTab.tsx:67)
- [ ] Source note "GMG p.22–23" (or "GMG p.40" for a legendary-only fight) (EncountersTab.tsx:72)
- Only with minions
  - [ ] "Every 2 minions per hero count as 1 monster of the heroes' level ({n} each here). Suggested minion die: …" (EncountersTab.tsx:62)
- Only with a Legendary/Solo monster
  - [ ] "{name} ({Legendary|Solo} lvl N): party level N, so {verdict}." or ": add the heroes' levels to compare." plus "A legendary fight is matched to one hero's level, whatever the party size (GMG p.40)." (EncountersTab.tsx:44)
  - [ ] "HP: {per hero} × {n} heroes = {total}." (EncountersTab.tsx:49)
  - [ ] "⚠ The book doesn't give a budget for other monsters fighting alongside a legendary one; the line below counts only the others." (EncountersTab.tsx:53)
  - [ ] Budget line hidden when the fight is legendary monsters only (EncountersTab.tsx:38)

### Open encounter: "Monsters"
- [ ] Heading "Monsters"; "None yet." when empty (EncountersTab.tsx:184)
- [ ] Each entry: name and stat line (level or "minion", Legendary/Solo, size, HP or "HP/hero", armor, Speed) (EncountersTab.tsx:193, MonstersTab.tsx:22)
- [ ] "−" button (one fewer; removes the entry at 0), count, "+" button (up to 99) (EncountersTab.tsx:195)
- [ ] "Armor" number box per entry (0–99): starts from the printed armor (Medium 10, Heavy 20), saved on Enter or leaving the box; tooltip explains it (EncountersTab.tsx:203, EncountersTab.tsx:371)
- [ ] Monster search box "Add a monster: type a name, group or type…": up to 12 matches, each with stat line, group, source, "(also p.N)" for reprints and an "Add" button (adding one already in the list raises its count) (EncountersTab.tsx:220, EncountersTab.tsx:81)
- [ ] "No monster matches." (EncountersTab.tsx:87)
- [ ] "Add monsters on the Monsters tab first." with "Monsters tab" link, when the campaign has no monsters (EncountersTab.tsx:212)

### Open encounter: "Run it"
- [ ] Heading "Run it" and subhead "Heroes in the fight (they go first)" (EncountersTab.tsx:232)
- [ ] "Already in the tracker, joining this fight: {names}." when a heroes-only fight is waiting (EncountersTab.tsx:234)
- [ ] Picked heroes as chips "{name} lv N" with "×" to take out (label "Take {name} out") (EncountersTab.tsx:236)
- [ ] "Add a hero…" dropdown of known heroes not yet picked: "{name} (level N) · {player}" (EncountersTab.tsx:252)
- [ ] "Add all" button when more than one hero is left to pick (EncountersTab.tsx:263)
- [ ] "No heroes yet: they appear here when players open them in Nimble Bear, or from this computer's character list." (EncountersTab.tsx:261)
- [ ] "Use these heroes' levels for the budget" link (when heroes are picked): fills the levels box (EncountersTab.tsx:271)
- [ ] Foldable "Someone else (type names)" with "Other heroes (names, comma-separated)" box (placeholder "Brakka, Hazel, Pip"); a typed name matching a known hero links to it (EncountersTab.tsx:284, EncountersTab.tsx:303)
- [ ] Picked heroes and typed names are not saved with the encounter (lost when leaving the tab) (EncountersTab.tsx:115)
- [ ] "Start in tracker" button (disabled with no monsters): starts round 1 with heroes first, monsters numbered, and switches to the Tracker tab (EncountersTab.tsx:292)
- [ ] Confirmation "A fight is already running in the tracker. Replace it?" ("Replace it" / "Cancel"); not asked for a heroes-only fight, whose heroes join (EncountersTab.tsx:299)
- [ ] Warning "⚠ Each hero's name can be at most 80 letters long." (EncountersTab.tsx:301)
- [ ] "Delete" button with confirmation "Delete {name}?" ("Delete" / "Cancel"); returns to the list (EncountersTab.tsx:311)

## Monsters tab (`src/ui/gm/MonstersTab.tsx`, `src/ui/gm/useOlderCopies.ts`)

### List
- [ ] Intro "Monsters stay on this device and in your campaign file. Nimble Bear doesn't include any: add your own, or load a monster file you made." (MonstersTab.tsx:349)
- [ ] "+ Add monster" button: opens the New monster form (MonstersTab.tsx:351)
- [ ] "Load monster file" button: file picker for .json (MonstersTab.tsx:354)
- [ ] Status message after loading: "Loaded {n} monsters ({a} new, {b} updated)." plus "{n} couldn't be read and were left out: {names}…" (MonstersTab.tsx:226)
- [ ] Message when the file is invalid (the file's error text) (MonstersTab.tsx:223)
- [ ] Message "That's a whole campaign file: load it on the Campaign tab." (MonstersTab.tsx:224)
- [ ] After loading: confirmation "Your campaign still has {n} {book} monster(s) this file leaves out ({names}). Remove them? Encounters using one switch to the monster of the same name from another book." ("Remove them" / "Keep them") (useOlderCopies.ts:18)
- [ ] Result added to the message: " Removed {n} old {book} monsters." and " {n} encounter entry/entries had no other copy and was/were removed." (useOlderCopies.ts:30)
- [ ] "No monsters yet." (MonstersTab.tsx:393)
- Only with more than 6 monsters
  - [ ] Search box "Find by name, group or type…" (all words must match; also matches "legendary", "solo", "minion") (MonstersTab.tsx:372, MonstersTab.tsx:131)
  - [ ] "All books" dropdown to filter by book (only with more than one book) (MonstersTab.tsx:381)
  - [ ] Count "{n} monsters" or "{shown} of {n} monsters" (MonstersTab.tsx:394)
- [ ] Monsters of the same book group are kept together in the list (MonstersTab.tsx:115)
- [ ] 60 shown at a time; "Show more ({n} left)" button (MonstersTab.tsx:441)

### Monster row
- [ ] Folded: name and stat line (level/"minion", Legendary/Solo, size, HP, armor, Speed) with source (MonstersTab.tsx:399)
- [ ] Click to unfold; several can be open at once (MonstersTab.tsx:398)
- [ ] Foldable "Actions" section with the stat block (type, saves, abilities); open/closed remembered on this device (separately from the tracker's) (MonstersTab.tsx:406)
- [ ] Dice buttons "🎲 {dice}" in ability text open the roll dialog here (no one-tap roll, no Adv/Dis stepper) (MonsterRoll.tsx:232)
- [ ] Foldable "Notes and tactics" section, when the monster has notes; remembered on this device (MonstersTab.tsx:409)
- [ ] Source line (MonstersTab.tsx:414)
- [ ] "Edit" button: opens the Edit monster form (MonstersTab.tsx:416)
- [ ] "Delete" button with confirmation "Delete {name}?" or "{name} is in {n} encounter(s); it will be removed from them too. Delete?" ("Delete" / "Cancel") (MonstersTab.tsx:419)

### "New monster" / "Edit monster" form
- [ ] Heading "New monster" or "Edit monster" (MonstersTab.tsx:238)
- [ ] "Name" (MonstersTab.tsx:239)
- [ ] "Minion (no HP: any damage kills it)" checkbox (MonstersTab.tsx:243)
- [ ] "Level" (placeholder "1/2"; fractions allowed) (MonstersTab.tsx:248)
- [ ] "HP" (hidden for minions) (MonstersTab.tsx:252)
- [ ] "Size" (starts as "medium") (MonstersTab.tsx:258)
- [ ] "Armor" dropdown: "None", "Medium (−10)", "Heavy (−20)" (MonstersTab.tsx:264)
- [ ] "Speed" (placeholder "6") (MonstersTab.tsx:272)
- [ ] "Saves" (MonstersTab.tsx:276)
- [ ] "Legendary?" dropdown: "No", "Legendary", "Solo" (hidden for minions) (MonstersTab.tsx:283)
- [ ] "HP per hero" and "Last Stand HP per hero" (only when Legendary or Solo) (MonstersTab.tsx:291)
- [ ] "Last Stand HP (fixed)" (hidden for minions) (MonstersTab.tsx:303)
- [ ] "Abilities (one per line: “Name. What it does”)" text area (MonstersTab.tsx:311)
- [ ] "Notes and tactics (optional)" text area (MonstersTab.tsx:315)
- [ ] "Group (optional)" (placeholder "Kobolds") (MonstersTab.tsx:320)
- [ ] "Type (optional)" (MonstersTab.tsx:324)
- [ ] "Source (optional)" (placeholder "GMG p.28") (MonstersTab.tsx:329)
- [ ] "Save monster" button (disabled without a name) and "Cancel" (no confirmation; typed changes are dropped) (MonstersTab.tsx:335)
- [ ] Error banner "Check the name, and the level (a number like 4, or a fraction like 1/2)." when it can't be saved (MonstersTab.tsx:217)

## Campaign tab (`src/ui/gm/CampaignTab.tsx`)

### Name and files
- [ ] "Campaign name" box (max 80), saved as typed (CampaignTab.tsx:38)
- [ ] Note "A campaign needs a name, so the old one is kept." when emptied (CampaignTab.tsx:45)
- [ ] "{n} monsters · {n} encounters. Everything autosaves on this device; the campaign file is your backup and how you move it to another computer." (CampaignTab.tsx:56)
- [ ] "Save campaign file" button: downloads the campaign (with the copies of players' heroes) and marks it saved (CampaignTab.tsx:60, CampaignTab.tsx:28)
- [ ] Status "Saved {file name}." (CampaignTab.tsx:33)
- [ ] "Load campaign file" button: file picker for .json (CampaignTab.tsx:63)
- [ ] "There are changes since the campaign file was last saved." when unsaved (CampaignTab.tsx:78)
- [ ] Error banner with the file's problem when it isn't valid (CampaignTab.tsx:81)

### Review panel: a monster file was picked
- [ ] "This is a monster file: {n} monsters ({a} new, {b} replacing ones with the same id)." (CampaignTab.tsx:84)
- [ ] "⚠ {n} couldn't be read and will be left out: {names}…" (CampaignTab.tsx:88)
- [ ] "Add them" button; then "Loaded {n} monsters." and the same older-copies offer as on the Monsters tab (CampaignTab.tsx:93, useOlderCopies.ts:18)
- [ ] "Cancel" button (CampaignTab.tsx:107)

### Review panel: a campaign file was picked
- [ ] "{name}: {n} monsters, {n} encounters, saved {date and time}." (CampaignTab.tsx:114)
- [ ] "⚠ The file's fingerprint doesn't match its contents (it was edited or damaged). It is still valid." (CampaignTab.tsx:118)
- [ ] Error banner "⚠ This file is older than the campaign on this device: the file is change {n} ({date}), this device has change {n} ({date}). Loading it loses the newer changes unless you bring them back below." (CampaignTab.tsx:119)
- [ ] "This is a different campaign from the one on this device ({name})." (CampaignTab.tsx:124)
- [ ] "Loading replaces the campaign on this device. [This device has changes that aren't in any saved file.] The current one is kept as a backup you can bring back below." (CampaignTab.tsx:129)
- [ ] "Replace with the file" button; then "Loaded {name}."; hero copies in the file are kept where newer than this device's (CampaignTab.tsx:132)
- [ ] "Keep this device's" button (cancels) (CampaignTab.tsx:146)

### Backups
- Only when a previous campaign is kept
  - [ ] "Bring back the previous campaign" link with confirmation "Swap the current campaign with the backup kept before the last load?" ("Swap" / "Cancel") (CampaignTab.tsx:154)
  - [ ] Status "Backup restored (the other copy is now the backup)." or "The backup couldn't be read." (CampaignTab.tsx:159)
- Only when this device kept campaigns it couldn't read
  - [ ] Note "Campaigns this device had saved but couldn't read (kept so nothing is lost). Download one to keep it safe or to report the problem:" (CampaignTab.tsx:170)
  - [ ] One download link per copy: "Kept {date and time}" with "(saved by version {v})" and ": {reason}" (CampaignTab.tsx:174)

## Settings tab (`src/ui/gm/SettingsTab.tsx`)

- [ ] Foldable "Monster rolls" section; open/closed remembered on this device (SettingsTab.tsx:16, SheetSection.tsx:11)
- [ ] Text "How a monster's roll starts out. You can still change it on each roll (Show to, Options)." (SettingsTab.tsx:17)
- [ ] "Show to" dropdown: "GM only" (default), "Everyone", "Only me"; remembered on this device (SettingsTab.tsx:18, prefs.ts:29)
- [ ] "3D dice ({tray name})" checkbox for monster rolls, off by default, remembered on this device; only shown when a dice tray extension is in the room (SettingsTab.tsx:33)

## Remembered between sessions (GM tools)

- [ ] On this device and in the campaign file: campaign name, monsters, encounters (hero levels, monster counts, armor numbers), the running fight (round, order, HP, armor, conditions, Acted marks, Legendary turns, Last Stand, defeated, token links, what tokens show) (campaign.ts:232)
- [ ] On this device only: default "Show to" for monster rolls (prefs.ts:8)
- [ ] On this device only: 3D dice for monster rolls (DiceTray.tsx:11)
- [ ] On this device only: open/closed state of the tracker's "Actions", "Token", "Conditions" sections and the Monsters tab's "Actions" and "Notes and tactics" sections (FightSection.tsx:8)
- [ ] On this device only: open/closed state of Settings' "Monster rolls" section (SheetSection.tsx:3)
- [ ] Not remembered: current tab, open tracker row, Adv/Dis, the roll sheet's "Show to", search text, picked heroes, undo history, the "Add someone to the fight" and "Rolls" folds (GmHome.tsx:108, TrackerTab.tsx:448)

---

# Appendix: first observations (for step 2; from reading the code, not yet checked with the user)

Things that looked buried, unlabelled, inconsistent or confusing while writing the inventory. Step 2 checks these
in the running app and adds the user's and players' own complaints, which come first.

## Found: a feature with no controls
- The tracker's "Show to players" reveal tick boxes were removed in v0.8.10 (too much scrolling), but the players'
  "Creatures" card, the reveal sync and `setReveal` are still there. Nothing in the UI can reveal a creature's
  name, status, conditions or abilities any more; the card can only show reveals saved in older campaign data.
  The token "Name" tick box (opened row → Token) is now the only thing that decides whether players are told a
  monster's name, including on rolls shown to Everyone (v0.9.41), and nothing on screen says so. Needs the
  user's decision: bring reveal controls back in the new layout, or retire the card.

## Start screens, wizards, rolls
- The roll window ignores Escape and Enter; confirmation dialogs handle both. HP, Wounds and Rest dialogs also
  ignore Escape.
- New hero wizard: step buttons are bare numbers 1–8; "Start over" clears everything with no confirmation and
  sits beside "← Characters"; that link lands on a screen titled "Main menu".
- Welcome, About and the update banner say "Nimble Bear"; only a small badge says Lab.
- Settings is split three ways: colour scheme at the bottom of the Main menu, 3D dice in the roll window, monster
  roll defaults in GM tools → Settings (a tab with one section).
- Storage check is three levels down (About & license → About → Storage check).
- Snapshots confirms inline ("Restore"/"Bring back"); everything else uses the confirm dialog.
- Level up: after rolling HP both buttons are disabled with no explanation; "← Cancel" is a small link at the top.
- "Show to" resets each roll (by design) but the "3D dice" tick beside it is remembered and only appears when
  Dice+ is in the room.

## Character sheet
- "Save character file" and "End session" are only inside the panel behind the Saved/Unsaved pill; the other
  backup controls are on the Hero tab. "Copy as text" reports into that usually-closed panel.
- "Class abilities" (with Roll/Use buttons) is on the Abilities tab; attacks, spells and reactions are on Combat.
  Non-combat ability buttons are deeper still, inside folded Features groups.
- "Situations" (switches that change roll bonuses) sits at the bottom of Conditions.
- Per-spell choices (upcast mana, Hexbinder Diminution) hide inside the unfolded spell and reset on leaving the tab.
- Header chips look alike but behave differently: Defense (tooltip only), Wounds (dialog), resources (−/+),
  conditions (display only; edited at the bottom of Combat). Only a "±" hints that the HP bar is a button.
- Heroic Actions mixes behaviours: "Move" spends an action, "Attack ↓"/"Cast ↓" only scroll, "Assess ▾"/"Grapple ▾"
  open menus that don't close on Escape or an outside click; "Break free" is inside the Grapple menu.
- Deflect! (affects reactions) is set on the Hero tab under "Table rules & adjustments".
- Folding memory is uneven: sections remembered per device across all heroes, the tab per hero, spell tiers and
  feature groups not at all. Gear has no sections.
- Gear: −/+ hidden in the unfolded row; "−" at 1 deletes without asking (undo only); no empty states; languages
  "you can learn N more" has no control.
- The GM's read-only view hides buttons by CSS class names (styles.css), so restyled buttons could reappear there.
  Any redesign must re-check read-only mode.

## GM tools
- "Show to" lives in three places with different lifetimes (Settings default, roll sheet, roll dialog).
- Advantage is two controls: the tracker's "Adv/Dis" stepper (±6, resets when the row closes) and the roll
  dialog's "Advantage" −/+ (no limit, different wording).
- Icon-only or unexplained controls: header "↶", the armor box "🛡️" beside "Ignore 🛡️", damage box syntax
  ("12+7", "18!", negative heals) explained only in a tooltip; no healing control.
- "Mark as acted" needs a row opened, and only one row opens at a time; legendary monsters show "Turn n/N" there.
- Row actions are scattered: "Sheet" outside the fold, "Link"/"🔗 Find" on the folded row, "Unlink" inside Token.
- Adding to a running fight is spread over a closed fold at the bottom (where blank HP silently means "hero"),
  an "Add them" link, and the Party tab's "Add to tracker"/"Add to fight".
- Encounter "Run it" hero picks aren't saved; hero levels for the budget are a separate box.
- Editing is inconsistent: names save per keystroke, armor on Enter/blur, the monster form has Save/Cancel with no
  warning on dropped edits. A monster file loads at once on Monsters but through a review panel on Campaign.
- The header "Saved/Unsaved" badge means the campaign file, not autosave.

---

# Changes log (where things moved)

## v0.9.44, slice 1: the Play tab (layout A)
- Tab "Combat" is now "Play". Its sections are groups under four chips: My turn, Reactions, Always on, Out of combat.
- "Class abilities" (Abilities tab) → Play: class actions (My turn), class reactions (Reactions), passives (Always on).
- Use buttons of out-of-combat features (Abilities tab → Features) → Play → Out of combat.
- "Afflictions" section → inside Hex's card (My turn → Attacks), with its rule shown (no separate Rules link).
- Spell tier folds → plain tier headings; reaction spells → Reactions; casting-time spells → Out of combat.
- Conditions, Situations and the wound-hook note → Always on.
- Row meta "1d4 · 1◆", "T1 · 1 mana · 1◆" → labelled badges.
- Reaction buttons named by the reaction → a card each with a "Take" / "✓ Taken" button (same accessible names).
- Removed on purpose: "Attack ↓" and "Cast ↓" (scroll shortcuts); "Attack ✓" is now "Attacked ✓ · the next is rushed"
  on the Attacks heading. Folding and remembering the Play tab's sections (the chips replace it).
- Added: Assess/Grapple menus close on Escape or a tap outside; a key under the cards.

## v0.9.45, slice 2: sheet header, Reference tab, Creatures card
- Header: "←" → "← Menu"; "↶" → "↶ Undo"; "● Unsaved" / "✓ Saved" → "Save file ● not saved" / "Save file ✓ saved"
  (opens the same Saving panel); "🛡 N" → "Defense N". The name has its own line.
- Tab "Abilities" → "Reference". The "Features" fold and the per-source folds → plain headings; rows still open.
  The Languages line → a "Languages" heading.
- Added: a "You have a choice to make" banner on the other tabs when a pick is open.
- Removed on purpose (user decision 2026-12-12): the players' "Creatures" card on the Play tab, and the GM tools
  sending the reveal board to the room.

## v0.9.46, slice 3: Skills, Gear, Rolls, Hero, Rest dialog
- All four tabs: folding ◆ sections → plain headings (folding and its remembered state removed on purpose).
- Skills: "▲ advantage · ▼ disadvantage" legend → the words on each stat card, with "Save +N"; the facts line
  (Speed · Initiative · Size · Save DC · KEY) → labelled chips.
- Gear: the slots line → the "Carried" heading; "−" / "+" → "− One fewer" (or "− Drop it") / "+ One more";
  "Add an item" and "Gold (gp)" → groups "Add an item" and "Money".
- Rolls: the roll log's intro line → the heading's note.
- Hero: overrides table → two columns; Backups buttons each gained a line of explanation; order is now
  Snapshots, Copy as text, Remove from this computer.
- Rest dialog: one paragraph and a row of buttons → "Field Rest" and "Safe Rest" boxes; "Dice" → "Hit Dice to spend".

## v0.9.47
- Reference and Gear rows → cards like the Play tab's (styling only).

## v0.9.48, slice 4: GM tools, part 1
- Header: "← Characters" → "← Menu"; "↶" (shown only when there was something to undo) → "↶ Undo" (always shown);
  the Unsaved / Saved badge → a "Campaign file ● not saved / ✓ saved" button that opens the Campaign tab.
- Tabs: filled current tab → the sheet's underlined tab.
- Party: "No heroes open right now…" → the "Heroes in play" heading and its note; "Other heroes" keeps its name.
- Monsters: the count line (shown past 6 monsters) → the "Your monsters" heading's count (always shown).
- Campaign: one run of controls → groups Campaign, Campaign file, Backups on this device.
- Settings: folding "Monster rolls" section → plain heading.

## v0.9.49, slice 5: GM tools, part 2 (Tracker, Encounters)
- Tracker: "Name · Round N" line → heading; group labels → the sheet's headings; "Ignore 🛡️" → "Ignore armor";
  "🛡️" before the armor box → "Armor"; "🛡️ N" on a folded row → "Armor N"; "↑" / "↓" → "↑ Up" / "↓ Down";
  the folding "Rolls" list → a "Roll log" heading (folding removed on purpose).
- Encounters list: + "Your encounters" heading and count; rows → cards.
- Encounter editor: "Monsters" and "Run it" → the sheet's headings (Monsters shows the total); + "Encounter"
  heading; the bare count between − and + gained the label "How many".

## v0.9.50, slice 6: main menu, new-hero wizard, level-up
- Main menu: "+ New hero", "Load character file", "Paste character file" → group "Add a character";
  the "Snapshots and deleted characters" link → a card in group "Backups"; the dashed "GM tools: encounters,
  combat tracker, monsters and campaign" button → a "GM tools" card in group "GM Tools"; hero rows → cards
  that also show the class.
- New hero: "← Characters" → "← Menu"; step buttons "1"…"8" → "1 Class"…"8 Name & review";
  "Back" / "Next" → "← Back: <step>" / "Next: <step> →"; "Saves STR▲ DEX▼" → "Saves: advantage on STR,
  disadvantage on DEX"; badge "Key" → "Key Stat"; + "Step N of 8" line.
- Level up: the "Confirm level N" button moved to a bottom bar beside a second "Cancel".
- Snapshots, About, Storage check: "← Back" link → the header's "← Back" button.

## Audit, 2026-12-13 (v0.9.51): the inventory against the code
Result: of the ~910 items, none lost a control or a handler. Found and fixed: the Use button and counter of an
Affliction with its own ability (Doomed), the source tag and limited roll bonuses of a feature that only gives an
attack (Hex), two stale labels ("Abilities tab", the hero viewer's "Combat" tab).

Moves and changes the log above left out:
- Play: counter-only reactions (Pocket Sand, Escape Plan, Play the Odds, That's Not What Happened, Spitecurse,
  Bind Malady) are under Reactions (v0.9.44–0.9.50 had them under Always on).
- Play: a spell's mana badge shows the cost after Diminution; the per-row "cantrip" / "utility" / "T n" labels
  are the tier headings; "Mana · Highest tier · schools" is on the My turn Spells heading only.
- Play: Situations and the wound note are their own "Situations" group under Always on (they left Conditions);
  "From ancestry & background" is a subheading under Always on only; empty states "No attacks yet." / "Nothing yet.".
- Reference: every source group is open (before, only Class); "Lv N" → "Level N"; + an intro line.
- Gear: + "Nothing carried yet.", a tap hint, "You carry N."; "ready/worn" → "Ready/Worn".
- Skills: + "· key" on Key Stats.
- GM header: the saved / not saved button is hidden while a campaign from a newer version is blocked.
- Party: "+N temp" → "+N temp HP". Tracker: "No fight running." is a heading. Encounters: "← All encounters"
  is a button.
- Still there on purpose: the monster editor form (New monster / Edit monster). Only the experimental builder
  wizard was removed (v0.9.43).
