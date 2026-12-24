# Rules questions

Anything missing, unreadable or ambiguous in `reference/`. Open entries block the data they affect, which stays `unverified` until answered.

## Open

### RQ-001 · Rules version mismatch
**Decision (2026-11-26):** build on the files present; re-check every entry when 3.3 files are added.
The target is Nimble 2.0 / rules 3.3. The files are Core Rules **3.2**, GMG **3.0**, Cheat/Hexbinder/Shepherd **3.0**, Zephyr **3.1**, Monsters & More **v0.1**. Only filenames carry these numbers; inside, the books say only "Second Printing".
Evidence that the gap changes real numbers: Ember Vault's code cites "Core Rules 3.3" and uses a level-up average HP table of d4 2 / d6 3 / d8 4 / d10 5 / d12 6 / d20 10. Core Rules 3.2 p.21 (PDF 11) says d4 +3 / d6 +4 / d8 +5 / d10 +7 / d12 +8. The Cheat quick build (Cheat PDF 9) goes from 10 to 14 HP at level 2, which matches 3.2.
Nimble's blog (2 Nov 2026) says the updated books are in final playtest, with final digital files expected about December 2026.
**Ask:** Do you have the 3.3 files? If so, add them to `reference/`. If not, should we build on 3.2/3.0 now and re-check every entry when 3.3 arrives? (Each data entry records its source file and version, so a diff pass is possible.)

### RQ-002 · Eight core classes are missing
**Decision (2026-11-26):** creation offers only The Cheat, Hexbinder, Shepherd and Zephyr. More classes later, by adding their PDFs and data.
Core p.18–19 (PDF 10) lists 11 core classes. Only The Cheat, Shepherd and Zephyr are present, plus Hexbinder (an expansion hero). Missing: Berserker, Commander, Hunter, Mage, Oathsworn, Shadowmancer, Songweaver, Stormshifter. (Update 2026-12-15: Commander, Mage, Oathsworn, Berserker and Hunter 3.0 were added since. Still missing: Shadowmancer, Songweaver, Stormshifter.)
**Ask:** Do you own the Core Heroes (and any other expansion heroes)? Phase 4 "all remaining classes" can only cover classes whose files are in `reference/`.

### RQ-003 · Required attribution wording differs
- Every PDF's license page, plus the Core Rules and GMG (printed Oct 2026): "…Nimble 3rd Party Creator License. Nimble **TTRPG** © Nimble Co."
- nimbleRPG.com/pages/creators (license v2.0, updated 9 Dec 2025), and the Monsters & More v0.1 draft: "…Nimble 3rd Party Creator License. Nimble © Nimble Co."
The required free-app notice is identical in both.
**Plan unless you object:** use the website's wording exactly, since it is the current published license. Optionally confirm with Nimble Co.

### RQ-004 · Is draft or playtest content "published Nimble text"?
The license allows "any and all published Nimble text" in free apps. Monsters & More v0.1 is a backer-only draft, and the 3.x second-printing files are playtest files sent to backers. Whether a public app may include text from them is a question for Nimble Co. This affects any class text on the public site, so it matters before Phase 3 goes public. Monsters aren't bundled anyway (GM-only file).

### RQ-005 · Initiative with a total below 0
Core p.13 (PDF 7): a single-digit total gives 1 action, 2 digits gives 2, and 20+ (or a natural 20) gives 3. A negative total isn't covered. Planned reading: anything under 10 gives 1 action. `unverified`.

### RQ-006 · Monsters & More is incomplete
v0.1 has placeholder text and blank pages from PDF 102. Plan: don't use it for data until a later version. Use the GMG Bestiary for the Phase 5 encounter builder. `unverified`.

### RQ-007 · Vicious: one extra die per crit, or per exploding roll?
Core p.34 (PDF 18): "Vicious. Roll 1 additional die whenever you roll crit damage." and the sidebar "Every time you roll crit damage, roll the additional Vicious die as well!" Planned reading: one Vicious die with every crit roll (each explosion). Status: unverified.

### RQ-008 · Which weapons are "blades"?
The Core Rules never define it (only flavor text on p.23–24). Used by Hexbinder ("Weapons: Blades, Wands") and The Cheat level 20 Supreme Execution. Not needed until Phase 4. **Answered by the user (table ruling, 2026-11-29):** blades are daggers and swords only: Dagger, Short Sword, Rapier, Longsword, Greatsword. Not Sickle, axes or Glaive. Status: decided (table ruling).

### RQ-009 · What is KEY when a hero's two Key Stats differ?
Core p.7 (PDF 4): "When an ability or spell references KEY, use one of your Key Stats." Planned: use the higher Key Stat (shown, and overridable). Status: unverified.

### RQ-010 · Gambler "All In": what die, and what is "higher than average"?
Cheat PDF 7 (printed 13): "Roll a single All In die; if it rolls higher than average, maximize ALL of your Sneak Attack dice; otherwise minimize them." No die size is given. Planned: roll one die of your Sneak Attack die size; higher than average means above half its max (e.g. 4+ on a d6). Status: unverified.

