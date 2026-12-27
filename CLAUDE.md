# Nimble Bear (Owlbear Rodeo extension for Nimble 2)

Read first: `docs/HANDOVER.md` (how to pick this project up, the routine for a change, what is open), `nimble-sheet-prompt.md` (requirements, decides what gets built), `docs/PROGRESS.md` (where we are), `docs/DESIGN.md` (approved design).

## Hard rules
- Rules and game data come only from PDFs in `reference/`, with a source note (file, version, PDF page, printed page). Never from memory. Unclear → `docs/RULES_QUESTIONS.md`, mark `unverified`, ask.
- `reference/` and `private/` are git-ignored. Never commit, upload or deploy them. No monster data in the public build.
- Read PDFs in page ranges (`pdftotext -f N -l N -layout`). Pages are 2-page spreads: PDF n = printed 2n−2/2n−1 (Monsters & More: PDF 2–38 the same, PDF 39 on 2n−6/2n−5; trust the footer). Spot-check tables against `pdftoppm` images.
- Persistence is the top priority: every change autosaves; the character file is the durable copy; never overwrite newer data without asking; snapshots before load/level-up/migration.
- Layers: `rules/` pure TS (no React/SDK/storage); `platform/` is the only code touching Owlbear, files or storage (with mocks); `app/` is glue with no React (character library); `ui/` has no rules logic. ESLint enforces these.
- Save format changes: bump CURRENT_SCHEMA_VERSION, add MIGRATIONS[n], keep old fixtures in tests/fixtures/saves/vN/ forever, regenerate the new one with UPDATE_FIXTURES=1.
- Check Owlbear SDK APIs against https://docs.owlbear.rodeo/extensions/ before use (WebFetch gets 403; use the browser).
- One phase at a time. Gate: typecheck, lint, tests, build, commit, manual test steps, then stop for approval. Don't weaken tests.

## Scope decisions (see DESIGN.md §11)
- Classes: The Cheat, Hexbinder, Shepherd, Zephyr, Commander (added 2026-12-10 at the user's request), Mage (added 2026-12-11 at the user's request), Oathsworn, Berserker, Hunter (added 2026-12-15 at the user's request), Songweaver (added 2026-12-24 at the user's request; in Nimble Bear since v1.6.0, 2026-12-26); more later via data. No homebrew, no multiclassing.
- Desktop Chrome only. No mobile work. GitHub Pages hosting.

## Two versions (since 2026-12-05)
- `main` = Nimble Bear, the version in use: https://krunklewitz.github.io/nimble-bear/. Since v1.0.0 (2026-12-10, user's say-so) it runs Lab's code (now v1.6.0 = Lab v0.9.75) with main's name, storage (IndexedDB `nimble-bear`, `nimble-bear:` keys) and Owlbear keys (`com.krunklewitz.nimble-bear`). Fixes only unless the user says otherwise.
- `lab` = Nimble Bear Lab, UI experiments (inspired by Nimble Fray's tracker): https://krunklewitz.github.io/nimble-bear/lab/ (manifest at lab/manifest.json). Its own storage (IndexedDB `nimble-bear-lab`, `nimble-bear-lab:` keys) and Owlbear keys (`com.krunklewitz.nimble-bear-lab`), so it never touches real data; move data by campaign/character file.
- Dice: `src/platform/variant.ts` `DICE_ROLLER` is the one switch. `"built-in"` = dice in the window plus roll cards over the map (background script); `"dice-plus"` = dice thrown in the Dice+ tray, no dice in the window, no background script. Tests cover both through the platform's `diceTray`, so they pass with either value. Both versions use `"built-in"` since Nimble Bear v1.3.0 (2026-12-13, the user's choice; Dice+ is no longer needed in the room). `node scripts/to-nimble-bear.mjs <version> [dice-plus]` turns a branch cut from lab into Nimble Bear (names, keys, badge, version; optionally the Dice+ variant).
- Every deploy builds both branches (.github/workflows/deploy.yml); a push to lab starts it on main (lab-push.yml). A failing lab check blocks main's deploy too.
- Bring main fixes into lab by merging main into lab, never the other way without the user's say-so. When Lab work is brought into main: fast-forward main to lab, then one commit putting back main's names and keys (replace `nimble-bear-lab` with `nimble-bear`, the "Nimble Bear Lab" titles and manifest description, drop the Lab badge in App.tsx); then on lab run `git merge -s ours main` so that commit never flows back into lab.

## Deploying
- Bump package.json version for every user-visible deploy: the app compares it with the live manifest.json and shows an Update banner. GitHub Pages caches index.html for 10 minutes (max-age=600), so without a version bump users can keep seeing an old build.

## Environment (Windows)
- Git, Node LTS, Poppler and qpdf are installed via winget. Refresh PATH in new shells: `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`.
- qpdf isn't on PATH: `& "C:\Program Files\qpdf 12.4.2\bin\qpdf.exe"`.
