const fs = require("node:fs");
const { readScene } = require("../desktop/lib/see");
const { buildReport } = require("../desktop/lib/report");
const cases = JSON.parse(fs.readFileSync(0, "utf8"));
let hit = 0,
  wrong = 0,
  unsupported = 0,
  rejected = 0,
  total = 0,
  found = 0,
  extra = 0,
  ends = 0,
  trueEnds = 0,
  types = 0,
  correct = 0;
const key = (p) => p.c + "," + p.r;
for (const item of cases) {
  const scene = readScene(fs.readFileSync(item.path), ...item.size);
  const result = buildReport(scene);
  if (!item.layout) {
    unsupported++;
    if (!result.layoutId) rejected++;
    else console.log("unsupported", item.name, result.layoutId);
    continue;
  }
  const matched = result.layoutId === item.layout;
  if (matched) hit++;
  else {
    console.log("expected", item.name, item.layout, "got", result.layoutId || "–");
    if (result.layoutId) wrong++;
  }
  const observed = new Map(scene.cells.map((p) => [key(p), p]));
  total += Object.keys(item.cells).length;
  for (const k of observed.keys()) {
    if (matched && k in item.cells) found++;
    else extra++;
  }
  ends += item.ends.length;
  if (matched)
    trueEnds += result.nodes.filter((n) => n.label === "险路尽头" && item.ends.includes(key(n))).length;
  for (const [k, label] of Object.entries(item.cells)) {
    if (!label) continue;
    types++;
    const cell = observed.get(k);
    const node = result.nodes.find((p) => key(p) === k);
    const predicted =
      node?.label === "险路尽头"
        ? node.label
        : cell?.icon ||
          { "unknown-mystery": "未知的诡秘", "purple-ferocity": "未知的凶戾" }[cell?.appearance];
    if (matched && predicted === label) correct++;
    else console.log("node", item.name, k, label, predicted);
  }
}
console.log({ hit, wrong, unsupported, rejected, total, found, extra, ends, trueEnds, types, correct });
if (
  wrong ||
  rejected !== unsupported ||
  hit !== cases.length - unsupported ||
  ends !== trueEnds ||
  correct !== types ||
  extra ||
  found < total * 0.95
)
  process.exitCode = 1;
