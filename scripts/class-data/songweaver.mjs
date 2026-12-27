// Writes the Songweaver content files from Songweaver3.0.pdf (read page by page; PDF n = printed 2n-2/2n-1).
import fs from "node:fs";
const src = (pdfPage, printedPage, note) => ({ file: "Songweaver3.0.pdf", version: "3.0", pdfPage, printedPage, status: "verified", ...(note ? { note } : {}) });
const P4 = () => src(3, 4);
const P5 = () => src(3, 5);
const INSP = "resource.songweaver.inspiration";
const INSP_ACTION = "action.songweaver.songweavers-inspiration";
const VM = "spell.songweaver.vicious-mockery";
const f = (id, name, text, effects, automation, source, more = {}) => ({ id, name, text, effects, automation, ...more, source });
const textOnly = [{ type: "text" }];
const PASTRY = "resource.songweaver.pastries";
const pastry = (id, name, gives) => ({ type: "grant", action: { id: `action.songweaver.people.gran-gran.${id}`, name, kind: "free", actions: 0, cost: { resource: { id: PASTRY, amount: "1" } }, ...(gives ? { gives: { resource: gives, amount: "1" } } : {}), text: "Eating one recovers one mana, Hit Die, or Wound." } });
const PASTRIES = [{ print: "WIL+INT pastries", as: "WIL+INT ({WIL+INT}) pastries" }];
const INSP_NOW = [{ print: "reroll any single die or increase the result rolled by 1", as: "reroll any single die with advantage or increase the result rolled by 2", with: "feature.songweaver.courage.unfailing-resolve" }];
const MAX_NOW = [{ print: "(max 1)", as: "(max 2)", with: "feature.songweaver.legends.legendkeeper-7" }];
const stat = (id, name, text, stats, level, source) =>
  f(`feature.songweaver.${id}-${level}`, name, text, [{ type: "choice", choice: { id: `choice.songweaver.${id.replace("-increase", "")}-${level}`, prompt: text, count: 1, from: { kind: "stat", stats, amount: 1 } } }], "full", source);
const tier = (n, source) => f(`feature.songweaver.tier-${n}-spells`, `Tier ${n} Spells`, `You may now cast spells up to tier ${n}.`, [{ type: "spells", schools: ["wind"], maxTier: n }], "full", source);
const cantrips = (level, source) =>
  f(`feature.songweaver.upgraded-cantrips-${level}`, "Upgraded Cantrips", "Your cantrips grow stronger.", textOnly, "partial", source, {
    manualNote: "Damage bonuses from each cantrip's High Levels line (Vicious Mockery, Razor Wind and your other school's cantrips) are added to its roll automatically. Other improvements apply when you use the cantrip.",
  });
const subclassAt = (level) => f(`feature.songweaver.subclass-${level}`, "Subclass", "Gain your Songweaver subclass feature.", textOnly, "full", P5(), { combat: false });
const lyrical = (n, level, ordinal, source) =>
  f(
    `feature.songweaver.lyrical-weaponry${n > 1 ? `-${n}` : ""}`,
    n > 1 ? `Lyrical Weaponry (${n})` : "Lyrical Weaponry",
    n > 1 ? `Choose a ${ordinal} ability from the Lyrical Weaponry list.` : "Choose 1 ability from the Lyrical Weaponry list.",
    [{ type: "choice", choice: { id: `choice.songweaver.lyrical-weaponry-${n}`, prompt: n > 1 ? `Choose a ${ordinal} ability from the Lyrical Weaponry list.` : "Choose 1 ability from the Lyrical Weaponry list.", count: 1, from: { kind: "pool", pool: "songweaver.lyrical-weaponry" } } }],
    "full",
    source,
  );
const utilityPicks = (n) => [
  { type: "choice", choice: { id: `choice.songweaver.song-${n}.wind`, prompt: `Choose ${n === 1 ? "1" : "a 2nd"} Wind Utility Spell.`, count: 1, from: { kind: "spell", school: "wind", tier: "utility" } } },
  { type: "choice", choice: { id: `choice.songweaver.song-${n}.other`, prompt: `Choose ${n === 1 ? "1" : "a 2nd"} Utility Spell from your other spell school.`, count: 1, knownSchoolsOnly: true, from: { kind: "spell", tier: "utility", notSchool: "wind" } } },
];

