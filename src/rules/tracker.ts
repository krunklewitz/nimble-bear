// The GM's combat tracker (pure functions on a Campaign draft).
// Turn order (Core Rules 3.2, PDF 7, printed 13): heroes go first, in whatever order the table
// likes; monsters typically act last, and a monster (or group) acts at the same time each round.
// Monster armor (Core 3.2 PDF 8, printed 15): Medium −10 damage "from incoming attacks", Heavy −20; crits ignore armor.
// Lab tracker v2 (DESIGN.md §12): armor is a number the GM can change (encounter builder, tracker), taken off each
// attack; crits and abilities whose text says "ignoring armor" skip it.
// Minions (Core p.15; GMG PDF 4, printed 6): no HP, any damage kills them.
// Legendary monsters (GMG PDF 20, printed 38–39): HP per hero; Bloodied at half HP; at 0 HP
// they are Dying and start their Last Stand, regaining the printed HP per hero. Monsters & More
// Solo monsters print a fixed Last Stand instead ("At 0 HP he is dying! 20 more damage and he dies").
// Legendary HP and Last Stand HP are per hero (GMG PDF 21, printed 40: HP depends on armor and on
// how many heroes are in the party), so they follow the heroes in the fight, keeping damage taken.
// A monster added without HP keeps count of the damage it took: hp is then minus that damage and
// there is no hpMax (valid in campaign format 1, so older builds still read it).
import type { Campaign, Combatant, Encounter, Monster } from "./persistence/campaign";

export const ARMOR_REDUCTION = { none: 0, medium: 10, heavy: 20 } as const;
export const MAX_DAMAGE_REDUCTION = 99;

/** A combatant's armor number: the GM's own, else the printed armor's. */
export function armorOf(c: Pick<Combatant, "armor" | "damageReduction">): number {
  return c.damageReduction ?? ARMOR_REDUCTION[c.armor];
}

/** An encounter entry's armor number: the GM's own, else the monster's printed armor. */
export function entryArmor(entry: Encounter["monsters"][number], m: Pick<Monster, "armor">): number {
  return entry.damageReduction ?? ARMOR_REDUCTION[m.armor];
}

const clampReduction = (n: number) => Math.max(0, Math.min(MAX_DAMAGE_REDUCTION, Math.round(Number.isFinite(n) ? n : 0)));

/** Damage a monster actually takes from one attack after armor. Crits (and "ignoring armor") skip it. */
export function damageAfterArmor(amount: number, reduction: number, ignoreArmor: boolean): number {
  const n = Math.max(0, Math.floor(amount));
  return ignoreArmor ? n : Math.max(0, n - Math.max(0, reduction));
}

/** One attack typed in the damage box: its damage, and whether it ignores armor ("18!"). */
export interface Hit {
  amount: number;
  ignoreArmor: boolean;
}

/**
 * Reads the damage box: one number per attack, "12+7" (armor comes off each, Core p.15), and "!" after one that
 * ignores armor (a crit, or its text says so): "18!+7". Null when it isn't that.
 */
export function parseHits(text: string): Hit[] | null {
  const t = text.trim();
  if (!/^\d+\s*!?(\s*\+\s*\d+\s*!?)*$/.test(t)) return null;
  const hits = t.split("+").map((x) => ({ amount: Number(x.replace("!", "").trim()), ignoreArmor: x.includes("!") }));
  return hits.length > 20 ? null : hits;
}

/** What each attack does after armor (ignoreAll: every attack ignores armor). */
export function hitsAfterArmor(hits: Hit[], reduction: number, ignoreAll: boolean): number[] {
  return hits.map((h) => damageAfterArmor(h.amount, reduction, ignoreAll || h.ignoreArmor));
}

/** Sets a combatant's armor number for this fight (0–99). */
export function setArmor(draft: Campaign, id: string, reduction: number): void {
  const c = find(draft, id);
  if (c) c.damageReduction = clampReduction(reduction);
}

