// Experimental monster builder wizard (Lab, user request 2026-12-11), following the GM's Guide: the Monster Builder
// table and Flavorful Monster Abilities (GMG printed 26–27) and the Legendary Monster Builder (printed 40). The
// numbers come from rules/monsterBuilder.ts; this file only asks the questions and shows the result.
import { useMemo, useState } from "react";
import { cryptoRng } from "../../platform/random";
import type { Armor, Monster } from "../../rules/persistence/campaign";
import { BUILDER_LEVELS, DIE_GUIDE, FLAVOR_ABILITIES, LEGENDARY_TABLE, buildMonster, builderRow, isSingleUse, keptAbilities, legendaryRow, rediceAttack, startFrom, stepUp, type BuildInput, type StartingPoint, type BuildKind, type FlavorAbility } from "../../rules/monsterBuilder";
import { useCampaign } from "./CampaignContext";
import { MonsterDetails, hpText } from "./MonstersTab";

const STEPS = ["Kind", "Level & armor", "Attacks", "Ability", "Review"] as const;

const START: BuildInput = {
  kind: "monster",
  name: "",
  size: "medium",
  type: "",
  level: "1",
  armor: "none",
  attacks: 1,
  attackName: "Attack",
  reach: "Reach 1",
  die: "book",
  noAbilityBoost: "hp",
  smallName: "Move & Strike",
  bigName: "Big Attack",
  bloodied: "",
  lastStand: "",
  speed: "6",
};

const ARMORS: { id: Armor; label: string }[] = [
  { id: "none", label: "None" },
  { id: "medium", label: "Medium" },
  { id: "heavy", label: "Heavy" },
];

/** Which ability was picked: a row and column of the flavor table, written by hand, or none. */
type AbilityPick = { kind: "table"; row: number; col: 0 | 1 } | { kind: "own" } | { kind: "none" };