const features = [
  f("feature.songweaver.windbag", "Windbag", "You know Wind cantrips and the Vicious Mockery spell.", [{ type: "spells", schools: ["wind"], list: "songweaver", cantrips: true, maxTier: 0 }], "full", P4()),
  f(
    "feature.songweaver.songweavers-inspiration",
    "Songweaver’s Inspiration",
    "(2×WIL times/Safe Rest) Free Reaction: Allow an ally to reroll any single die or increase the result rolled by 1.",
    [
      { type: "resource", resource: { id: INSP, name: "Songweaver’s Inspiration", max: "2*WIL+var.inspirationBonus", recover: [{ on: "safeRest", amount: "all" }] } },
      { type: "grant", action: { id: INSP_ACTION, name: "Songweaver’s Inspiration", kind: "reaction", actions: 0, cost: { resource: { id: INSP, amount: "1" } }, now: INSP_NOW, text: "(2×WIL times/Safe Rest) Free Reaction: Allow an ally to reroll any single die or increase the result rolled by 1." } },
    ],
    "partial",
    src(3, 4, "FAQ (PDF 8, printed 14): you can't Inspire yourself; use it after a roll, before the effect takes place; a rerolled Primary Die stays the Primary Die; +1 can turn a miss into a hit or a hit into a crit."),
    { now: INSP_NOW, manualNote: "Using it spends 1 charge. Your ally rerolls the die or raises it by 1 on their own sheet (by 2 with Unfailing Resolve); raising a die can turn a miss into a hit or a hit into a crit (FAQ). You can't Inspire yourself; decide after the roll, before its effect takes place." },
  ),
  f("feature.songweaver.wind-spellcasting-and", "Wind Spellcasting and…", "Choose 1 additional spell school to learn.", [{ type: "choice", choice: { id: "choice.songweaver.school", prompt: "Choose 1 additional spell school to learn.", count: 1, from: { kind: "school", schools: ["fire", "ice", "lightning", "necrotic", "radiant"] } } }], "full", src(3, 4, "The schools offered are the Core Rules' other five (Fire, Ice, Lightning, Necrotic, Radiant). Quick build (PDF 9, printed 16): level 2 “Fire & Wind Magic. Tier 1 spells & cantrips”, so the chosen school gives its cantrips too.")),
  f(
    "feature.songweaver.mana-and-unlock-tier-1-spells",
    "Mana and Unlock Tier 1 Spells",
    "You unlock tier 1 spells and gain a mana pool to cast them. The mana pool’s max is always equal to (INT×3)+LVL and recharges on a Safe Rest.",
    [
      { type: "resource", resource: { id: "resource.mana", name: "Mana", max: "(INT*3)+LVL", recover: [{ on: "safeRest", amount: "all" }] } },
      { type: "spells", schools: ["wind"], maxTier: 1 },
    ],
    "full",
    src(3, 4, "Quick build (PDF 9, printed 16): level 2 with INT +2 has 8 mana ((2×3)+2)."),
  ),
  f("feature.songweaver.jack-of-all-trades", "Jack of All Trades", "Whenever you Safe Rest, you may move a skill point as if you just Leveled up.", [{ type: "hook", on: "safeRest", handler: "moveSkillPoint", text: "Jack of All Trades: you may move a skill point as if you just Leveled up." }], "full", P4(), { manualNote: "After a Safe Rest, move 1 skill point in the Rest window if you want to.", combat: false }),
  f("feature.songweaver.song-of-rest", "Song of Rest", "Whenever you Field Rest, friendly creatures gain +1 healing for each Hit Die spent.", [{ type: "hook", on: "fieldRest", text: "Song of Rest: friendly creatures gain +1 healing for each Hit Die spent." }], "partial", P4(), { manualNote: "The Rest window reminds you; the +1 for each Hit Die is added by whoever heals.", combat: false }),
  f("feature.songweaver.subclass", "Subclass", "Choose a Songweaver subclass.", [{ type: "choice", choice: { id: "choice.songweaver.subclass", prompt: "Choose a Songweaver subclass.", count: 1, from: { kind: "subclass" } } }], "full", P4()),
  f(
    "feature.songweaver.quick-wit",
    "Quick Wit",
    "When you roll Initiative, regain 2 spent uses of your Songweaver’s Inspiration (these expire when combat ends if unspent).",
    [{ type: "resource", resource: { id: "resource.songweaver.quick-wit", name: "Quick Wit charges", max: "2", recover: [{ on: "initiative", amount: "all" }], lose: ["combatEnd"], startsEmpty: true, regainsInto: INSP } }],
    "full",
    P4(),
    { manualNote: "Rolling Initiative gives back 2 spent charges. Those are spent first; any still unspent leave when combat ends." },
  ),
  f("feature.songweaver.i-know-just-the-song", "I Know Just the Song", "Choose 1 Utility Spell from each spell school you know.", utilityPicks(1), "full", P4(), { combat: false }),
  tier(2, P4()),
  stat("key-stat-increase", "Key Stat Increase", "+1 WIL or INT.", ["WIL", "INT"], 4, P4()),
  lyrical(1, 4, "", P4()),
  f(
    "feature.songweaver.a-people-person",
    "A “People” Person",
    "You’ve met many people in your travels; some have even agreed to come to your aid should you need it. Choose 2 friends you know: you can temporarily summon them via song (1/Safe Rest each).",
    [{ type: "choice", choice: { id: "choice.songweaver.people", prompt: "Choose 2 friends you know.", count: 2, from: { kind: "pool", pool: "songweaver.people" } } }],
    "full",
    src(3, 5, "The four friends are on PDF 4 (printed 7), with “Flavor is Free” and “Making Your Own People” (reflavoring or swapping them is between the player and the GM)."),
  ),
  cantrips(5, P5()),
  stat("secondary-stat-increase", "Secondary Stat Increase", "+1 STR or DEX.", ["STR", "DEX"], 5, P5()),
  tier(3, P5()),
  f("feature.songweaver.i-know-just-the-song-2", "I Know Just the Song (2)", "Choose a 2nd Utility Spell from each spell school you know.", utilityPicks(2), "full", P5(), { combat: false }),
  subclassAt(7),
  tier(4, P5()),
  stat("key-stat-increase", "Key Stat Increase", "+1 WIL or INT.", ["WIL", "INT"], 8, P5()),
  lyrical(2, 9, "2nd", P5()),
  stat("secondary-stat-increase", "Secondary Stat Increase", "+1 STR or DEX.", ["STR", "DEX"], 9, P5()),
  tier(5, P5()),
  cantrips(10, P5()),
  subclassAt(11),
  tier(6, P5()),
  stat("key-stat-increase", "Key Stat Increase", "+1 WIL or INT.", ["WIL", "INT"], 12, P5()),
  lyrical(3, 13, "3rd", P5()),
  stat("secondary-stat-increase", "Secondary Stat Increase", "+1 STR or DEX.", ["STR", "DEX"], 13, P5()),
  tier(7, P5()),
  f("feature.songweaver.i-know-just-the-song-3", "I Know Just the Song (3)", "You know all Utility Spells from the spell schools you know.", [{ type: "spells", utility: "all" }], "full", P5(), { combat: false }),
  subclassAt(15),
  cantrips(15, P5()),
  tier(8, P5()),
  stat("key-stat-increase", "Key Stat Increase", "+1 WIL or INT.", ["WIL", "INT"], 16, P5()),
  lyrical(4, 17, "4th", P5()),
  stat("secondary-stat-increase", "Secondary Stat Increase", "+1 STR or DEX.", ["STR", "DEX"], 17, P5()),
  tier(9, P5()),
  f("feature.songweaver.epic-boon", "Epic Boon", "Choose an Epic Boon (see pg. 75 of the GM’s Guide).", [{ type: "choice", choice: { id: "choice.songweaver.epic-boon", prompt: "Choose an Epic Boon.", count: 1, from: { kind: "pool", pool: "boons.epic" } } }], "full", P5()),
  f(
    "feature.songweaver.im-so-famous",
    "I’m So Famous!",
    "+1 to any 2 of your stats. Your Songweaver’s Inspiration also grants that ally advantage on all subsequent rolls this round.",
    [{ type: "choice", choice: { id: "choice.songweaver.capstone-stats", prompt: "+1 to any 2 of your stats.", count: 2, from: { kind: "stat", stats: ["STR", "DEX", "INT", "WIL"], amount: 1 } } }],
    "partial",
    P5(),
    { manualNote: "Tell the ally you Inspire that they have advantage on all their later rolls this round.", modifies: [INSP_ACTION] },
  ),
  cantrips(20, P5()),
];