/** Sets an encounter entry's armor number (0–99); the printed armor's number clears it. */
export function setEntryArmor(encounter: Encounter, monsterId: string, reduction: number, m: Pick<Monster, "armor">): void {
  const e = encounter.monsters.find((x) => x.monsterId === monsterId);
  if (!e) return;
  const n = clampReduction(reduction);
  if (n === ARMOR_REDUCTION[m.armor]) delete e.damageReduction;
  else e.damageReduction = n;
}

/** A hero joining a fight: a name, and the character id when a player shared that hero. */
export type HeroEntry = string | { name: string; characterId?: string | undefined };

export function heroCombatant(hero: HeroEntry, id: string): Combatant {
  const h = typeof hero === "string" ? { name: hero } : hero;
  return { id, kind: "hero", name: h.name.trim(), ...(h.characterId ? { characterId: h.characterId } : {}), armor: "none", minion: false, done: false, defeated: false, conditions: [] };
}

/** Combatants for an encounter: heroes first (in the order given), then each monster, numbered. */
export function combatantsFor(encounter: Encounter, monsters: Monster[], heroes: HeroEntry[], newId: () => string): Combatant[] {
  const out: Combatant[] = heroes.filter((h) => (typeof h === "string" ? h : h.name).trim()).map((h) => heroCombatant(h, newId()));
  // Legendary HP is per hero: the heroes named for the fight, else the encounter's hero levels.
  const heroCount = heroCountFor(out.length, encounter);
  for (const entry of encounter.monsters) {
    const m = monsters.find((x) => x.id === entry.monsterId);
    if (!m) continue;
    out.push(...monsterCombatants(m, entry.count, 0, heroCount, newId, entry.damageReduction));
  }
  return out;
}

/** `count` combatants for a monster, numbered after the `already` of it in the fight ("Goblin 4"). */
function monsterCombatants(m: Monster, count: number, already: number, heroCount: number, newId: () => string, damageReduction?: number): Combatant[] {
  const numbered = already + count > 1;
  return Array.from({ length: count }, (_, i) => ({
    id: newId(),
    kind: "monster" as const,
    name: numbered ? `${m.name} ${already + i + 1}` : m.name,
    monsterId: m.id,
    ...hpFor(m, heroCount),
    armor: m.armor,
    ...(damageReduction === undefined ? {} : { damageReduction }),
    minion: m.minion,
    done: false,
    defeated: false,
    conditions: [],
  }));
}

/**
 * A book monster joining a running fight (reinforcements, v0.8.12), at the end, with its stat
 * block. Numbered after the ones of it already in the fight; Legendary HP for the heroes in it.
 */
export function addMonsters(draft: Campaign, monsterId: string, count: number, newId: () => string): void {
  const m = draft.monsters.find((x) => x.id === monsterId);
  const t = draft.tracker;
  if (!m || !t.active) return;
  const n = Math.max(1, Math.min(20, Math.floor(count)));
  const already = t.combatants.filter((c) => c.monsterId === m.id).length;
  // A lone "Goblin" becomes "Goblin 1" when a second one joins, so the names stay apart.
  if (already === 1) {
    const only = t.combatants.find((c) => c.monsterId === m.id);
    if (only && only.name === m.name) only.name = `${m.name} 1`;
  }
  const encounter = draft.encounters.find((e) => e.id === t.encounterId);
  const heroCount = heroCountFor(t.combatants.filter((c) => c.kind === "hero").length, encounter);
  // The running encounter's armor number for this monster, if the GM set one.
  const reduction = encounter?.monsters.find((e) => e.monsterId === m.id)?.damageReduction;
  t.combatants.push(...monsterCombatants(m, n, already, heroCount, newId, reduction));
}

/** Heroes in the fight, for a Legendary monster's turns each round (at least 1). */
export function heroTurns(draft: Campaign): number {
  return Math.max(1, draft.tracker.combatants.filter((c) => c.kind === "hero").length);
}

/**
 * A Legendary monster takes one of its turns: it acts after EACH hero's turn (GMG PDF 20,
 * printed 39). After the last one it has acted this round; pressed again, its count starts over.
 */
