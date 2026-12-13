// Turns a Lab checkout into Nimble Bear (CLAUDE.md "Two versions"): main's names, storage and Owlbear keys, no Lab
// badge. Run from the repo root on a branch cut from lab. Args: the version, then optionally "dice-plus" to build
// the Dice+ variant (default: the built-in dice and roll cards, as Nimble Bear v1.3.0).
import fs from "node:fs";
import path from "node:path";
const version = process.argv[2];
const dice = process.argv[3] || "built-in";
if (!/^\d+\.\d+\.\d+$/.test(version || "") || !["built-in", "dice-plus"].includes(dice)) throw new Error("usage: node to-nimble-bear.mjs 1.3.0 [dice-plus]");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|css|html|json)$/.test(e.name)) out.push(p);
  }
  return out;
}
let keys = 0;
for (const f of [...walk("src"), ...walk("tests")]) {
  if (f.includes(`fixtures${path.sep}`)) continue;
  const s = fs.readFileSync(f, "utf8");
  if (!s.includes("nimble-bear-lab")) continue;
  fs.writeFileSync(f, s.split("nimble-bear-lab").join("nimble-bear"));
  keys++;
}
function edit(file, pairs) {
  let s = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(`${file}: missing\n${a}`);
    s = s.split(a).join(b);
  }
  fs.writeFileSync(file, s);
}
edit("index.html", [["<title>Nimble Bear Lab</title>", "<title>Nimble Bear</title>"]]);
edit("background.html", [["Nimble Bear Lab background", "Nimble Bear background"]]);
edit("rollcard.html", [["Nimble Bear Lab roll", "Nimble Bear roll"]]);
edit("manifest.config.ts", [
  [`name: "Nimble Bear Lab"`, `name: "Nimble Bear"`],
  [`title: "Nimble Bear Lab"`, `title: "Nimble Bear"`],
  [`description: "Test version of Nimble Bear (UI experiments; its own saved data). Unofficial Nimble 2 sheet. Not affiliated with Nimble Co."`, `description: "Unofficial, free Nimble 2 character sheet for Owlbear Rodeo. Not affiliated with Nimble Co."`],
]);
edit("src/ui/App.tsx", [
  [`          <span className="lab-badge" title="Nimble Bear Lab: test version with UI experiments. It keeps its own saved data, separate from Nimble Bear.">Lab</span>{" "}\n`, ``],
]);
if (dice === "dice-plus") edit("src/platform/variant.ts", [[`export const DICE_ROLLER: DiceRoller = "built-in";`, `export const DICE_ROLLER: DiceRoller = "dice-plus";`]]);
let pk = fs.readFileSync("package.json", "utf8");
pk = pk.replace(/"version": "[^"]+"/, `"version": "${version}"`);
fs.writeFileSync("package.json", pk);
console.log(`ok: ${keys} files re-keyed, version ${version}`);