const levels = {
  1: ["windbag", "songweavers-inspiration"],
  2: ["wind-spellcasting-and", "mana-and-unlock-tier-1-spells", "jack-of-all-trades", "song-of-rest"],
  3: ["subclass", "quick-wit", "i-know-just-the-song"],
  4: ["tier-2-spells", "key-stat-increase-4", "lyrical-weaponry"],
  5: ["a-people-person", "upgraded-cantrips-5", "secondary-stat-increase-5"],
  6: ["tier-3-spells", "i-know-just-the-song-2"],
  7: ["subclass-7"],
  8: ["tier-4-spells", "key-stat-increase-8"],
  9: ["lyrical-weaponry-2", "secondary-stat-increase-9"],
  10: ["tier-5-spells", "upgraded-cantrips-10"],
  11: ["subclass-11"],
  12: ["tier-6-spells", "key-stat-increase-12"],
  13: ["lyrical-weaponry-3", "secondary-stat-increase-13"],
  14: ["tier-7-spells", "i-know-just-the-song-3"],
  15: ["subclass-15", "upgraded-cantrips-15"],
  16: ["tier-8-spells", "key-stat-increase-16"],
  17: ["lyrical-weaponry-4", "secondary-stat-increase-17"],
  18: ["tier-9-spells"],
  19: ["epic-boon"],
  20: ["im-so-famous", "upgraded-cantrips-20"],
};