### RQ-011 · Luminary of the Forge: does Master of Twilight's Necrotic pick become Fire?
Shepherd PDF 7: Flameworker "Exchange knowledge of the Necrotic spell school for Fire." Master of Twilight (L3): "Choose 1 Necrotic and 1 Radiant Utility Spell." Planned: yes, for a Forge Shepherd the Necrotic utility pick becomes a Fire utility pick. Status: unverified.

### RQ-012 · Forge Seasoned Journeyman: scope of the bonuses
"Weaponsmith. Your weapons gain +STR damage" (weapon attacks only, not spells or the spirit?) and "Armorsmith. Your armor gains +STR Defense" (only while wearing armor?). Planned: weapon attacks only; Defense bonus only while wearing armor. Status: unverified.

### RQ-013 · Unarmed Strike damage type
Core p.34: "roll 1d4+STR"; no damage type or properties. Planned: bludgeoning is NOT assumed; shown as "unarmed". Status: unverified.

### RQ-014 · Gnome "Optimistic" reset
Core p.23: "Allow an ally to reroll any 1 die; resets when healed to max HP." Planned: one use, refilled when you're healed to max HP. Status: unverified.

### RQ-015 · Hit Dice with negative STR: can a die heal less than 0?
Core p.16: "A negative STR lowers each Hit Die you expend (e.g., a roll of 5 with −1 STR heals 4)." No minimum is given. Planned: each die heals at least 0. Status: unverified.

### RQ-016 · Armor proficiency: does Mail cover lighter armor?
Core p.32: "Defending while wearing armor without proficiency costs 1 additional action." Shepherd lists "Mail Armor, Shields"; The Cheat lists "Leather Armor". Nothing says Mail proficiency includes Leather or Cloth. Planned: only the listed category counts (a Shepherd in Cheap Hides pays 1 more action to Defend). Status: unverified.

### RQ-017 · What do "Light", "Stack", "Req. N STR" and "(max 2)" mean for equipment?
The weapon and armor tables use them (Core p.33, p.35) but no rule text defines Light (only used by Dual Wielding), Stack, the STR requirement (what happens if you don't meet it), or "+DEX (max 2)" (read as DEX counts up to +2). Planned: Light = can be dual wielded; Stack = items per slot; STR requirement shown as a warning only; max 2 caps DEX. Status: unverified.

### RQ-018 · Spells with an unusual cost or limit
Heart's Fire has "(1/round)" and Alacrity has "(1/turn)" inside their effect text (not encoded as casting limits, unlike Entice's title-line "(1/round)"); Dragonform costs 5 actions (shown as its casting time); Gravecraft has two modes with different costs (only in its text). Planned: shown as text; the player applies them. Status: unverified.

### RQ-019 · The Cheat: "If you roll less than 10 on Initiative, you may change it to 10"
Cheat PDF 3: "roll" could mean the d20 or the total; "may" is optional. Planned: the total is raised to 10 automatically (never worse for the player). Status: unverified.

### RQ-020 · Hexbinder Misery Maker: which "max" goes up?
Hexbinder PDF 3 (printed 5), level 13: "Increase the max number of Afflictions you can apply by 1." The Afflictions rule (printed 6) says "You can Afflict a max of 1 creature at a time with a max of INT different Afflictions", and level 20 Sage of Banes separately says "Hex and Misery apply 1 additional Affliction." Reviewer's reading: the cap becomes INT+1 different Afflictions (not an extra Affliction per Hex). Status: unverified; applied by hand.

### RQ-021 · Hexbinder Familiar "Protective": does it stack with a shield?
Hexbinder PDF 7 (printed 13): "Protective. Acts as a shield that grants +LVL Defense." Hexbinders have no shield proficiency. Planned: +LVL Defense always (the sheet adds it). Status: unverified.

### RQ-022 · Honorseeker Supreme Underdog: is the +1 to 2 stats lost?
Cheat PDF 8 (printed 14): "Supreme Underdog. (Replaces Supreme Execution…)". Supreme Execution gives "+1 to any 2 of your stats" plus a Vicious Opportunist upgrade the Honorseeker no longer has. Planned: keep the stat increase. Status: unverified.

### RQ-023 · Silent Blade Professional Skulker: climbing Speed value
Cheat PDF 5: "Gain a climbing Speed" with no number. Planned: shown as text. Status: unverified.

### RQ-024 · Honorseeker Tenacious Fighter and Even the Odds scaling
Cheat PDF 8: Tenacious Fighter's +1d6 "increases as your Sneak Attack dice would" (planned: follows the Sneak Attack schedule, 1d8 at L3); does its damage share the 1/turn use? Even the Odds "improves as it would" (planned: the level-13 free 1/turn use applies). Status: unverified.

### RQ-025 · Luminary of the Forge Masterwork: "you may choose twice"
Shepherd PDF 7: both Seasoned Journeyman options, or the same one twice (stacking)? Planned: by hand. Status: unverified.

### RQ-026 · Zephyr Way of Pain "Pain Sharpens the Mind": advantage on which rolls?
Zephyr PDF 5 (printed 8): "While you are Bloodied, gain advantage" — no roll type given. Planned: text only (by hand). Status: unverified.