export function legendaryTurn(draft: Campaign, id: string): void {
  const c = find(draft, id);
  if (!c) return;
  if (c.done) {
    delete c.turns;
    c.done = false;
    return;
  }
  const turns = (c.turns ?? 0) + 1;
  if (turns >= heroTurns(draft)) {
    c.done = true;
    c.turns = heroTurns(draft);
  } else c.turns = turns;
}

/** Heroes a Legendary monster's HP is multiplied by: the heroes in the fight, else the encounter's hero levels, at least 1. */
function heroCountFor(heroesInFight: number, encounter: Encounter | undefined): number {
  return Math.max(1, heroesInFight || encounter?.heroLevels.length || 0);
}

/**
 * Recomputes per-hero HP (Legendary monsters) for the heroes now in the fight. Damage taken is
 * kept; a monster still standing keeps at least 1 HP. A Last Stand already started keeps its HP.
 */
export function rescaleLegendary(draft: Campaign): void {
  const t = draft.tracker;
  const encounter = draft.encounters.find((e) => e.id === t.encounterId);
  const heroes = heroCountFor(t.combatants.filter((c) => c.kind === "hero").length, encounter);
  for (const c of t.combatants) {
    const m = c.kind === "monster" && c.monsterId ? draft.monsters.find((x) => x.id === c.monsterId) : undefined;
    if (!m || m.minion) continue;
    if (m.lastStandHpPerHero !== undefined) {
      const lastStandHp = m.lastStandHpPerHero * heroes;
      if (c.lastStand && c.hp !== undefined && c.hpMax !== undefined) {
        const taken = c.hpMax - c.hp;
        c.hpMax = lastStandHp;
        if (c.hp > 0) c.hp = Math.max(1, lastStandHp - taken);
      }
      // The HP End Last Stand puts back follows the hero count too (audit 2026-12-11).
      if (c.lastStand && c.beforeLastStand && m.hpPerHero !== undefined) {
        const b = c.beforeLastStand;
        const max = m.hpPerHero * heroes;
        const taken = b.hpMax - b.hp;
        c.beforeLastStand = { hpMax: max, hp: b.hp > 0 ? Math.max(1, max - taken) : b.hp };
      }
      c.lastStandHp = lastStandHp;
    }
    if (m.hpPerHero !== undefined && !c.lastStand && c.hp !== undefined && c.hpMax !== undefined) {
      const max = m.hpPerHero * heroes;
      const taken = c.hpMax - c.hp;
      c.hpMax = max;
      if (c.hp > 0) c.hp = Math.max(1, max - taken);
    }
  }
}

/** Heroes joining a running fight: after the heroes already in it (heroes go first). Legendary HP follows. */
/** True when a hero (by character id, else by name, any case) is already in the fight. */
export function heroInFight(draft: Campaign, hero: { name: string; characterId?: string | undefined }): boolean {
  const norm = (x: string) => x.trim().toLowerCase();
  return draft.tracker.active && draft.tracker.combatants.some((c) => c.kind === "hero" && ((hero.characterId !== undefined && c.characterId === hero.characterId) || norm(c.name) === norm(hero.name)));
}

/**
 * Adds heroes to the tracker (Party tab "Add to tracker"). With no fight running, starts one with
 * just them; an encounter started later keeps them (startEncounter). Heroes already in are skipped.
 */
export function addToTracker(draft: Campaign, heroes: { name: string; characterId?: string | undefined }[], newId: () => string): void {
  if (!draft.tracker.active) draft.tracker = { active: true, round: 1, combatants: [] };
  addHeroes(draft, heroes.filter((h) => !heroInFight(draft, h)), newId);
}

/** A fight with heroes in it but no monsters yet (started from the Party tab). */
export const heroesOnly = (draft: Campaign): boolean => draft.tracker.active && draft.tracker.combatants.length > 0 && draft.tracker.combatants.every((c) => c.kind === "hero");