const L6 = (note) => src(4, 6, note);
const L7 = (note) => src(4, 7, note);
const lw = "feature.songweaver.lyrical-weaponry.";
const lyricalPool = [
  f(
    `${lw}heroic-ballad`,
    "Heroic Ballad",
    "(1 Action) +2 max Songweaver’s Inspiration charges. When used to reroll an ally’s attack, your Songweaver’s Inspiration also grants them +WIL damage.",
    [{ type: "setVar", var: "inspirationBonus", value: "2" }],
    "partial",
    L6("The card prints “1 Action” beside the name although the text reads as an always-on bonus: RQ-069."),
    { manualNote: "The 2 extra charges are in your Songweaver’s Inspiration counter. When your Inspiration rerolls an ally's attack, tell them to add your WIL to its damage.", modifies: [INSP_ACTION] },
  ),
  f(
    `${lw}inspiring-anthem`,
    "Inspiring Anthem",
    "(1 Action) (1/encounter) Grant all friendly Dying creatures who can hear you 1 HP and 1 action.",
    [{ type: "grant", action: { id: "action.songweaver.inspiring-anthem", name: "Inspiring Anthem", kind: "ability", actions: 1, limit: { uses: "1", per: "encounter" }, text: "(1 Action) (1/encounter) Grant all friendly Dying creatures who can hear you 1 HP and 1 action." } }],
    "full",
    L6(),
  ),
  f(
    `${lw}not-my-beautiful-faaace`,
    "Not My Beautiful Faaace!",
    "Passive. (1/encounter) When you Defend, force the attacker to choose another target within range on a failed WIL save (if there is none, the attack fails). If they fail by 5 or more, they attack themselves! On save, reroll the attack and choose either result.",
    [{ type: "grant", action: { id: "action.songweaver.not-my-beautiful-faaace", name: "Not My Beautiful Faaace!", kind: "passive", limit: { uses: "1", per: "encounter" }, text: "Passive. (1/encounter) When you Defend, force the attacker to choose another target within range on a failed WIL save (if there is none, the attack fails). If they fail by 5 or more, they attack themselves! On save, reroll the attack and choose either result." } }],
    "partial",
    L6(),
    { manualNote: "When you Defend, mark its use here and tell the GM: the attacker makes a WIL save against your save DC.", modifies: ["reaction.defend"] },
  ),
  f(
    `${lw}rhapsody-of-the-normal`,
    "Rhapsody of the Normal",
    "(1 Action) When you roll 4+ on Vicious Mockery, you may spend a Songweaver’s Inspiration charge to temporarily suppress any special abilities they have until the end of their next turn. They can do only what an untrained average villager can do, attack once for 1d4 damage and move up to 6 spaces (no Armor, spellcasting, flying, regeneration, other inherent or trained features).",
    [
      {
        type: "rollOption",
        option: {
          id: "roll.songweaver.rhapsody-of-the-normal",
          label: "Rhapsody of the Normal",
          effect: "after a roll of 4+, spend 1 Songweaver’s Inspiration to suppress the target’s special abilities until the end of their next turn",
          on: "attack",
          change: "add",
          action: VM,
          mode: "toggle",
          after: true,
          primaryAtLeast: 4,
          when: { situation: "You rolled 4+ on Vicious Mockery" },
          spend: { resource: INSP, amount: "1" },
        },
      },
    ],
    "partial",
    L6("The card prints “1 Action” beside the name; it is used with Vicious Mockery, which costs 1 action: RQ-069."),
    { manualNote: "After you roll 4+ on Vicious Mockery, tick it under Change this roll on the roll’s result: it spends 1 Songweaver’s Inspiration charge. Tell the GM what the target can no longer do.", modifies: [VM] },
  ),
  f(
    `${lw}song-of-domination`,
    "Song of Domination",
    "(2 Actions) (Reach 6, 1/encounter) Move all enemies who can hear you 6 spaces on a failed WIL save, half as far on save. They cannot move on their next turn.",
    [{ type: "grant", action: { id: "action.songweaver.song-of-domination", name: "Song of Domination", kind: "ability", actions: 2, reach: "6", limit: { uses: "1", per: "encounter" }, text: "(2 Actions) (Reach 6, 1/encounter) Move all enemies who can hear you 6 spaces on a failed WIL save, half as far on save. They cannot move on their next turn." } }],
    "full",
    L6(),
  ),
];

const pp = "feature.songweaver.people.";
const person = (id, name, text, action, more = {}, extra = []) => f(`${pp}${id}`, name, text, [{ type: "grant", action: { id: `action.songweaver.people.${id}`, name, kind: "ability", ...action, limit: { uses: "1", per: "safeRest" }, text } }, ...extra], "partial", L7("1/Safe Rest each: A “People” Person (PDF 3, printed 5)."), more);
const peoplePool = [
  person(
    "stompy",
    "Stompy",
    "(2 Actions) Summon a huge hill giant for 1 round. As he enters the battlefield adjacent to you, use Stompy’s Stomp: Make a DC 10 Influence check. On a success, he moves 6 spaces in a direction you choose; on a failure, he moves toward YOU instead (“YOU NOT FRIEND!”). He deals LVL+Influence check damage to everything in his path. ANY other creature within Reach 6 of Stompy can use this ability once instead of an attack.",
    { actions: 2, opens: { skill: "influence", label: "Stompy’s Stomp: Influence check (DC 10)", damagePlus: "LVL" } },
    { manualNote: "Its button rolls the Influence check (DC 10) and uses the ability. His damage is your level plus that check's total." },
  ),
  person(
    "mal",
    "Mal, the Malevolent Imp",
    "Summon a tiny fiend for 1 night. He can find out dangerous information you have no right to know! Or “take care” of a problem with only the slightest chance of things going wrong. Make an Influence check to convince him to help you (advantage if you ask him to do something he would find mischievous or fun; with disadvantage if it is something he would find good or menial).",
    { opens: { skill: "influence", label: "Mal, the Malevolent Imp: Influence check" } },
    { manualNote: "Its button rolls the Influence check and uses the ability; set advantage or disadvantage in the roll window as the text says.", combat: false },
  ),
  person(
    "gran-gran",
    "Gran Gran (NOT a hag)",
    "When resting, you may summon her for 1 hour to soothe your wounds (and hassle you for not eating enough). She bakes and hands out WIL+INT pastries. Eating one recovers one mana, Hit Die, or Wound. Eat them while they’re warm! They expire in 10 minutes.",
    { now: PASTRIES, name: "Summon Gran Gran", gives: { resource: PASTRY, amount: "WIL+INT" } },
    { now: PASTRIES, manualNote: "Summon Gran Gran bakes WIL+INT pastries; each pastry button uses one. The pastries are cleared when you roll Initiative.", combat: false },
    [
      { type: "resource", resource: { id: PASTRY, name: "Gran Gran’s pastries", max: "WIL+INT", recover: [], lose: ["initiative"], startsEmpty: true, onlyWhenHeld: true } },
      pastry("mana", "Pastry: +1 mana", "mana"),
      pastry("hit-die", "Pastry: +1 Hit Die", "hit-dice"),
      pastry("wound", "Pastry: −1 Wound", "wounds"),
      pastry("given", "Pastry: gave one away"),
    ],
  ),
  person("linos", "Linos, the Everfriendly", "Summon a legendary flying (but friendly) creature to take you and your party wherever you need to go. He may request a very large amount of food as payment.", {}, { manualNote: "Use it when you call him; the rest is between you and the GM.", combat: false }),
];