export function MonsterBuilder({ onDone, from }: { onDone: (saved?: Monster) => void; from?: Monster | undefined }) {
  const book = useCampaign();
  const [step, setStep] = useState(0);
  const first = useMemo(() => (from ? startFrom(from) : undefined), [from]);
  const [b, setB] = useState<BuildInput>(first ? { ...START, ...first.input } : START);
  /** Building from one of the GM's monsters: which one, and which of its abilities stay. */
  const [base, setBase] = useState<Monster | undefined>(from);
  const [kept, setKept] = useState<StartingPoint["abilities"]>(first?.abilities ?? []);
  const [replace, setReplace] = useState(false);
  /** Legendary with a kept single-use ability: add the optional Breathe In action. */
  const [breathe, setBreathe] = useState(true);
  const [pick, setPick] = useState<AbilityPick>({ kind: "none" });
  const [own, setOwn] = useState<FlavorAbility>({ name: "", text: "" });
  const [rolled, setRolled] = useState<number | null>(null);
  const [error, setError] = useState("");
  const set = (patch: Partial<BuildInput>) => setB((x) => ({ ...x, ...patch }));

  const ability = useMemo<FlavorAbility | undefined>(
    () => (pick.kind === "table" ? FLAVOR_ABILITIES[pick.row]?.[pick.col] : pick.kind === "own" && own.name.trim() ? { name: own.name.trim(), text: own.text.trim() } : undefined),
    [pick, own],
  );
  const keep = useMemo(() => (base ? keptAbilities(kept, b.kind === "legendary") : []), [base, kept, b.kind]);
  const singleUseKept = keep.some((k) => isSingleUse(k.text));
  const preview = useMemo(
    () => buildMonster({ ...b, ability, keep: base ? keep : undefined, breatheIn: b.kind === "legendary" && singleUseKept && breathe }),
    [b, ability, base, keep, singleUseKept, breathe],
  );
  // A copy keeping the original's name gets the new kind or level after it: "Yeti (Legendary)".
  const copyName = base && preview.monster.name === base.name ? `${base.name} (${b.kind === "legendary" ? "Legendary" : b.kind === "minion" ? "minion" : `level ${preview.monster.level}`})` : preview.monster.name;
  const loadFrom = (id: string) => {
    const m = book.get().monsters.find((x) => x.id === id);
    setBase(m);
    setReplace(false);
    if (!m) {
      setB(START);
      setKept([]);
      return;
    }
    const sp = startFrom(m);
    setB({ ...START, ...sp.input });
    setKept(sp.abilities);
    setPick({ kind: "none" });
  };
  const legendary = b.kind === "legendary";
  const minion = b.kind === "minion";

  const setKind = (kind: BuildKind) => {
    // Legendary levels are the party's average level (1–20); the others use the table's levels, 1/3 to 20.
    const level = kind === "legendary" ? (BUILDER_LEVELS.includes(b.level) && !b.level.includes("/") ? b.level : "1") : b.level;
    set({ kind, level, hpLevel: level, damageLevel: level, ...(kind !== "monster" ? { attacks: 1 } : {}) });
  };
  const setLevel = (level: string) => set({ level, hpLevel: level, damageLevel: level });

  const save = async () => {
    const replacing = replace && base;
    const monster: Monster = { ...preview.monster, name: replacing ? preview.monster.name : copyName, id: replacing ? base.id : `monster.${book.newId()}` };
    try {
      await book.update(replacing ? `Rebuild ${base.name}` : `Build ${monster.name}`, (c) => {
        // Replacing keeps the id, so encounters with it get the new stats.
        if (replacing) c.monsters = c.monsters.map((x) => (x.id === base.id ? monster : x));
        else c.monsters.push(monster);
      });
      onDone(monster);
    } catch {
      setError("It couldn't be saved: check the name.");
    }
  };

  const canNext = step !== 0 || b.name.trim().length > 0;

  return (
    <div className="tab-body monster-builder">
      <h2>
        Build a monster <span className="small">(experimental, GM's Guide p.26–27 and p.40)</span>
      </h2>
      <ol className="builder-steps small" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? "current" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
            {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <>
          <label className="field">
            Start from one of your monsters (optional)
            <select value={base?.id ?? ""} onChange={(e) => loadFrom(e.target.value)}>
              <option value="">A new monster</option>
              {[...book.get().monsters]
                .sort((x, y) => x.name.localeCompare(y.name))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (level {m.level}
                    {m.legendary ? `, ${m.legendary}` : m.minion ? ", minion" : ""})
                  </option>
                ))}
            </select>
          </label>
          {base && <p className="small">Its name, size, type, speed, armor and abilities are filled in. Choose a kind and level, and the builder gives it that level's HP and attacks; you choose which of its own abilities to keep.</p>}
          <fieldset className="choice">
            <legend>What kind of monster?</legend>
            <KindOption kind="monster" current={b.kind} onPick={setKind} label="Monster" detail="Uses the Monster Builder table: HP, damage and Save DC by level." />
            <KindOption kind="minion" current={b.kind} onPick={setKind} label="Minion" detail="No HP (any damage kills it). One damage die, can't crit, misses on a 1, ignores dis/advantage (GMG p.6)." />
            <KindOption kind="legendary" current={b.kind} onPick={setKind} label="Legendary" detail="Fights the whole party alone: HP per hero, acts after each hero's turn, Bloodied and Last Stand (GMG p.40)." />
          </fieldset>
          <label className="field">
            Name
            <input value={b.name} onChange={(e) => set({ name: e.target.value })} placeholder="Frost Troll" />
          </label>
          <div className="row">
            <label className="field">
              Type
              <input value={b.type} onChange={(e) => set({ type: e.target.value })} placeholder="giant, undead…" />
            </label>
            <label className="field">
              Size
              <input className="small-input" value={b.size} onChange={(e) => set({ size: e.target.value })} />
            </label>
            <label className="field">
              Speed
              <input className="small-input" value={b.speed} onChange={(e) => set({ speed: e.target.value })} />
            </label>
          </div>
          <p className="small">Unless noted, monsters are medium-sized, unarmored, Speed 6, attack with Reach 1 and roll 1d20 for saves (GMG p.6).</p>
        </>
      )}

      {step === 1 && (
        <>
          <label className="field">
            {legendary ? "Average level of the party (level N heroes face a level N legendary monster; its HP is per hero)" : "Level"}
            <select value={b.level} onChange={(e) => setLevel(e.target.value)}>
              {(legendary ? LEGENDARY_TABLE.map((r) => String(r.heroLevel)) : BUILDER_LEVELS).map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {legendary && <p className="small">For an easier encounter use the stats 1 or 2 levels lower; for a harder one, 1 or 2 higher (GMG p.40).</p>}
          <fieldset className="choice">
            <legend>Armor{minion ? "" : " (and the HP that goes with it)"}</legend>
            {ARMORS.map((a) => {
              const lr = legendaryRow(Number(b.level) || 1);
              const hp = legendary ? lr.hp[a.id] : minion ? undefined : builderRow(b.hpLevel ?? b.level).hp[a.id];
              const missing = legendary ? hp === undefined : !minion && hp === undefined;
              const caution = legendary ? lr.harder.includes(a.id) : builderRow(b.level).notRecommended.includes(a.id);
              const hpLabel = legendary && Array.isArray(hp) ? `${hp[0]} HP per hero (${hp[1]} at the Last Stand)` : typeof hp === "number" ? `${hp} HP` : "";
              return (
                <label key={a.id} className={`option ${b.armor === a.id ? "selected" : ""}`}>
                  <input type="radio" name="armor" checked={b.armor === a.id} disabled={missing} onChange={() => set({ armor: a.id })} />
                  <span>
                    <strong>{a.label}</strong>
                    {hpLabel && <span className="small option-detail">{hpLabel}</span>}
                    {missing && <span className="small option-detail">Not at this level.</span>}
                    {caution && <span className="small option-detail warn">{legendary ? "May be more challenging than intended for unprepared parties." : "Not recommended this early."}</span>}
                  </span>
                </label>
              );
            })}
          </fieldset>
          {b.kind === "monster" && (
            <>
              <p className="small">
                <strong>Mix and match</strong> (GMG p.26): take the HP of one level and the damage of another. A level 5 glass cannon (mage, assassin) could have level 3 HP and level 7 damage; a tank, the opposite.
              </p>
              <div className="row">
                <button type="button" onClick={() => set({ hpLevel: b.level, damageLevel: b.level })}>
                  Balanced
                </button>
                <button type="button" onClick={() => set({ hpLevel: shift(b.level, -2), damageLevel: shift(b.level, 2) })}>
                  Glass cannon
                </button>
                <button type="button" onClick={() => set({ hpLevel: shift(b.level, 2), damageLevel: shift(b.level, -2) })}>
                  Tank
                </button>
              </div>
              <div className="row">
                <LevelSelect label="HP of level" value={b.hpLevel ?? b.level} onChange={(v) => set({ hpLevel: v })} />
                <LevelSelect label="Damage of level" value={b.damageLevel ?? b.level} onChange={(v) => set({ damageLevel: v })} />
              </div>
            </>
          )}
        </>
      )}

      {step === 2 && (
        <>
          {legendary ? (
            <>
              <p className="small">Legendary monsters usually have 2 actions: one that moves (or has other use) and deals a small amount of damage, and one that deals big damage if it's already in position (GMG p.40).</p>
              <div className="row">
                <label className="field">
                  Small action
                  <input value={b.smallName} onChange={(e) => set({ smallName: e.target.value })} />
                </label>
                <label className="field">
                  Big action
                  <input value={b.bigName} onChange={(e) => set({ bigName: e.target.value })} />
                </label>
              </div>
            </>
          ) : (
            <div className="row">
              <label className="field">
                Attack name
                <input value={b.attackName} onChange={(e) => set({ attackName: e.target.value })} placeholder="Claw, Bite, Spear" />
              </label>
              {b.kind === "monster" && (
                <label className="field">
                  Attacks a round
                  <select value={b.attacks} onChange={(e) => set({ attacks: Number(e.target.value) as 1 | 2 | 3 })}>
                    {([1, 2, 3] as const).map((n) => (
                      <option key={n} value={n} disabled={builderRow(b.damageLevel ?? b.level).damage[n - 1] === undefined}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
          <label className="field">
            Reach or range
            <input value={b.reach} onChange={(e) => set({ reach: e.target.value })} placeholder="Reach 1, Range 8" />
          </label>
          <fieldset className="choice">
            <legend>Dice</legend>
            {!legendary && (
              <label className={`option compact ${b.die === "book" ? "selected" : ""}`}>
                <input type="radio" name="die" checked={b.die === "book"} onChange={() => set({ die: "book" })} />
                <span>{minion ? "Closest single die to the table's damage" : "The table's sample dice"}</span>
              </label>
            )}
            {DIE_GUIDE.map((g) => (
              <label key={g.sides} className={`option compact ${b.die === g.sides || (legendary && b.die === "book" && g.sides === 8) ? "selected" : ""}`}>
                <input type="radio" name="die" checked={b.die === g.sides || (legendary && b.die === "book" && g.sides === 8)} onChange={() => set({ die: g.sides })} />
                <span>
                  d{g.sides}
                  {g.sides === 8 ? " (default)" : ""} <span className="small">{g.note}</span>
                </span>
              </label>
            ))}
            <p className="small">Any die size is fine as long as the damage stays about the same (GMG p.26).</p>
          </fieldset>
          <AttackPreview m={preview.monster} />
        </>
      )}

      {step === 3 && (
        <>
          {base && kept.length > 0 && (
            <fieldset className="choice">
              <legend>Keep from {base.name}</legend>
              {legendary && <p className="small">Like the book's legendaries, an attack can become its small or big action: its dice are re-sized to the table's damage and its effects (range, uses, Prone…) stay (GMG p.40–41).</p>}
              {kept.map((a, i) =>
                legendary && a.attack ? (
                  <LegendaryKeep
                    key={i}
                    a={a}
                    targets={legendaryRow(Number(b.level) || 1)}
                    onChange={(patch) => setKept(kept.map((x, j) => (j === i ? { ...x, ...patch } : x)))}
                  />
                ) : (
                <label key={i} className={`option compact ${a.keep ? "selected" : ""}`}>
                  <input type="checkbox" checked={a.keep} onChange={() => setKept(kept.map((x, j) => (j === i ? { ...x, keep: !x.keep } : x)))} />
                  <span>
                    <strong>{a.name}</strong>
                    {a.text && <span className="small"> {a.text}</span>}
                    {a.attack && <span className="small option-detail">{a.keep ? "Kept as written: its dice aren't scaled to the new level." : "Replaced by the builder's attacks."}</span>}
                  </span>
                </label>
                ),
              )}
              {legendary && singleUseKept && (
                <label className={`option compact ${breathe ? "selected" : ""}`}>
                  <input type="checkbox" checked={breathe} onChange={() => setBreathe(!breathe)} />
                  <span>
                    <strong>Add Wind Up / Breathe In</strong> <span className="small">An optional action to regain a single-use ability instead of attacking (GMG p.38).</span>
                  </span>
                </label>
              )}
            </fieldset>
          )}
          <p className="small">
            Monsters are assumed to have a simple ability that makes them hit harder or last longer. Roll 1d20 and choose a column, or pick one (GMG p.27).{" "}
            {legendary ? "" : "With no ability, its HP or damage goes up one step."}
          </p>
          <div className="row">
            <button
              type="button"
              onClick={() => {
                const r = cryptoRng(20);
                setRolled(r);
                setPick({ kind: "table", row: r - 1, col: pick.kind === "table" ? pick.col : 0 });
              }}
            >
              Roll 1d20
            </button>
            {rolled !== null && <strong aria-live="polite">Rolled {rolled}</strong>}
          </div>
          <label className="field">
            Ability
            <select
              value={pick.kind === "table" ? `${pick.row}:${pick.col}` : pick.kind}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "none" || v === "own") setPick({ kind: v });
                else {
                  const [row, col] = v.split(":").map(Number);
                  setPick({ kind: "table", row: row ?? 0, col: col === 1 ? 1 : 0 });
                }
              }}
            >
              <option value="none">No ability</option>
              <option value="own">My own ability…</option>
              {FLAVOR_ABILITIES.map((pair, i) =>
                pair.map((a, col) => (
                  <option key={`${i}:${col}`} value={`${i}:${col}`}>
                    {i + 1}
                    {col === 0 ? "A" : "B"}. {a.name}
                  </option>
                )),
              )}
            </select>
          </label>
          {pick.kind === "table" && (
            <div className="row">
              {([0, 1] as const).map((col) => {
                const a = FLAVOR_ABILITIES[pick.row]?.[col];
                return (
                  a && (
                    <label key={col} className={`option ${pick.col === col ? "selected" : ""}`}>
                      <input type="radio" name="flavor-col" checked={pick.col === col} onChange={() => setPick({ ...pick, col })} />
                      <span>
                        <strong>{a.name}.</strong> <span className="small">{a.text}</span>
                      </span>
                    </label>
                  )
                );
              })}
            </div>
          )}
          {pick.kind === "table" && /\bX\b/.test(ability?.text ?? "") && <p className="small warn">Its text has an X: change it on the Monsters tab after saving (Edit).</p>}
          {pick.kind === "own" && (
            <>
              <label className="field">
                Ability name
                <input value={own.name} onChange={(e) => setOwn({ ...own, name: e.target.value })} />
              </label>
              <label className="field">
                What it does
                <textarea rows={3} value={own.text} onChange={(e) => setOwn({ ...own, text: e.target.value })} />
              </label>
            </>
          )}
          {!ability && b.kind === "monster" && (
            <fieldset className="choice">
              <legend>No ability: increase one step</legend>
              <label className={`option compact ${b.noAbilityBoost === "hp" ? "selected" : ""}`}>
                <input type="radio" name="boost" checked={b.noAbilityBoost === "hp"} onChange={() => set({ noAbilityBoost: "hp" })} />
                <span>HP (as level {stepUp(b.hpLevel ?? b.level)})</span>
              </label>
              <label className={`option compact ${b.noAbilityBoost === "damage" ? "selected" : ""}`}>
                <input type="radio" name="boost" checked={b.noAbilityBoost === "damage"} onChange={() => set({ noAbilityBoost: "damage" })} />
                <span>Damage (as level {stepUp(b.damageLevel ?? b.level)})</span>
              </label>
            </fieldset>
          )}
          {legendary && (
            <>
              <label className="field">
                Bloodied (what changes at half HP)
                <textarea rows={2} value={b.bloodied} onChange={(e) => set({ bloodied: e.target.value })} placeholder="Its damage increases to d12s." />
              </label>
              <label className="field">
                Last Stand (what it does once its HP runs out)
                <textarea rows={2} value={b.lastStand} onChange={(e) => set({ lastStand: e.target.value })} placeholder="It moves and uses its big attack each turn." />
              </label>
              <p className="small">A good legendary monster feels almost puzzle-like: give it abilities the heroes need to figure out, that make them move and work together (GMG p.40).</p>
            </>
          )}
        </>
      )}

      {step === 4 && (
        <>
          <h3>
            {preview.monster.name} <span className="small">· {legendary ? `Legendary, level ${preview.monster.level}` : `level ${preview.monster.level}${minion ? " minion" : ""}`}</span>
          </h3>
          <p className="small">
            {[hpText({ ...preview.monster, id: "preview" }), preview.monster.armor !== "none" ? `${preview.monster.armor === "medium" ? "Medium" : "Heavy"} Armor` : "", preview.monster.speed ? `Speed ${preview.monster.speed}` : ""].filter(Boolean).join(" · ")}
          </p>
          <MonsterDetails m={{ ...preview.monster, id: "preview" }} />
          <ul className="small">
            {preview.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {preview.warnings.map((w) => (
            <p key={w} className="small warn">
              {w}
            </p>
          ))}
          {base && (
            <fieldset className="choice">
              <legend>Save</legend>
              <label className={`option compact ${!replace ? "selected" : ""}`}>
                <input type="radio" name="save-as" checked={!replace} onChange={() => setReplace(false)} />
                <span>
                  As a new monster, {copyName} ({base.name} stays as it is)
                </span>
              </label>
              <label className={`option compact ${replace ? "selected" : ""}`}>
                <input type="radio" name="save-as" checked={replace} onChange={() => setReplace(true)} />
                <span>In place of {base.name} (encounters with it get the new stats)</span>
              </label>
            </fieldset>
          )}
          <p className="small">It's saved to your monsters, where you can edit anything afterwards.</p>
          {error && <p className="small warn">{error}</p>}
        </>
      )}

      <div className="row wizard-nav">
        <button type="button" onClick={() => (step === 0 ? onDone() : setStep(step - 1))}>
          {step === 0 ? "Cancel" : "Back"}
        </button>
        {step < STEPS.length - 1 ? (
          <button type="button" className="primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
            Next
          </button>
        ) : (
          <button type="button" className="primary" onClick={() => void save()}>
            Save monster
          </button>
        )}
      </div>
    </div>
  );
}

function KindOption({ kind, current, onPick, label, detail }: { kind: BuildKind; current: BuildKind; onPick: (k: BuildKind) => void; label: string; detail: string }) {
  return (
    <label className={`option ${current === kind ? "selected" : ""}`}>
      <input type="radio" name="kind" checked={current === kind} onChange={() => onPick(kind)} />
      <span>
        <strong>{label}</strong>
        <span className="small option-detail">{detail}</span>
      </span>
    </label>
  );
}

function LevelSelect({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {BUILDER_LEVELS.map((l) => (
          <option key={l} value={l}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A level some steps up or down the table, kept within 1/3–20. */
function shift(level: string, by: number): string {
  const i = BUILDER_LEVELS.indexOf(level);
  return BUILDER_LEVELS[Math.max(0, Math.min(BUILDER_LEVELS.length - 1, i + by))] ?? level;
}

/** The attacks as they'll be saved, so the GM sees the dice while choosing. */
function AttackPreview({ m }: { m: Omit<Monster, "id"> }) {
  const attacks = m.abilities.filter((a) => /\d*d\d/.test(a.text)).slice(0, 2);
  return (
    <p className="small">
      <strong>Gives:</strong>{" "}
      {attacks.map((a, i) => (
        <span key={a.name}>
          {i > 0 && " · "}
          {a.name}. {a.text}
        </span>
      ))}
    </p>
  );
}

/** A kept attack on a legendary monster: its small action, its big action, kept as written, or replaced. */
function LegendaryKeep({ a, targets, onChange }: { a: StartingPoint["abilities"][number]; targets: { small: number; big: number }; onChange: (patch: Partial<StartingPoint["abilities"][number]>) => void }) {
  const value = !a.keep ? "drop" : (a.role ?? "asis");
  const fitted = value === "small" || value === "big" ? rediceAttack(a, targets[value]) : undefined;
  return (
    <div className={`option compact ${a.keep ? "selected" : ""}`}>
      <span>
        <strong>{a.name}</strong> <span className="small">{a.text}</span>
        <label className="small option-detail">
          Becomes{" "}
          <select value={value} onChange={(e) => onChange(e.target.value === "drop" ? { keep: false } : { keep: true, role: e.target.value as "small" | "big" | "asis" })}>
            <option value="drop">nothing (the builder's attacks instead)</option>
            <option value="small">its small action (about {targets.small} damage)</option>
            <option value="big">its big action (about {targets.big} damage)</option>
            <option value="asis">an extra action, as written</option>
          </select>
        </label>
        {fitted && <span className="small option-detail">Gives: {fitted.text}</span>}
        {value === "asis" && <span className="small option-detail">As written: its dice aren't fitted to the table.</span>}
      </span>
    </div>
  );
}