export function addHeroes(draft: Campaign, heroes: HeroEntry[], newId: () => string): void {
  const list = draft.tracker.combatants;
  const at = list.findLastIndex((c) => c.kind === "hero") + 1;
  list.splice(at, 0, ...heroes.filter((h) => (typeof h === "string" ? h : h.name).trim()).map((h) => heroCombatant(h, newId())));
  rescaleLegendary(draft);
}

function hpFor(m: Monster, heroCount: number): Partial<Combatant> {
  if (m.minion) return {};
  const hp = m.hpPerHero !== undefined ? m.hpPerHero * heroCount : m.hp;
  return {
    ...(hp === undefined ? {} : { hp, hpMax: hp }),
    ...(m.legendary || m.lastStandHp !== undefined ? { legendary: true } : {}),
    ...(m.lastStandHpPerHero !== undefined ? { lastStandHp: m.lastStandHpPerHero * heroCount } : m.lastStandHp !== undefined ? { lastStandHp: m.lastStandHp } : {}),
  };
}

/**
 * Any monster (not a minion) at half HP or less and above 0, before a Last Stand: Bloodied. Not only Legendary ones
 * (GM's ruling, Lab 2026-12-10): its Bloodied abilities are in effect, as the map ring and HP colour already show.
 */
export function isBloodied(c: Combatant): boolean {
  return c.kind === "monster" && !c.minion && !c.lastStand && c.hp !== undefined && c.hpMax !== undefined && c.hpMax > 0 && c.hp > 0 && c.hp <= c.hpMax / 2;
}

/** Starts a Legendary monster's Last Stand: it regains its Last Stand HP and is Dying until that is gone. */
export function startLastStand(draft: Campaign, id: string): void {
  const c = find(draft, id);
  if (!c || c.lastStand || c.lastStandHp === undefined) return;
  if (c.hp !== undefined && c.hpMax !== undefined) c.beforeLastStand = { hp: Math.max(0, c.hp), hpMax: c.hpMax };
  c.lastStand = true;
  c.hp = c.lastStandHp;
  c.hpMax = c.lastStandHp;
  c.defeated = false;
}

/**
 * Ends a Last Stand started by mistake (Lab Phase E, 2026-12-10): its HP go back to what they were when it started, at
 * least 1 (an automatic start was at 0 HP). A Last Stand from before this version has no saved HP: its HP maximum comes
 * from the monster's stat block for the heroes in the fight.
 */
export function endLastStand(draft: Campaign, id: string): void {
  const c = find(draft, id);
  if (!c?.lastStand) return;
  const before = c.beforeLastStand;
  const m = c.monsterId ? draft.monsters.find((x) => x.id === c.monsterId) : undefined;
  const heroes = heroCountFor(draft.tracker.combatants.filter((x) => x.kind === "hero").length, draft.encounters.find((e) => e.id === draft.tracker.encounterId));
  const max = before?.hpMax ?? (m?.hpPerHero !== undefined ? m.hpPerHero * heroes : m?.hp);
  delete c.lastStand;
  delete c.beforeLastStand;
  c.defeated = false;
  if (max !== undefined) {
    c.hpMax = max;
    c.hp = Math.min(max, Math.max(1, before?.hp ?? 1));
  }
}

/**
 * Brings a defeated combatant back into the fight (Lab Phase E, 2026-12-10): back at 1 HP if it had none. A minion,
 * or a monster with no HP set, just stands again.
 */
export function bringBack(draft: Campaign, id: string): void {
  const c = find(draft, id);
  if (!c) return;
  c.defeated = false;
  c.done = false;
  // A Legendary monster starts counting hero turns again (audit 2026-12-11).
  delete c.turns;
  if (!c.minion && c.hpMax !== undefined && (c.hp === undefined || c.hp <= 0)) c.hp = 1;
}