const cls = {
  id: "class.songweaver",
  name: "Songweaver",
  keyStats: ["WIL", "INT"],
  secondaryStats: ["STR", "DEX"],
  hitDie: "d8",
  startingHp: 13,
  saves: { advantaged: "WIL", disadvantaged: "STR" },
  armorText: "Cloth, Leather",
  weaponsText: "DEX, Wands",
  startingGearText: "Adventurer’s Garb, Instrument, Dagger, Mirror",
  startingGear: [
    { id: "armor.adventurers-garb", qty: 1 },
    { id: "gear.instrument", qty: 1 },
    { id: "weapon.dagger", qty: 1 },
    { id: "gear.mirror", qty: 1 },
  ],
  proficiency: { armor: ["cloth", "leather"], shields: false, weapons: ["dex", "wand"] },
  vars: { inspirationBonus: "0" },
  levels: Object.fromEntries(Object.entries(levels).map(([l, ids]) => [l, ids.map((x) => `feature.songweaver.${x}`)])),
  subclassLevels: [3, 7, 11, 15],
  features,
  optionPools: { "songweaver.lyrical-weaponry": lyricalPool, "songweaver.people": peoplePool },
  retrainText: "Perform! Whenever you perform in a place that inspires you, or exchange barbs with another competent wordsmith during a Safe Rest, you may choose different Songweaver options available to you.",
  source: src(3, 4, "Secondary stats STR and DEX are from the level 5/9/13/17 increases (+1 STR or DEX). Quick build (PDF 9, printed 16): Orin, level 1 HP 13, Hit Die d8, level 2 HP 18 (d8 average 5), 8 mana, Vicious Mockery 1d6+2 (INT +2), Adventurer’s Garb 2+DEX Defense."),
};
for (const [l, ids] of Object.entries(cls.levels)) for (const id of ids) if (!features.some((x) => x.id === id)) throw new Error(`level ${l}: no feature ${id}`);
for (const x of features) if (!Object.values(cls.levels).flat().includes(x.id)) throw new Error(`unused ${x.id}`);

// ---- subclasses ----
const sub = (id, name, tagline, storyBased, lv, feats, source, pools) => ({ id: `subclass.songweaver.${id}`, classId: "class.songweaver", name, tagline, storyBased, levels: lv, features: feats, ...(pools ? { optionPools: pools } : {}), source });
const S8 = () => src(5, 8), S9 = () => src(5, 9), S10 = () => src(6, 10), S11 = () => src(6, 11), S12 = () => src(7, 12);

const snark = "feature.songweaver.snark.";
const snarkFeatures = [
  f(
    `${snark}opportunistic-snark`,
    "Opportunistic Snark",
    "Reaction (Range 12, when an enemy misses an attack): You may cast Vicious Mockery at them; it deals double damage when cast this way and can’t miss.",
    [
      { type: "grant", action: { id: "action.songweaver.snark.opportunistic-snark", name: "Opportunistic Snark", kind: "reaction", actions: 1, range: "12", opens: { action: VM, options: ["roll.songweaver.snark.opportunistic-snark"] }, text: "Reaction (Range 12, when an enemy misses an attack): You may cast Vicious Mockery at them; it deals double damage when cast this way and can’t miss." } },
      { type: "rollOption", option: { id: "roll.songweaver.snark.opportunistic-snark", label: "Opportunistic Snark", effect: "double damage, cast as a reaction when an enemy misses an attack", on: "attack", change: "multiplyDamage", value: "2", action: VM, mode: "toggle", cantMiss: true, when: { situation: "Cast as a reaction when an enemy misses an attack" } } },
    ],
    "partial",
    src(5, 8, "Reactions cost 1 action (Core 3.2 PDF 8, printed 15; RQ-068): the cast is the reaction, so Vicious Mockery’s 1 action is the only cost."),
    { manualNote: "Its card on the Reactions list casts Vicious Mockery with Opportunistic Snark ticked: 1 action in all, double damage, and it can’t miss.", modifies: [VM] },
  ),
  f(`${snark}fight-picker`, "Fight Picker", "(1/turn) When an enemy is damaged by your Vicious Mockery, you may have one of your allies Taunt them until the end of the enemy’s turn instead.", [{ type: "grant", action: { id: "action.songweaver.snark.fight-picker", name: "Fight Picker", kind: "passive", limit: { uses: "1", per: "turn" }, text: "(1/turn) When an enemy is damaged by your Vicious Mockery, you may have one of your allies Taunt them until the end of the enemy’s turn instead." } }], "partial", S8(), { manualNote: "Once a turn, mark its use and say which ally Taunts the enemy in your place, until the end of that enemy’s turn.", modifies: [VM] }),
  f(
    `${snark}chord-of-chaos`,
    "Chord of Chaos",
    "(1/encounter) Action: You may move ALL creatures within hearing of your song up to 3 spaces as long as they do not move into an obviously dangerous place.",
    [{ type: "grant", action: { id: "action.songweaver.snark.chord-of-chaos", name: "Chord of Chaos", kind: "ability", actions: 1, limit: { uses: "1", per: "encounter" }, text: "(1/encounter) Action: You may move ALL creatures within hearing of your song up to 3 spaces as long as they do not move into an obviously dangerous place." } }],
    "full",
    S8(),
  ),
  f(
    `${snark}words-like-swords`,
    "Words Like Swords",
    "Your Vicious Mockery damage die becomes 1d12.",
    [{ type: "rollOption", option: { id: "roll.songweaver.snark.words-like-swords", label: "Words Like Swords: 1d12", effect: "Vicious Mockery’s damage die is 1d12", on: "attack", change: "setDice", value: "1d12", action: VM, mode: "auto" } }],
    "full",
    S8(),
    { modifies: [VM] },
  ),
];