### RQ-027 · Zephyr Way of Iron "Tempered": does it end after combat?
Zephyr PDF 5 (printed 9): gained when you roll Initiative; nothing says it ends. Planned: it stays until spent. Status: unverified.

### RQ-028 · Spell layout oddities (Lightning, Core p.48)
Arc Lightning's header says "TIER 1, 1+ TARGET" (no field for it; shown in text); Stormlash uses "Line: 12, AoE." (stored as its reach); Seething Storm's grey line "+2 Reach and +2 lightning bolts each round" has no "Upcast:" label (kept in text). Planned: as described. Status: unverified.

### RQ-029 · Natural Talent boon: does "any cantrip" include utility cantrips?
GMG p.75: "Natural Talent. Learn any cantrip." Utility spells are printed as "… UTILITY CANTRIP" (Core p.52), but Unnatural Talent separately grants a Utility Spell. Planned: school cantrips only. Status: unverified.

### RQ-030 · How much of the Monster Budget does a minion use?
GMG PDF 12 (printed 23), checked against the page image: "2 minions/hero: Counts as 1 monster of equal level to a hero" and "3–4 minions/hero: MUCH more challenging. 2 monsters of equal level to a hero." No per-minion cost is given. First reading (to v0.7.8): each minion costs half the party's average level, which made 2 minions per hero cost one hero-level monster *per hero* and minions cost more than their full monster (user report 2026-11-30: 5 goblin minions cost more than 5 goblins). Now (v0.7.9): the whole group counts as the 1 (or 2) monster(s), so each minion costs average level ÷ (2 × heroes). This also fits the page's wording: the box starts from an easy encounter and adds minions in waves, and 2/hero is only "noticeably more difficult" (+1 hero-level monster) where the first reading added a whole second budget. Status: confirmed by the user 2026-11-30 (table ruling): "8 minions for a party of 4 level 4 characters counts as a level 4 monster… so level 1/2" each.

### RQ-031 · Encounter difficulty between the printed percentages
GMG p.22 names Easy 50%, Medium 75%, Hard 100%, Deadly 125%, Very Deadly 150%, and says "less than [all of the budget]: Medium or Easy; greater than that: Deadly, or Very Deadly". Planned: an encounter gets the highest band whose percentage it reaches (below 50% is still Easy). Status: unverified.

### RQ-032 · Other monsters fighting alongside a Legendary monster
GMG PDF 21 (printed 40–41): a legendary encounter "should be equal to a single hero's level regardless of the number of heroes", and "'Solo' encounters need not be strictly solo! Legendary creatures may have pets, summon minions, or even come in groups." No cost is given for the extra creatures. Re-check 2026-11-28: GMG PDF 21 (printed 41) also builds a Legendary Duo as one monster of the fight's level with its HP split between the two, and says a legendary's pets/minions belong to the legendary encounter; still no cost for extra normal monsters. Planned: the builder judges the legendary monster by level and shows the normal budget for the others only, with a warning that the book doesn't cover the mix. Status: unverified.

### RQ-033 · Monsters & More "Solo" monsters
Monsters & More v0.1 prints Solo monsters (e.g. "lvl 2 Solo …", PDF 4, printed 7) with fixed HP rather than HP per hero, and with Bloodied and Last Stand lines, but doesn't say how to budget them. Planned: treated like GMG Legendary monsters (matched to the party's level, act after each hero's turn), using the printed HP as is. Re-check 2026-11-28: Solo blocks say "After each hero's turn" (M&M PDF 4, 7), and Monsters & More PDF 101 (printed 196) treats Solo and Legendary fights alike; their Last Stand is a fixed amount ("At 0 HP Krogg is dying! If he takes 20 more damage he dies", "LAST STAND (80)"), now read into lastStandHp. Budgeting fixed-HP Solo monsters is still not explained. Status: unverified.