export function startEncounter(draft: Campaign, encounterId: string, heroes: HeroEntry[], newId: () => string): void {
  const enc = draft.encounters.find((e) => e.id === encounterId);
  if (!enc) return;
  // Heroes already waiting in a fight with no monsters (added from the Party tab) stay, first.
  const waiting: HeroEntry[] = heroesOnly(draft) ? draft.tracker.combatants.map((c) => ({ name: c.name, characterId: c.characterId })) : [];
  const norm = (x: string) => x.trim().toLowerCase();
  const isWaiting = (h: HeroEntry) => {
    const e = typeof h === "string" ? { name: h, characterId: undefined } : h;
    return waiting.some((w) => typeof w !== "string" && ((e.characterId !== undefined && w.characterId === e.characterId) || norm(w.name) === norm(e.name)));
  };
  draft.tracker = { active: true, round: 1, encounterId, combatants: combatantsFor(enc, draft.monsters, [...waiting, ...heroes.filter((h) => !isWaiting(h))], newId) };
}

/** Links a combatant to a token on the map (or unlinks it with undefined). A token links to one combatant only. */
export function linkToken(draft: Campaign, id: string, tokenId: string | undefined): void {
  const c = find(draft, id);
  if (!c) return;
  if (tokenId) for (const other of draft.tracker.combatants) if (other.tokenId === tokenId) delete other.tokenId;
  if (tokenId) c.tokenId = tokenId;
  else delete c.tokenId;
}

export function endEncounter(draft: Campaign): void {
  draft.tracker = { active: false, round: 0, combatants: [] };
}

const find = (draft: Campaign, id: string) => draft.tracker.combatants.find((c) => c.id === id);

/**
 * Applies damage: one number, or one per attack (armor comes off each). Returns what was actually taken (after
 * armor), or null if the combatant is gone.
 */
export function damageCombatant(draft: Campaign, id: string, amount: number | Hit[], ignoreArmor: boolean): number | null {
  const c = find(draft, id);
  if (!c) return null;
  if (c.kind === "hero") return null; // Heroes track their own HP on their sheets.
  const hits = typeof amount === "number" ? [{ amount, ignoreArmor: false }] : amount;
  const taken = hitsAfterArmor(hits, armorOf(c), ignoreArmor).reduce((a, b) => a + b, 0);
  if (c.minion) {
    if (taken > 0) c.defeated = true;
    return taken;
  }
  if (c.hpMax === undefined) {
    // No HP set: keep count of the damage taken (the GM decides when it falls).
    c.hp = (c.hp ?? 0) - taken;
    return taken;
  }
  if (c.hp !== undefined) {
    c.hp = Math.max(0, c.hp - taken);
    if (c.hp === 0) {
      // Reduced to 0: a Legendary monster with Last Stand HP starts its Last Stand instead of
      // dying (damage past 0 isn't carried over: the book doesn't say it is).
      if (c.lastStandHp !== undefined && !c.lastStand) startLastStand(draft, c.id);
      else c.defeated = true;
    }
  }
  return taken;
}

export function healCombatant(draft: Campaign, id: string, amount: number): void {
  const c = find(draft, id);
  if (!c || c.hp === undefined) return;
  if (c.hpMax === undefined) {
    // No HP set: healing takes back damage taken.
    c.hp = Math.min(0, c.hp + Math.max(0, Math.floor(amount)));
    return;
  }
  c.hp = Math.min(c.hpMax, c.hp + Math.max(0, Math.floor(amount)));
  if (c.hp > 0) c.defeated = false;
}

export function setDefeated(draft: Campaign, id: string, defeated: boolean): void {
  const c = find(draft, id);
  if (c) c.defeated = defeated;
}

export function toggleDone(draft: Campaign, id: string): void {
  const c = find(draft, id);
  if (c) c.done = !c.done;
}

/** Starts the next round: everyone may act again. */
export function nextRound(draft: Campaign): void {
  draft.tracker.round += 1;
  for (const c of draft.tracker.combatants) {
    c.done = false;
    delete c.turns;
  }
}

/** The tracker's groups: heroes, monsters still fighting, and defeated monsters (Out). */
export function trackerGroup(c: Combatant): "hero" | "monster" | "out" {
  return c.kind === "hero" ? "hero" : c.defeated ? "out" : "monster";
}