const courage = "feature.songweaver.courage.";
const courageFeatures = [
  f(`${courage}inspiring-presence`, "Inspiring Presence", "Whichever ally is nearest to you has advantage (if multiple are equally close, choose your favorite).", textOnly, "manual", S9(), { manualNote: "Tell the ally nearest to you that they have advantage." }),
  f(`${courage}fire-in-my-bones`, "Fire in My Bones", "Your Songweaver’s Inspiration also grants your target 1 additional action.", textOnly, "manual", S9(), { manualNote: "Tell the ally you Inspire that they gain 1 action.", modifies: [INSP_ACTION] }),
  f(`${courage}unfailing-resolve`, "Unfailing Resolve", "Your Songweaver’s Inspiration allows your target to reroll with advantage or increases a die face by +2.", textOnly, "manual", S9(), { manualNote: "Tell the ally you Inspire: reroll with advantage, or +2 to the die.", modifies: [INSP_ACTION] }),
  f(
    `${courage}chorus-of-champions`,
    "Chorus of Champions",
    "(1/encounter) Free Reaction: Give all party members 1 action.",
    [{ type: "grant", action: { id: "action.songweaver.courage.chorus-of-champions", name: "Chorus of Champions", kind: "reaction", actions: 0, limit: { uses: "1", per: "encounter" }, text: "(1/encounter) Free Reaction: Give all party members 1 action." } }],
    "partial",
    S9(),
    { manualNote: "Use it, then every party member adds 1 action on their own sheet." },
  ),
];

const steel = "feature.songweaver.singing-steel.";
const steelFeatures = [
  f(
    `${steel}songwoven-blade`,
    "Songwoven Blade",
    "Whenever you make a melee attack, you can apply the damage and all other effects of your Vicious Mockery to it.",
    [{ type: "rollOption", option: { id: "roll.songweaver.singing-steel.songwoven-blade", label: "Songwoven Blade", effect: "+Vicious Mockery’s damage (1d6+INT psychic, +3 every 5 levels) on a melee attack; Taunted on a hit", on: "damage", change: "addDice", value: "1d6+INT+3*(min(1,max(0,LVL-4))+min(1,max(0,LVL-9))+min(1,max(0,LVL-14))+min(1,max(0,LVL-19)))", scope: "melee", mode: "toggle" } }],
    "partial",
    src(6, 10, "Vicious Mockery (PDF 4, printed 6): 1d6+INT psychic (ignoring Armor), High Levels +3 damage every 5 Levels; on hit the target is Taunted until the end of their next turn."),
    { manualNote: "Tick Songwoven Blade in the roll window on a melee attack: it adds Vicious Mockery’s damage. That part is psychic and ignores Armor, and on a hit the target is Taunted until the end of their next turn: tell the GM.", modifies: [VM] },
  ),
  f(`${steel}ha-ha`, "Ha-HA!", "Creatures Taunted by you are also Weakened 10 on their first attack each round.", textOnly, "manual", S10(), { manualNote: "Tell the GM: a creature you Taunted is Weakened 10 on its first attack each round." }),
  f(
    `${steel}from-the-chandelier`,
    "From the Chandelier!",
    "(1/encounter) Vault off a nearby obstacle and move for free (ignoring enemy spaces and Difficult Terrain); gaining advantage on your next attack.",
    [
      { type: "grant", action: { id: "action.songweaver.singing-steel.from-the-chandelier", name: "From the Chandelier!", kind: "free", actions: 0, limit: { uses: "1", per: "encounter" }, text: "(1/encounter) Vault off a nearby obstacle and move for free (ignoring enemy spaces and Difficult Terrain); gaining advantage on your next attack." } },
      { type: "rollOption", option: { id: "roll.songweaver.singing-steel.from-the-chandelier", label: "From the Chandelier!", effect: "advantage on your next attack after you vault", on: "attack", change: "advantage", mode: "toggle", when: { situation: "Your next attack after From the Chandelier!" } } },
    ],
    "partial",
    S10(),
    { manualNote: "Use it to mark the vault, then tick From the Chandelier! in the roll window on your next attack." },
  ),
  f(
    `${steel}riposte`,
    "Riposte",
    "Reaction (when a creature attacks you in melee but deals you no damage): You may attack them with Songwoven Blade, rolling a d20 as your Primary Die instead.",
    [
      { type: "grant", action: { id: "action.songweaver.singing-steel.riposte", name: "Riposte", kind: "reaction", actions: 1, opens: { group: "melee", options: ["roll.songweaver.singing-steel.songwoven-blade", "roll.songweaver.singing-steel.riposte"] }, text: "Reaction (when a creature attacks you in melee but deals you no damage): You may attack them with Songwoven Blade, rolling a d20 as your Primary Die instead." } },
      { type: "rollOption", option: { id: "roll.songweaver.singing-steel.riposte", label: "Riposte", effect: "a d20 as your Primary Die, as a reaction when a melee attack deals you no damage", on: "attack", change: "primaryDie", value: "20", scope: "melee", mode: "toggle", when: { situation: "As a reaction: a creature attacked you in melee but dealt you no damage" } } },
    ],
    "partial",
    src(6, 10, "Reactions cost 1 action (Core 3.2 PDF 8, printed 15; RQ-068): the attack is the reaction, so its 1 action is the only cost."),
    { manualNote: "Its card on the Reactions list rolls your melee attack with Songwoven Blade and a d20 as the Primary Die ticked: 1 action in all." },
  ),
  f(`${steel}ballad-blade`, "Ballad Blade", "Creatures Taunted by you are Weakened 20 on their first attack each round instead.", textOnly, "manual", S10(), { manualNote: "Tell the GM: a creature you Taunted is Weakened 20 (not 10) on its first attack each round.", modifies: [`${steel}ha-ha`] }),
];