### RQ-034 · Misprints found while extracting monsters
- Monsters & More: Oathsworn and Zephyr each have a stat block printed "lvl 64" (PDF 20, printed 38; PDF 21, printed 40), between the lvl 2/6 and lvl 10 versions. Probably 4 or 8. Set to 4 in the monster files (2026-11-29, the scrub notes' reading); the GM can change it in the Monsters tab.
- Monsters & More: Hallway Mimic is "lvl x" (PDF 36, printed 71): its level scales; set to 0 in the monster file with the printed level in its notes.
- GMG: Druid (90) and Doomsayer (66) HP were found on re-check (PDF 18–19), so that earlier note was wrong; Stenchling and Spiny Fiend have their HP.
- Monsters & More: two Stormshifters are both printed lvl 6 (HP 45 and 60, PDF 21); Kobold Dragon Relic is "Lvl 3x (triple the lvl of all nearby Kobolds)" (stored as 3); Swarm of Bats, Umbral Minion and some minions print no level (stored as 1); Stone Golem's level comes from a banner in the next column (PDF 34); Firelord Blackflame's Last Stand (100hp) repeats its Bloodied value; Kelebek & Poppy (GMG PDF 21) print two HP values (20/hero and 24/hero), stored as 20/hero with Poppy's in the text.
Status: unverified (needs the GM's call).

## Resolved

### RQ-046 · Commander Vanguard Survey the Battlefield: which use comes back?
Commander 3.0 PDF 6 (printed 11): "When you roll Initiative, regain 1 use of Coordinated Strike. +1 max Combat Dice." Coordinated Strike has a 1/encounter use and (from level 5) a Safe Rest pool. Readings: (a) +1 to the Safe Rest pool (as built); (b) a second use this encounter. Status: resolved. GM ruling 2026-12-11: it comes back to the Safe Rest pool (as built). Found in the audit of 2026-12-11.

### RQ-047 · Commander Siege-Breaker Shatter Formation: does it spend a Combat Die?
Commander 3.0 PDF 8 (printed 14): "(New Combat Tactic) Action: Roll a Combat Die and deal that much damage…". Combat Tactics say "you may roll and expend a Combat Die" (PDF 4, printed 7), but this one only says "Roll". Readings: (a) it spends 1 Combat Die like other Tactics (as built); (b) it rolls one without spending it. Status: resolved. GM ruling 2026-12-11: it spends 1 Combat Die, like the other Tactics (as built). Found in the audit of 2026-12-11.

### RQ-048 · Commander Phalanx Polearm Mastery: is the "OR" chosen once?
Commander 3.0 PDF 6 (printed 10): "Weapons with Reach 2 gain +1 Reach; OR can be wielded one-handed with a shield." Readings: (a) choose one when you take it; (b) choose each time you wield one (as built, by hand). Status: resolved. GM ruling 2026-12-11: chosen each time you wield the weapon, by hand (as built). Found in the audit of 2026-12-11.

### RQ-049 · Mage Elemental Surge: extra mana or regained mana?
Mage 3.0 PDF 3 (printed 5): "When you roll Initiative, regain WIL mana (this expires at the end of combat if unused)." Level 10: "WIL+1d4", level 17: "WIL+2d4". Readings: (a) extra mana on top of the Safe Rest pool, which can exceed its max and is lost at combat end (as built: a separate "Elemental Surge mana" counter, filled to WIL at Initiative and emptied at combat end; the 1d4/2d4 are rolled and added by hand; spending it is by hand); (b) mana regained into the normal pool up to its max, with whatever of it is unspent lost at combat end. Status: resolved. GM ruling 2026-12-11: reading (b), into the pool up to its max. Built: at Initiative WIL mana goes into Mana (up to max); the Elemental Surge counter tracks how much of it is left, spells spend it first, and the rest is taken back out of Mana at combat end or a Safe Rest. Found when adding the Mage 2026-12-11.

### RQ-050 · Mage Echo Casting cost "2×Mana (min. 1)"
Mage 3.0 PDF 4 (printed 6): "Echo Casting 2×Mana (min. 1). When you cast a tiered, single-target spell, cast a copy of it on a 2nd target." Readings: (a) the spell costs twice its mana in total (the copy costs the spell's mana again); (b) 2× the spell's mana on top (3× in total); (c) 2 mana per spell tier. "(min. 1)" only matters if the spell's cost was reduced. Built: text only, mana paid by hand. Status: resolved. GM ruling 2026-12-11: reading (a), twice the spell's mana in total (a tier 3 spell costs 6). Paid by hand; the note says so. Found when adding the Mage 2026-12-11.

### RQ-051 · Mage Invoker of Flame/Frost/Surges: earlier tiers and the "treat as" spell picks
Mage 3.0 PDF 6 (printed 10) and PDF 7 (printed 12–13): "You can only cast fire spells from now on. You unlock fire spells 1 Level earlier." (Crown of Ice the same for Ice); Fireshaper "Choose 1 Ice or Lightning spell and treat it as a fire spell"; Surges "Choose 1 Fire spell…", "Pick 1 Wind spell and treat it as a Lightning spell." Questions: (1) "1 Level earlier": built as tier 2 at level 3 and tier N at level 2N−1 (tier 9 at 17); (2) can the picks be cantrips and any tier? Built: cantrips and every tier, not Utility Spells; a pick above your unlocked tier is listed but castable only once unlocked; (3) the other two elements' cantrips and tiered spells are removed from the spell list (as built). Status: resolved. GM ruling 2026-12-11: the "treat as" picks offer cantrips and only tiers you can already cast. (1) and (3) stay as built. Found when adding the Mage 2026-12-11.

### RQ-052 · Mage Elemental Mastery: which schools?
Mage 3.0 PDF 3 (printed 4–5): "Learn the Utility Spells from 1 spell school you know." (2nd at level 6, 3rd at 14). Questions: (1) do Necrotic (Invoker of Control, At Any Cost) or Wind (Invoker of Chaos, Tempest Mage) count as schools you know after learning one cantrip and one spell from them? (2) can an Invoker of Flame/Frost/Surges, who "can only cast" one element, still learn and cast the other elements' Utility Spells? Built: only Fire, Ice and Lightning are offered, and the dedicated Invokers keep any Utility Spells they pick. Status: resolved. GM ruling 2026-12-11: Necrotic and Wind count once the Mage knows a spell from them (At Any Cost / Tempest Mage); Elemental Mastery then offers their Utility Spells. (2): see RQ-055. Found when adding the Mage 2026-12-11.

### RQ-053 · Mage At Any Cost / Tempest Mage: which tier is the "tiered spell"?
Mage 3.0 PDF 4 (printed 7) and PDF 5 (printed 8), level 7: "Learn 1 cantrip and 1 tiered spell from the Necrotic school." (Wind for Tempest Mage). Readings: (a) any tier, castable once you've unlocked it (as built: every tier is offered); (b) only a tier you can already cast. Status: resolved. GM ruling 2026-12-11: reading (b), only a tier you can already cast. Found when adding the Mage 2026-12-11.

### RQ-054 · Mage Elemental Wards (2): "+WIL effectiveness"
Mage 3.0 PDF 5 (printed 9): "Your Elemental Wards gain +WIL effectiveness and +INT Reach." Readings: (a) add WIL to every number in each Ward (Flame KEY+WIL damage, Frost 2×KEY+WIL Temp HP, Lightning attacks miss on 2+WIL or less and KEY+WIL free movement); (b) only the KEY-based numbers. Built: text only, by hand, noted as (a). Status: resolved. GM ruling 2026-12-11: every Ward number is KEY-based; work it out as written, then add WIL. By hand; the note says so. Found when adding the Mage 2026-12-11.

### RQ-055 · Mage Elemental Mastery (2) and (3): only schools you still know?
Mage 3.0 PDF 3 (printed 5): "Learn the Utility Spells from a 2nd spell school you know" (level 6; a 3rd at 14). An Invoker of Flame, Frost or Surges knows only one school after level 3. As built, the picks offer Fire, Ice and Lightning, so a Flame Mage can take Ice utility spells. Readings: (a) any of the three elements (as built); (b) only schools the Mage still knows, so a dedicated Invoker gets nothing more. Status: resolved. GM ruling 2026-12-11: reading (b), only schools the Mage still knows. A dedicated Invoker who already has its element's Utility Spells has nothing to pick, and isn't asked to. Found in the Mage audit, 2026-12-11.

### RQ-056 · Berserker: are you still Raging with no Fury Dice left?
Berserker 3.0 PDF 3 (printed 4): dice "are lost when your Rage ends", and Rage ends "If you leave combat, drop to 0 HP, or go 1 round without attacking or Raging." Spending your last die (That all you got?!, Bloodlust) isn't on that list. Readings: (a) still Raging, so Intensifying Fury rolls a die next turn (as built: the button always works); (b) no dice means no Rage. Status: resolved. GM ruling 2026-12-15: still Raging (as built). Found when adding the Berserker 2026-12-15.

### RQ-057 · Oathsworn Stormstrike: "a roll of your Judgment Dice"
Oathsworn 3.0 PDF 6 (printed 11): "deal lightning damage to enemies within your aura equal to a roll of your Judgment Dice." Readings: (a) a fresh roll (3d20 at level 15), and dice you have set aside stay (as built); (b) it uses up the dice you have set aside. Status: resolved. GM ruling 2026-12-15: a fresh roll; set-aside dice stay (as built). Found when adding the Oathsworn 2026-12-15.

### RQ-058 · Berserker starting gear: Rations (meat)
Berserker 3.0 PDF 3 (printed 4) lists "Battleaxe, Rations (meat), Rope (50 ft.)". Core 3.2's gear list has no Rations (only inside Camping Supplies). Built: named in the starting gear text, not added to the pack. Should it be added as an item, and does it take a slot? Status: resolved. GM ruling 2026-12-15: add it to the Berserker's pack. Built as a gear item with no price or rules; it takes 1 slot like other gear. Found when adding the Berserker 2026-12-15.

### RQ-059 · Berserker: do free Rages count as your 1/turn Rage?
Berserker 3.0 FAQ (PDF 8, printed 14): after Enduring Rage "You cannot Rage again on a turn you've triggered this ability since Rage is limited to 1/turn." Titan's Fury (PDF 5), MORE BLOOD! (PDF 4) and Hot Headed (PDF 6) also say "Rage for free" with no such note. Readings: (a) they use that turn's Rage too; (b) they're extra. Built: each is its own button and none uses up another; the sheet doesn't stop either reading. Status: resolved. GM ruling 2026-12-15: reading (a), they use that turn's Rage. Built: Enduring Rage, Titan's Fury, MORE BLOOD! (dropping to 0 HP) and Hot Headed share Rage's 1/turn counter. Found when adding the Berserker 2026-12-15.

### RQ-060 · Muscle Mage: are Fury Dice added once or twice to Muscle Spells?
Berserker 3.0 PDF 7 (printed 13): Power Word: Clobber deals "1d10+STR+Fury Dice (FD) damage", and Rage (PDF 3) already adds Fury Dice to "every STR attack you make". Readings: (a) once; the spell is only spelling it out (as built, for every Muscle Spell); (b) twice. Status: resolved. GM ruling 2026-12-15: once (as built). Found when adding the Berserker 2026-12-15.

### RQ-061 · Beastmaster: taking the companion's abilities
Hunter 3.0 PDF 7 (printed 13): "Instead of your first 2 Thrill of the Hunt (TotH) abilities, you can select Go for the Throat! and Protect Me!" Questions: (1) both or neither (as built), or may you swap just one? (2) The first 2 are picked at level 2 and the subclass comes at level 3: can you swap then (as built: yes)? (3) Protect Me! prints no charge cost while Go for the Throat! prints 1; built: Protect Me! is free. (4) TotH abilities "cannot miss"; built: the companion's attacks can't miss either. Status: resolved. GM ruling 2026-12-15: (1) both or neither, (2) swapped at level 3, (3) Protect Me! costs no charge, (4) the companion's attacks can't miss (all as built). Found when adding the Hunter 2026-12-15.

### RQ-062 · Keeper of Traps Trap Master: traps that deal no damage
Hunter 3.0 PDF 6 (printed 11): "Whenever you use a Trap, add LVL damage to it." Only Critter Trap deals damage. Readings: (a) Blinding, Grease and Snare Traps now deal LVL damage (as built, in the note); (b) only traps that already deal damage get it. Status: resolved. GM ruling 2026-12-15: reading (a), every Trap (as built). Found when adding the Hunter 2026-12-15.

### RQ-063 · Oathsworn quick build: 3 mana at level 2
Oathsworn 3.0 PDF 9 (printed 16) prints 3 mana for a level 2 hero with WIL +2; the class text (PDF 3) says WIL+LVL, which is 4. Built: the class text (4). Status: open. Found in the 2026-12-15 audit; looks like a misprint in the quick build.

### RQ-037 · Commander: does Coordinated Strike cost an action?
Commander 3.0 PDF 3 (printed 4): "Coordinated Strike! (1/encounter) You and an ally within Reach 6 both immediately make a weapon/Unarmed Strike or cast a cantrip for free." No action cost is printed. Bulwark's Juggernaut (PDF 5, printed 9) says "you can spend an additional action" when you use it, which suggests it costs 1. Readings: (a) 1 action, the attacks are free; (b) no action at all. Planned: (a). Status: resolved. GM ruling 2026-12-10: Coordinated Strike costs 1 action (as planned).

### RQ-038 · Commander: what does "+1 use of Coordinated Strike" add to?
PDF 3 (printed 5): level 5 "You gain an additional pool of INT uses of Coordinated Strike to use per Safe Rest (you may use Coordinated Strike only 1/round)"; levels 9, 13, 17 "+1 use of Coordinated Strike." Readings: (a) +1 per encounter (1 → 4 by level 17); (b) +1 to the Safe Rest pool (INT+3 by level 17). Planned: (a). Status: resolved. GM ruling 2026-12-10: “+1 use” at levels 9, 13, 17 adds to the Safe Rest pool (INT+1, +2, +3); per encounter stays 1 at every level.

### RQ-039 · Commander: "Choose another Combat Ability" at levels 6–16
PDF 3: level 2 "Choose a Combat Tactic"; levels 6, 8, 10, 12, 16 "Choose another Combat Ability or gain +1 max Combat Dice." The "Combat Abilities" page (PDF 4, printed 6–7) holds Commander's Orders, Combat Tactics and Weapon Mastery. Readings: (a) a Tactic or an Order; (b) a Tactic only (a misprint for "Combat Tactic"); (c) also a Weapon Mastery. Planned: (a), with Weapon Masteries left to levels 6/10/14. Status: resolved. GM ruling 2026-12-10: a misprint for Combat Tactic: the pick is +1 max Combat Dice or a Combat Tactic (no Order option). A Spellblade’s Arcane Command turns the Tactic into an Order.

### RQ-040 · Commander Lunging Strike: "+2× Combat Die damage"
PDF 4 (printed 7): "Whenever you attack, gain +1 Reach and +2× Combat Die damage." Readings: (a) roll one Combat Die and double it; (b) roll two Combat Dice. The dice roller can't double a die, so the sheet rolls (b). Status: resolved. GM ruling 2026-12-10: two Combat Dice (as planned).

### RQ-041 · Commander Rigorous Training: what can be changed?
PDF 3 (printed 4) and PDF 4 (printed 6): "Whenever you train with your party or other soldiers during a Safe Rest, you may choose different Commander options available to you." Does it cover Orders, Tactics, Weapon Masteries and the Fit for Any Battlefield picks only, or the subclass too? Planned: like the other classes' retraining text (shown as is). Status: resolved. GM ruling 2026-12-10: it swaps Commander’s Orders, Combat Tactics, Weapon Masteries and Fit for Any Battlefield picks, not the subclass.

### RQ-042 · Commander Arena "Single-minded Fighter"
PDF 7 (printed 13): "You forgo all Commander's Orders. Whenever you would choose one, you gain +1 max Combat Die instead." Planned: the 2 Orders at level 4 become +2 max Combat Dice, and choosing "A Commander's Order" at Fit for Any Battlefield also gives +1 (same as the "+1 max Combat Dice" option there). Is that right? Status: resolved. GM ruling 2026-12-10: each Order Arena would choose becomes +1 max Combat Die (+2 at level 4), as planned. With RQ-039 there are no Order picks after level 4.

### RQ-043 · Commander Spellblade: subclass, and at what level is Arcane Command?
PDF 9 (printed 17) titles it "COMMANDER / SPELLBLADE — Steel meets spell —" without the "Champion of the" banner, "SUBCLASSES" header or complexity rating the other five have, and Arcane Command has no level. Its other features sit at levels 3 (Spellforge, Deep Knowledge 1), 7, 11, 15 (checked against the page image). Planned: a sixth subclass with Arcane Command at level 3. Status: resolved. GM ruling 2026-12-10: a subclass, with Arcane Command from level 3 (as planned).

### RQ-044 · Commander Spellblade Arcane Command swaps
PDF 9 (printed 17): "lose access to Weapon Mastery and Combat Tactics, but you now gain INT mana when you roll Initiative… Whenever you could choose a Combat Tactic or Weapon Mastery, instead choose another Commander's Order or a tier 1 (or lower) spell from any spell school." Questions: (1) is the level 2 Combat Tactic lost (and replaced by an Order or spell)? (2) Combat Dice are kept (Withering Presence uses them) — right? (3) Level 14 "complete mastery of all weapon types" is lost and gives nothing — right? (4) does Fit for Any Battlefield's "+1 max Combat Dice" stay available? Planned: (1) kept on the sheet, player ignores it/retrains; (2) yes; (3) yes; (4) yes. Spell picks are noted by hand (the sheet offers Orders only). Status: resolved. GM ruling 2026-12-10: on taking Spellblade at level 3 the level 2 Combat Tactic is swapped for a Commander’s Order or a tier 1 spell; Combat Dice are kept. Data: Arcane Command adds a level 3 choice of 1 Order; the level 2 Tactic can’t be removed by data (a subclass can’t replace a class pool entry), so a manualNote says it no longer applies; spell picks stay by hand.

### RQ-045 · Commander "All Martial Weapons"
PDF 3 (printed 4): "Weapons: All Martial Weapons". Core Rules 3.2 doesn't define "martial weapons". Planned: proficient with every melee and ranged weapon. Status: resolved. GM ruling 2026-12-10: every melee and ranged weapon (as planned).

### RQ-035 · Hexbinder Soothsayer Savant (Sight subclass)
Hexbinder 3.0 PDF 6, printed 11: the Savant text repeats the level 5 Soothsayer wording. Modelled as replacing Soothsayer (same Futuresight Dice, not an extra set). Is that right, or does it add a second pool? Status: unverified (interpretation).

### RQ-036 · Hexbinder Rampant Blooms: is Rite of Mending doubled too?
Hexbinder 3.0 PDF 7 (Blooms subclass): "Double the healing of Life Bloom." Rite of Mending casts Life Bloom for 0 mana during a Field Rest and heals 10 HP per pair of Hit Dice. Modelled as also doubling that (it is Life Bloom healing). Status: unverified (interpretation).

### RQ-064 · Does a die that is maximized crit?
Doomed, Pact of Enmity and Power Surge (3) set dice to their max. Hexbinder 3.0 PDF 3 (printed 5), "Changing Dice": a Primary Die "increased to its max value" crits. As built: a maximized attack always crits, and its crit dice are rolled normally unless they are maximized too. Status: resolved. GM ruling 2026-12-17: as built, a maximized die crits.

### RQ-065 · "Crit on 1 less than normally needed" (Sundered; Heads I Win, Tails You Lose)
As built: it applies to the Primary Die only. The extra crit die still needs its own max to explode again. Status: resolved. GM ruling 2026-12-17: as built, the Primary Die only.

### RQ-066 · Tempest's Fury and Epic Criticals
Tempest's Fury: "Whenever you would roll any extra dice for a crit, instead roll 1d20". As built: a d20 replaces every crit and Vicious die. Epic Criticals: "you may replace one die with a d20". As built: the first crit die becomes a d20 (its max explodes), later ones are normal; a switch, since it is a choice. Status: resolved. GM ruling 2026-12-17: Tempest's Fury's d20 does explode (changed in Lab v0.9.59: each 20 adds another d20); Epic Criticals as built.

### RQ-067 · Hexbinder Terror and Bloodcurse: can they miss and crit?
Both say "Damage: 1d6 …"/"1d4+LVL" like other single-target attack spells. As built: a 1 on the Primary Die misses and the max crits, then Terror multiplies the total by LVL. Status: resolved. GM ruling 2026-12-17: both can miss and crit, as built.

### RQ-068 · Class abilities printed as "Reaction (when…)" with no action cost
Core 3.2 PDF 8 (printed 15): "Reactions cost 1 action and are generally performed when it is not your turn." Six class abilities say "Reaction (…)" with no cost of their own and no "Free Reaction": THAT'S Not What Happened! and Redemption Arc (The Cheat 3.0 PDF 3, 8), Bring Me Your Pain and Exploit (Oathsworn 3.0 PDF 7), Spitecurse (Hexbinder 3.0 PDF 6), Veilwalker's Blessing (Shepherd 3.0 PDF 5). They were built with no cost or as free. Status: resolved. GM ruling 2026-12-17: reactions cost actions; each of these costs 1 action. Abilities printed "Free Reaction" or "0 Actions" stay free. Checked the same day against the PDFs and left as built: Sunder Armor, The Setup (Cheat PDF 4), Bodily Discipline, Twisting Deflection (Zephyr 3.1 PDF 4) and Vengeful Spirit (Shepherd PDF 4) print "1 Action" beside their names; Mage Spellshaper abilities "You may use 1/turn" (Mage 3.0 PDF 4).

### RQ-069 · Songweaver: "1 Action" printed on Heroic Ballad and Rhapsody of the Normal
Songweaver 3.0 PDF 4 (printed 6): the Lyrical Weaponry cards print "1 Action" beside Heroic Ballad ("+2 max Songweaver's Inspiration charges. When used to reroll an ally's attack, your Songweaver's Inspiration also grants them +WIL damage.") and Rhapsody of the Normal ("When you roll 4+ on Vicious Mockery, you may spend a Songweaver's Inspiration charge to…"). Neither text describes something done with an action of its own: Heroic Ballad reads as always on, and Rhapsody is used with Vicious Mockery (itself 1 action). As built: the printed cost is kept in the card's text and shown as a "1 action" bubble; the sheet charges no action for Heroic Ballad (its 2 charges are always in the counter) and none beyond Vicious Mockery's for Rhapsody (chosen after the roll, under Change this roll). Status: unverified, to ask the GM.

### RQ-070 · Songweaver: other readings made while building it
Songweaver 3.0. (1) Level 2 "Choose 1 additional spell school to learn" (PDF 3, printed 4): offered Fire, Ice, Lightning, Necrotic, Radiant (the Core Rules' schools other than Wind); the school's cantrips come with it (quick build, PDF 9: "Fire & Wind Magic. Tier 1 spells & cantrips"). (2) "I Know Just the Song. Choose 1 Utility Spell from each spell school you know": one Wind pick and one pick from the other school, at levels 3 and 6. (3) Quick Wit's 2 charges "expire when combat ends if unspent": since v0.9.72 the sheet tracks them ("Quick Wit charges"), spends them before older charges, and takes back what is left of them when combat ends. Spending them first is the sheet's reading (the kindest one); the book doesn't say. (4) Riposte "rolling a d20 as your Primary Die instead": since v0.9.72 its card rolls your melee attack with one of the weapon's dice swapped for a d20 (misses on 1, crits on 20). Opportunistic Snark and Riposte cost 1 action in all: the cast or attack is the reaction. (5) Herald of Legends, level 7 has no printed name; the sheet calls it "Legendkeeper (2 Legends)". Exerting a Legend is "a Reaction", so 1 action (RQ-068). (6) Mal, Gran Gran and Linos print no action cost and are filed out of combat; Stompy prints 2 Actions. (7) Songwoven Blade adds Vicious Mockery's 1d6+INT and its +3 every 5 levels to a melee attack as one bonus; that part being psychic and ignoring Armor is told to the GM. (8) Chorus of Champions "Give all party members 1 action" (PDF 5, printed 9): whether that includes the Songweaver is not said (the FAQ's "you are not your own ally" is about allies); the sheet adds no action by itself. (9) Songwoven Blade "apply the damage and all other effects of your Vicious Mockery": whether Rhapsody of the Normal or Words Like Swords then apply to the melee attack is not said; the sheet offers them on Vicious Mockery only. (10) Tormented Mind does not say who rolls the attack. (11) Rhapsody of the Normal "When you roll 4+ on Vicious Mockery": read as the Primary Die showing 4 or more (not the total with INT); it is only offered then. (12) Song of Rest "friendly creatures gain +1 healing for each Hit Die spent": whether the Songweaver is one of them is not said; the Rest window shows a reminder and adds nothing by itself. (13) Perform! "choose different Songweaver options": the Reference tab lets the class's ability and spell picks be changed at any time (the Safe Rest and the performance are the table's to judge); not the subclass, the school or stat increases. Status: (1)–(13) as built, unverified where the book is silent; ask the GM if any reads wrong.

### RQ-R1 · Which die is the Primary Die after advantage/disadvantage?
Core p.9 (PDF 5), checked against the page image: roll the extra dice, remove the lowest (advantage) or highest (disadvantage), and remove tied dice left to right. The Primary Die is the leftmost die that remains. Example 2 (greataxe 2d6, disadvantage 2): rolls 4,1,4,4 → remove the first and third 4 → 1,4 → the Primary Die is 1 → miss. One advantage cancels one disadvantage before rolling.

### RQ-R2 · Epic Boons location
Classes cite "pg. 75 of the Game Master's Guide". Confirmed at GMG PDF 38 (printed 75).

### RQ-R3 · Starting skill points
The quick builds have 4 more skill points than "mark your stat values" (Core p.20) explains. Core Glossary p.56 (PDF 29): "Skill Points. Use them to increase your skills. Start with 4 at level 1 and gain 1 each level." Both quick builds (Cheat PDF 9, Shepherd PDF 9) match this. Moving a point may take a skill below its stat value (Shepherd quick build level 2: Naturecraft +3 → +2). Separately, p.20 "Heroic Skills" is an optional rule giving 1–4 skill points on top of these (not used at this table).