/** Moves a combatant up or down within its own group (audit 2026-12-11: it used to swap across groups unseen). */
export function moveCombatant(draft: Campaign, id: string, by: -1 | 1): void {
  const list = draft.tracker.combatants;
  const i = list.findIndex((c) => c.id === id);
  const me = list[i];
  if (!me) return;
  let j = i + by;
  while (j >= 0 && j < list.length && trackerGroup(list[j] as Combatant) !== trackerGroup(me)) j += by;
  if (j < 0 || j >= list.length) return;
  const a = list[i];
  const b = list[j];
  if (!a || !b) return;
  list[i] = b;
  list[j] = a;
}

/** Adds a condition. A numbered one ("Empowered 2") replaces the same condition with another number. */
export function addCondition(draft: Campaign, id: string, condition: string): void {
  const c = find(draft, id);
  if (!c || !condition || c.conditions.includes(condition)) return;
  const numbered = /^(.*\S)\s+\d+$/.exec(condition);
  if (numbered?.[1]) {
    const base = numbered[1];
    c.conditions = c.conditions.filter((x) => !(x.startsWith(`${base} `) && /^\d+$/.test(x.slice(base.length + 1))));
  }
  c.conditions.push(condition);
}

export function removeCondition(draft: Campaign, id: string, condition: string): void {
  const c = find(draft, id);
  if (c) c.conditions = c.conditions.filter((x) => x !== condition);
}

/** Adds someone to the fight (a hero goes after the other heroes, and Legendary HP follows). */
export function addCombatant(draft: Campaign, combatant: Combatant): void {
  if (combatant.kind === "hero") {
    const list = draft.tracker.combatants;
    list.splice(list.findLastIndex((c) => c.kind === "hero") + 1, 0, combatant);
    rescaleLegendary(draft);
  } else draft.tracker.combatants.push(combatant);
}

export function removeCombatant(draft: Campaign, id: string): void {
  const hero = find(draft, id)?.kind === "hero";
  draft.tracker.combatants = draft.tracker.combatants.filter((c) => c.id !== id);
  if (hero) rescaleLegendary(draft);
}

/** Damage taken by a monster that has no HP set (it keeps count instead), else undefined. */
export function damageTakenWithoutHp(c: Combatant): number | undefined {
  return c.kind === "monster" && !c.minion && c.hpMax === undefined ? Math.max(0, -(c.hp ?? 0)) : undefined;
}

export type Reveal = NonNullable<Combatant["reveal"]>;
export const NOTHING_REVEALED: Reveal = { name: false, status: false, conditions: false, abilities: [] };

/** Sets what players are shown about a combatant (nothing at all removes it from their list). */
export function setReveal(draft: Campaign, id: string, reveal: Reveal): void {
  const c = find(draft, id);
  if (!c) return;
  const any = reveal.name || reveal.status || reveal.conditions || reveal.abilities.length > 0;
  if (any) c.reveal = { ...reveal, abilities: [...new Set(reveal.abilities)] };
  else delete c.reveal;
}

/** A plain word for how a monster is doing, for players (no HP numbers). */
export function statusWord(c: Combatant): string {
  if (c.defeated) return "Defeated";
  if (c.lastStand) return "Last Stand";
  if (isBloodied(c)) return "Bloodied";
  if ((damageTakenWithoutHp(c) ?? 0) > 0) return "Hurt";
  if (c.minion || c.hp === undefined || c.hpMax === undefined) return "Standing";
  return c.hp >= c.hpMax ? "Unhurt" : "Hurt";
}

/** What a linked monster's token shows everyone: its HP bar and its conditions (both on by default). */
export function setTokenShows(draft: Campaign, id: string, change: Partial<{ hp: boolean; conditions: boolean; name: boolean }>): void {
  const c = find(draft, id);
  if (!c) return;
  c.tokenShows = { ...(c.tokenShows ?? { hp: true, conditions: true }), ...change };
}

/**
 * Whether a linked token shows the monster's name on the map. Unless the GM ticked it on or off, it follows "reveal
 * name", so a hidden monster's name isn't given away (audit 2026-12-11).
 */
export function showsTokenName(c: Combatant): boolean {
  return c.tokenShows?.name ?? c.reveal?.name === true;
}
