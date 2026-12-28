# Handover: picking up Nimble Bear with a new assistant

Written 2026-12-26 so that another AI model (or a person) can continue development and upkeep from this folder alone. Nothing here depends on earlier chat history.

## 1. What this is

Nimble Bear is a character sheet and GM toolkit for the tabletop RPG Nimble 2, running as an extension inside Owlbear Rodeo (a virtual tabletop). It is a personal tool for one gaming group. The owner is the group's GM.

Two versions are live, built from two branches of one repository (https://github.com/krunklewitz/nimble-bear, hosted on GitHub Pages):

| Version | Branch | Live at | State on 2026-12-26 |
|---|---|---|---|
| Nimble Bear (the one the group plays with) | `main` | https://krunklewitz.github.io/nimble-bear/ | v1.6.0 |
| Nimble Bear Lab (experiments, own storage) | `lab` | https://krunklewitz.github.io/nimble-bear/lab/ | v0.9.75 |

They run the same code. Lab has its own names, browser storage and Owlbear keys, so trying something in Lab can never touch the group's real characters. `CLAUDE.md` section "Two versions" has the details.

## 2. Read these, in this order

1. `CLAUDE.md` (also reachable through `AGENTS.md`): the hard rules. They apply to any model, not only Claude.
2. This file.
3. `docs/PROGRESS.md`: the changelog. Nimble Bear releases are headings at the top; under "Lab branch" there is one line per Lab version, newest last (Nimble Bear v1.0.0 to v1.2.3 are recorded there as "merged into main" lines). Older sections below are history. It is the best record of why things are the way they are.
4. `docs/DESIGN.md`: the approved design (architecture in §3, content schema in §4, save file in §5, decisions in §11).
5. `docs/RULES_QUESTIONS.md`: every place the rulebooks were unclear, with the reading the app uses and the GM's rulings (RQ-001 to RQ-070, plus a short RQ-R series). "Status: unverified" means the app uses the stated reading and the GM has not ruled on it; the app works either way, and a ruling only changes it if the GM disagrees.
6. `nimble-sheet-prompt.md`: the original requirements.

Other documents: `docs/SOURCE_INDEX.md` (which PDF and pages each piece of game data came from), `docs/AUTOMATION.md` and `docs/COVERAGE.md` (what the sheet automates), `docs/EXTRACTION.md` (how monster data is extracted, local only), `docs/LAYOUT_*.md` (history of the layout work).

## 3. Working with the owner

These are standing preferences the owner has stated. Treat them as rules.

- **Explain plainly.** The owner is a GM, not a developer, and is new to Git, Node and GitHub. Say what a step does in everyday words. Ask before installing anything. Never ask for passwords or tokens in chat.
- **Lab first.** All work happens on `lab` and is deployed to Lab. `main` (Nimble Bear) changes only when the owner says so for that specific release. An earlier yes does not carry over to the next release.
- **Audit before reporting.** Before telling the owner something is done, and before deploying, have a separate reviewer with no prior context check the work (in the code and, where it matters, in the running app), then fix what it finds. In the report, say what was checked and what was not. **Audits must verify intended execution against the Nimble 2 rules and class PDFs, not just UI wiring:** confirming that a button opens a dialog or does not crash is not enough—verify that what each card displays, costs, and actually rolls/executes matches the game rules and the class mechanics (`tests/cardExecution.test.tsx` enforces card-to-roll execution across all classes).
- **No "FYI" notes on the sheet.** Class data carries helper sentences (`manualNote`). They are deliberately not shown to players, and players' sheets never say "by hand" (a test enforces it). If a note describes a step the player must take for the ability to work correctly, make the app do it instead: tick the option, charge the cost, add a counter, a roll button or a reminder in the right window. Only the Songweaver's notes have been reviewed this way; see §9.
- **Card text is the book's text.** Rules text is verbatim from the PDFs. Where a hero's later features change a number or word in it, use the `now` mechanism (§6) rather than rewriting it.
- **Look and wording.** No alternating coloured boxes with thick outlines; follow the Play, Rolls and Hero tabs. Every option in the roll window reads "Name: what it does to the roll, plus any condition". Hero rolls start shown to everyone; monster rolls start GM only.
- **Reviewers must not upload files into the app.** Browser file uploads raise a permission prompt for the owner each time. Build test heroes with the app's own screens or the "Paste character file" box.
- **Reporting.** Lead with what changed and whether it is live. Give manual test steps. List what was not done. Ask one clear question when a decision is needed.
- The owner decided the app stays a personal tool: no public guide or marketing page (a local branch `guide-page` exists; do not push it).

## 4. Setting up on this computer (Windows)

Already installed: Git, Node (LTS), Poppler (`pdftotext`, `pdftoppm`) and qpdf. In a new PowerShell window refresh PATH first:

```powershell
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
```

Then, from this folder:

- `npm install`: only needed after a fresh copy or when `package.json` changes.
- `npm run dev`: the app at http://localhost:5173 with practice data in the browser (nothing to do with the group's real data).
- `npm run check`: type check, lint, all tests and a build. This is the gate for every change. It takes a few minutes; tests can time out if the computer is busy with something else, so rerun before believing a timeout.

Pushing to GitHub uses the owner's saved Git sign-in. If a push asks for credentials, stop and ask the owner to sign in.

## 5. Where things are

| Path | What it holds |
|---|---|
| `src/data/content/` | All game data as JSON: `classes/` (ten classes, each with a `-subclasses.json`), `spells/`, `core/` (ancestries, backgrounds, gear, boons, conditions, defaults) |
| `src/data/schema.ts` | The definition of that JSON (Zod). Every field is commented with the ability it was added for. This is the reference for what data can express |
| `src/rules/` | Pure TypeScript rules: `derive.ts` (character → sheet), `play.ts` (spending, resting, combat), `build.ts` (creation, level-up, changing picks), `combat.ts`, `formula.ts`, `currentText.ts`, `persistence/` (save format and migrations) |
| `src/app/` | Glue without React: `rolls.ts` (what a roll is and what options do to it), `cardCost.ts` (the cost bubbles), character library, campaign |
| `src/platform/` | The only code that touches Owlbear, files or browser storage, with mocks for tests. `variant.ts` holds the dice-roller switch |
| `src/ui/` | React screens: `sheet/` (Play, Gear, Rolls, Hero tabs in files of those names; the Reference and Skills tabs are both in `AbilitiesTab.tsx`), `gm/` (GM tools), `RollDialog.tsx`, wizards |
| `tests/` | Vitest tests. `tests/helpers/heroes.ts` builds heroes of every class and level; `tests/fixtures/saves/vN/` are old save files kept forever |
| `scripts/` | `to-nimble-bear.mjs` (turns a Lab checkout into Nimble Bear), `extract-monsters.mjs`, `automation-report.mjs`, `class-data/songweaver.mjs` (§6) |
| `.github/workflows/` | `deploy.yml` builds both branches and publishes; `lab-push.yml` starts it when `lab` is pushed |
| `reference/` | The rulebook PDFs. **Local only, never committed.** The only allowed source of rules |
| `private/` | Monster data extracted from the books. **Local only, never committed or deployed** |

ESLint enforces the layering: `rules/` imports no React, SDK or storage; `ui/` contains no rules logic (it may call rules functions).

Local scratch files, ignored by Git: `.audit/` (review notes and test heroes), `.claude/` (local tool settings), `tsconfig.tsbuildinfo`. Local branches named `nimble-bear-*` are left over from past releases and can be ignored. `docs/AUTOMATION.md` is written by `node scripts/automation-report.mjs`; rerun it after changing a feature's automation level. The Node version is in `.nvmrc`. `src/platform/variant.ts` `DICE_ROLLER` chooses between the built-in dice (in use) and the Dice+ extension (see `CLAUDE.md`).

## 6. How class data works

A class is data only. There is no class-specific code anywhere; when a class needs something the data cannot say, a general field is added to the schema and the engine, named for what it does.

- A **feature** has verbatim `text`, a `source` (file, version, PDF page, printed page, status), an `automation` level and `effects`.
- **Effects** include: `stat` changes, `resource` (a counter), `grant` (an action with a button), `rollOption` (a tick box or automatic change in the roll window), `choice` (a pick from a pool, spells or stats), `spells`, `hook` (a reminder tied to an event such as Initiative or a rest), `replace`.
- **`now`** on a feature, action or spell replaces a printed number or word with what applies to this hero (Galeforce Strike's die, "Poisoned" instead of "Taunted" for a Herald of Torment). The Reference tab keeps the printed text.
- **`opens`** on an action makes its button open another roll with options ticked (Opportunistic Snark), or roll a skill check that pays for the ability (Stompy), optionally with a damage line (`damagePlus`).
- Resources can refill into another (`regainsInto`), be dice pools, or show only while held (`onlyWhenHeld`, Gran Gran's pastries).

To add or change game data:

1. Read the PDF pages with `pdftotext -f N -l N -layout` and compare tables against page images from `pdftoppm`. Pages are two-page spreads: PDF page n is printed pages 2n−2 and 2n−1 (Monsters & More differs from PDF page 39 on; see `CLAUDE.md` and trust the page footer). Never write rules from memory.
2. Copy text verbatim, with a source note. Unclear rule → add an entry to `docs/RULES_QUESTIONS.md`, mark it unverified, and ask the owner.
3. Register new files in `src/data/content.ts`; add the class to `tests/helpers/heroes.ts`.
4. Add tests in the style of `tests/songweaver.test.ts` (quick builds from the book, every level 1 to 20, each special mechanic).

The Songweaver's three data files are written by `scripts/class-data/songweaver.mjs` (run `node scripts/class-data/songweaver.mjs` from this folder; it reproduces the committed files exactly). Change the script and rerun rather than editing those JSON files by hand, or the next run will undo the edit. The other nine classes are edited directly in their JSON.

## 7. The routine for a change

1. Work on `lab`. Make the change with tests.
2. For anything users will see: raise the version in `package.json` (the app compares it with the live manifest and shows an Update banner; GitHub Pages caches the page for 10 minutes) and add a line to `docs/PROGRESS.md` under the Lab section, updating the version in that section's heading.
3. `npm run check` must pass. Do not weaken tests to get there.
4. Independent review (§3), then fixes, then `npm run check` again.
5. Commit (stage files by name or with `git add -u`, not `git add .`) and `git push origin lab`. Deploying to Lab needs no approval from the owner; it is how they test. The deploy takes two to four minutes. Confirm with https://krunklewitz.github.io/nimble-bear/lab/manifest.json and confirm https://krunklewitz.github.io/nimble-bear/manifest.json did not change.
6. Report to the owner with manual test steps and stop for approval before starting the next piece of work.

If you cannot start a separate reviewer, say so in the report and review your own change against the book text and the tests line by line; do not claim an independent review happened.

If a deploy does not appear after ten minutes, look at the Actions tab of the GitHub repository. Each deploy builds both branches, so a failing check on `lab` also blocks `main`.

**Publishing Lab to Nimble Bear** (only on the owner's say-so for that release):

```
git checkout -b nimble-bear-X.Y.Z lab
node scripts/to-nimble-bear.mjs X.Y.Z
npm run check
git add -u && git commit -m "Nimble Bear vX.Y.Z: ..."
git checkout main && git merge --ff-only nimble-bear-X.Y.Z && git push origin main
git checkout lab && git merge -s ours main -m "Merge main (Nimble Bear vX.Y.Z names and keys) into lab, keeping lab" && git push origin lab
```

Before the first command: commit the `docs/PROGRESS.md` and `CLAUDE.md` updates on `lab`, and make sure `git status` is clean and `lab` is pushed. If `npm run check` fails on the release branch, or `--ff-only` refuses, stop: `main` has not changed; go back to `lab` (`git checkout lab`), delete the release branch and find out why. This recipe is the current one; `CLAUDE.md` describes the same result in words.

To undo a bad Nimble Bear release, ask the owner first, then publish the previous good state as a new, higher version (never rewrite `main`'s history; players' browsers only update when the version goes up).

Urgent fixes: make them on `lab`, test in Lab, and publish as above. Only fix directly on `main` if the owner asks for that, and then merge `main` into `lab`.

The last line records the release on `lab` without bringing Nimble Bear's names and keys into it. Before cutting the branch, add the release to the top of `docs/PROGRESS.md` and update `CLAUDE.md` if the scope line changes. A fix made on `main` is brought to `lab` by merging `main` into `lab`, never the other way round without the owner's yes.

## 8. Things that must not break

- **Persistence is the top priority.** Every change autosaves; the character file is the durable copy; never overwrite newer data without asking; snapshots are taken before load, level-up and migration.
- **Save format.** A change to what a character file stores needs: a bump of `CURRENT_SCHEMA_VERSION`, a new entry in `MIGRATIONS`, the old fixture kept in `tests/fixtures/saves/vN/`, and a new one generated with `UPDATE_FIXTURES=1`. New content ids and new resource ids are not save format changes (`play.resources` accepts any id).
- **No rulebook PDFs or monster data in the repository or the build.** `tests/private-monsters.test.ts` and `.gitignore` guard this.
- **Owlbear SDK calls** are checked against https://docs.owlbear.rodeo/extensions/ before use (read it in a browser; automated fetches are refused).
- Scope: desktop Chrome only; no homebrew; no multiclassing.

## 9. Where things stand

Done and live in both versions: ten classes (The Cheat, Hexbinder, Shepherd, Zephyr, Commander, Mage, Oathsworn, Berserker, Hunter, Songweaver) at levels 1 to 20 with subclasses; the sheet (Play, Reference, Skills, Gear, Rolls, Hero); built-in dice with roll cards over the map; GM tools (encounters, combat tracker with one-tap monster rolls, monsters from local files, campaign file).

Open, for the owner to decide:

- **Other classes' hidden notes.** The nine older classes have `manualNote` sentences written before the "automate instead" rule (§3). They have not been reviewed for steps the buttons do not cover. Offered to the owner on 2026-12-26; no answer yet.
- **Rules questions the GM has not ruled on.** The newest are the Songweaver's: RQ-069 ("1 Action" printed on Heroic Ballad and Rhapsody of the Normal) and the thirteen readings under RQ-070 (among them the second school list, whether "party members" and "friendly creatures" include the Songweaver, Songwoven Blade's "all other effects", who rolls Tormented Mind's attack, Rhapsody's "4+" read as the Primary Die, Quick Wit charges spent first, when Perform! may be used). About thirty older entries in `docs/RULES_QUESTIONS.md` are also marked unverified: the app has used those readings in play for weeks without objection, so raise one only when it comes up or the owner asks for the list.

Known gaps, left on purpose or not yet done:

- Herald of Legends: the app does not track which Legends are on the battlefield, so any Exert can be pressed at any time. Doing it properly needs new saved state.
- Song of Rest's +1 per Hit Die is a reminder only.
- Gran Gran's pastries are cleared when Initiative is rolled; the book's 10-minute expiry is not timed. Eating a pastry when there is nothing to recover still uses it, without a warning.
- Stompy's damage line shows in the roller's own window, not on the roll card other players see.
- "Change your picks" on the Reference tab can be used at any time; the book ties it to a Safe Rest or a level-up depending on the class.
- App-wide oddities noticed in reviews: an Initiative roll of natural 1 is labelled "miss"; the level-up screen lists a placeholder "Subclass" feature; a roll toast can linger on the level-up screen.
- Nothing in the 1.6.0 release was tried inside an Owlbear room before publishing; it was checked by tests and in the local practice app.

## 10. Checking things on screen

`npm run dev`, then open http://localhost:5173. The practice app stores heroes in the browser for that address only. To get a high-level hero quickly, write a throwaway test outside the repository that calls `heroes("class.songweaver", 1, 20)` from `tests/helpers/heroes.ts` and writes `JSON.stringify({ format: "nimble-bear/character", schemaVersion: 2, appVersion, savedAt, checksum: "", character })` to a file (open any file saved with the app's "Save file" button to see the exact shape), then load its text through Main menu → "Paste character file". A file made this way shows a checksum warning; press "Load it". Things that only exist inside Owlbear (roll cards over the map, token overlays, room sharing between GM and players) cannot be checked locally: ask the owner to try them in a room, in Lab.