const torment = "feature.songweaver.torment.";
const tormentFeatures = [
  f(`${torment}poison-mind`, "Poison Mind", "Instead of Taunting, your Vicious Mockery Poisons the target’s mind (until you Poison another creature this way).", textOnly, "manual", S11(), { manualNote: "On a hit with Vicious Mockery, tell the GM the target is Poisoned (not Taunted) until you Poison another creature this way.", modifies: [VM] }),
  f(
    `${torment}tormented-mind`,
    "Tormented Mind",
    "(1/encounter) Action: Torment a creature Poisoned by you: move them WIL spaces and attack another creature or themselves.",
    [{ type: "grant", action: { id: "action.songweaver.torment.tormented-mind", name: "Tormented Mind", kind: "ability", actions: 1, limit: { uses: "1", per: "encounter" }, text: "(1/encounter) Action: Torment a creature Poisoned by you: move them WIL spaces and attack another creature or themselves." } }],
    "partial",
    S11(),
    { manualNote: "Tell the GM where the creature moves and who it attacks." },
  ),
  f(`${torment}mind-worm`, "Mind Worm", "On each of your turns, you can move creatures Poisoned by you WIL spaces for free.", textOnly, "manual", S11(), { manualNote: "On your turn, move the creatures you Poisoned WIL spaces. It costs no action." }),
  f(
    `${torment}weak-mind-easy-prey`,
    "Weak Mind, Easy Prey",
    "Your spells have advantage against Poisoned creatures, and they have disadvantage on saves against them. The first time each encounter a creature you have Tormented dies, recharge Tormented Mind.",
    [{ type: "rollOption", option: { id: "roll.songweaver.torment.weak-mind-easy-prey", label: "Weak Mind, Easy Prey", effect: "advantage on your spells vs Poisoned creatures", on: "attack", change: "advantage", scope: "spell", mode: "toggle", when: { situation: "The target is Poisoned" } } }],
    "partial",
    S11(),
    { manualNote: "Tick it in the roll window when your spell targets a Poisoned creature; tell the GM they save against your spells with disadvantage. The first time each encounter a creature you Tormented dies, give Tormented Mind its use back.", modifies: [`${torment}tormented-mind`] },
  ),
];

const legends = "feature.songweaver.legends.";
const exert = (id, name, text, reach) => ({ type: "grant", action: { id: `action.songweaver.legends.exert-${id}`, name: `Exert: ${name}`, kind: "reaction", actions: 1, ...(reach ? { reach } : {}), text } });
const AEGIS = "The Aegis. Friendly creatures in a 3×3 area gain +WIL damage reduction. Exert: Whenever an ally in the area Interposes they may take no damage instead.";
const STILETTO = "The Stiletto. Friendly creatures in a 3×3 area can move or hide for free (1/turn). Exert (Reach 12): Whenever an ally would crit, add INT d12 damage to the attack.";
const MENDER = "The Mender. Friendly creatures in a 3×3 area can end 1 negative condition on themselves at the end of their turns. Exert: When a creature in the area drops to 0 HP you may revive them to LVL HP, they regain 1 action.";
const TACTICIAN = "The Tactician. Friendly creatures in a 3×3 area have +2 to Reach, Range, and Assess rolls. Exert: (Reach 12) When an ally Assesses, they succeed and can choose twice.";
const WARLORD = "The Warlord. ALL creatures in a 3×3 area are Empowered 10. Exert: (Reach 12) ALL creatures are Empowered 10 until the end of their next turn.";
const OAKUM = "Old Oakum. Creatures in a 3×3 area are Slowed and cannot fly. Exert: When a creature would exit the area pull them back into it and Restrain them.";
const exertNote = "Exerting a Legend is a Reaction (1 action, RQ-068): use its card on the Reactions list, after which that Legend leaves the battlefield. Legends are incorporeal, immune to harm and take up no space (FAQ).";
const legendsFeatures = [
  f(
    `${legends}legendkeeper`,
    "Legendkeeper",
    `Lose access to your Lyrical Weaponry abilities, you instead gain:\nLegend’s Tale. Cantrip, 1 Action (Reach 8). Summon a hero of legend to aid you for the duration of this encounter (max 1). Each Legend can also be Exerted as a Reaction to provide an additional powerful effect--but afterward it leaves the battlefield. Legends you know:\n${AEGIS}\n${STILETTO}`,
    [
      { type: "replace", features: ["feature.songweaver.lyrical-weaponry", "feature.songweaver.lyrical-weaponry-2", "feature.songweaver.lyrical-weaponry-3", "feature.songweaver.lyrical-weaponry-4"], picks: true },
      { type: "grant", action: { id: "action.songweaver.legends.legends-tale", name: "Legend’s Tale", kind: "ability", actions: 1, reach: "8", now: MAX_NOW, text: "Cantrip, 1 Action (Reach 8). Summon a hero of legend to aid you for the duration of this encounter (max 1). Each Legend can also be Exerted as a Reaction to provide an additional powerful effect--but afterward it leaves the battlefield." } },
      exert("the-aegis", "The Aegis", AEGIS),
      exert("the-stiletto", "The Stiletto", STILETTO, "12"),
    ],
    "partial",
    src(7, 12, "FAQ (PDF 8, printed 14): Legends are incorporeal beings, immune to harm, and take up no space. Reactions cost 1 action (Core 3.2 PDF 8, printed 15; RQ-068)."),
    { now: MAX_NOW, manualNote: `You have no Lyrical Weaponry picks. Place the Legend's 3×3 area on the map yourself. ${exertNote}` },
  ),
  f(
    `${legends}legendkeeper-7`,
    "Legendkeeper (2 Legends)",
    `You may have up to 2 Legends active at a time. You also learn the following Legends:\n${MENDER}\n${TACTICIAN}`,
    [exert("the-mender", "The Mender", MENDER), exert("the-tactician", "The Tactician", TACTICIAN, "12")],
    "partial",
    src(7, 12, "The level 7 entry has no printed name; “Legendkeeper (2 Legends)” is the sheet's label for it."),
    { manualNote: exertNote, modifies: ["action.songweaver.legends.legends-tale"] },
  ),
  f(
    `${legends}banner-bearer`,
    "Banner Bearer",
    `Whenever you would move you may move a summoned Legend instead. Learn the following Legends:\n${WARLORD}\n${OAKUM}`,
    [exert("the-warlord", "The Warlord", WARLORD, "12"), exert("old-oakum", "Old Oakum", OAKUM)],
    "partial",
    S12(),
    { manualNote: exertNote, modifies: ["action.songweaver.legends.legends-tale"] },
  ),
  f(`${legends}living-legends`, "Living Legends", "Summon a Legend whenever you roll Initiative. (1/encounter) Whenever a Legend would depart the battlefield, you may instead allow it to stay and it does not count against your normal maximum.", [{ type: "hook", on: "initiative", text: "Living Legends: summon a Legend whenever you roll Initiative." }, { type: "grant", action: { id: "action.songweaver.legends.living-legends", name: "Living Legends", kind: "passive", limit: { uses: "1", per: "encounter" }, text: "Summon a Legend whenever you roll Initiative. (1/encounter) Whenever a Legend would depart the battlefield, you may instead allow it to stay and it does not count against your normal maximum." } }], "partial", S12(), { manualNote: "When you roll Initiative, summon a Legend. Once an encounter, mark its use: a Legend that would leave stays, and it doesn’t count against your maximum.", modifies: ["action.songweaver.legends.legends-tale"] }),
];

const subclasses = [
  sub("snark", "Herald of Snark", "Nothing wrong with a little lighthearted jest now and again! Distract and discourage your enemies with tricks of the mind.", false, { 3: [`${snark}opportunistic-snark`], 7: [`${snark}fight-picker`], 11: [`${snark}chord-of-chaos`], 15: [`${snark}words-like-swords`] }, snarkFeatures, S8()),
  sub("courage", "Herald of Courage", "“Brave heroes! Lend your ears to my epic tale...” Be heartened, and your friends will never falter.", false, { 3: [`${courage}inspiring-presence`], 7: [`${courage}fire-in-my-bones`], 11: [`${courage}unfailing-resolve`], 15: [`${courage}chorus-of-champions`] }, courageFeatures, S9()),
  sub("singing-steel", "Herald of Singing Steel", "Your blade cuts as deeply as your wit. Choose this subclass if you want to blend musical mastery with deadly bladework.", false, { 3: [`${steel}songwoven-blade`], 7: [`${steel}ha-ha`, `${steel}from-the-chandelier`], 11: [`${steel}riposte`], 15: [`${steel}ballad-blade`] }, steelFeatures, S10()),
  sub("torment", "Herald of Torment", "Songweavers are often thought of as musicians that play uplifting songs and tell hopeful stories, but a Herald of Torment uses that same ability to poison the minds of their foes.", false, { 3: [`${torment}poison-mind`], 7: [`${torment}tormented-mind`], 11: [`${torment}mind-worm`], 15: [`${torment}weak-mind-easy-prey`] }, tormentFeatures, S11()),
  sub("legends", "Herald of Legends", "Gained the ability to channel a legendary creature’s power to supplement your own.", true, { 3: [`${legends}legendkeeper`], 7: [`${legends}legendkeeper-7`], 11: [`${legends}banner-bearer`], 15: [`${legends}living-legends`] }, legendsFeatures, S12()),
];

const spells = [
  {
    id: VM,
    name: "Vicious Mockery",
    school: "songweaver",
    tier: 0,
    actions: 1,
    aoe: false,
    range: "12",
    roll: { kind: "damage", dice: "1d6+INT", damageType: "psychic", ignoresArmor: true },
    now: [
      { print: "1d6+INT", as: "1d12+INT", with: "feature.songweaver.snark.words-like-swords" },
      { print: "On hit: target is Taunted until the end of their next turn.", as: "On hit: the target’s mind is Poisoned (until you Poison another creature this way).", with: "feature.songweaver.torment.poison-mind" },
    ],
    text: "Range: 12. Damage: 1d6+INT psychic (ignoring Armor). On hit: target is Taunted until the end of their next turn.",
    highLevels: "+3 damage every 5 Levels.",
    source: src(4, 6),
  },
];

const out = (p, j) => fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
out("src/data/content/classes/songweaver.json", cls);
out("src/data/content/classes/songweaver-subclasses.json", subclasses);
out("src/data/content/spells/songweaver.json", spells);
console.log("written", features.length, "features,", lyricalPool.length + peoplePool.length, "pool entries,", subclasses.length, "subclasses");
