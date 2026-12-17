const test = require("node:test");
const assert = require("node:assert/strict");
const { loadLayouts, buildReport } = require("../lib/report");
const { createMapSession } = require("../lib/map-session");
const { candidates, forecast, LIMIT } = require("../lib/rules");
const { key, rank } = require("../lib/navigation");

const third = loadLayouts().floors.find((f) => f.floor === 3);
function capture(layout) {
  const cells = layout.grid.flatMap((line, r) =>
    line.flatMap((ch, c) => {
      if (ch === ".") return [];
      if (ch === "X") return [{ c, r, text: "险路恶敌", appearance: "purple-ferocity" }];
      return [{ c, r, appearance: "clearing" }];
    }),
  );
  return {
    map: true,
    floor: 3,
    titleFloor: 3,
    gridStep: 76,
    cols: 7,
    rows: 5,
    cells,
    links: layout.links.map(([a, b]) => ({ a, b, sure: true })),
  };
}
test("第三层十种布局的出生点、恶敌和步数与移动人物分离", () => {
  assert.equal(third.layouts.length, 10);
  for (const [i, layout] of third.layouts.entries()) {
    const scene = capture(layout);
    const start = scene.cells.find((n) => layout.grid[n.r][n.c] === "S");
    const moved = scene.cells.find((n) => layout.grid[n.r][n.c] === "o");
    moved.player = true;
    const r = createMapSession().observe(scene);
    assert.equal(r.layoutId, layout.id);
    assert.equal(r.nodes.find((n) => n.player).distance > 0, true);
    assert.equal(key(r.nodes.find((n) => n.label === "起点")), key(start));
    assert.equal(r.nodes.find((n) => n.label === "险路恶敌").distance, [6, 8, 7, 7, 8, 7, 6, 5, 8, 5][i]);
    assert.ok(r.nodes.every((n) => n.distance === n.surveyDistance));
  }
});
test("同一出生点的两张图用恶敌和占位消歧，冲突时不强行套图", () => {
  for (const i of [2, 8]) {
    const layout = third.layouts[i],
      scene = capture(layout);
    scene.links = [];
    for (const n of scene.cells)
      if (layout.grid[n.r][n.c] === "o" && n.r <= 1) {
        n.text = "未知的诡秘";
        n.appearance = "unknown-mystery";
      }
    assert.equal(buildReport(scene).layoutId, layout.id);
    scene.cells.find((n) => !n.text).text = "险路恶敌";
    assert.ok(!buildReport(scene).layoutId);
  }
  const partial = capture(third.layouts[1]);
  partial.padded = true;
  partial.titleFloor = 0;
  assert.ok(!buildReport(partial).layoutId);
  assert.ok(!buildReport({ ...partial, titleFloor: 4 }).layoutId);
  assert.ok(!buildReport({ ...partial, floor: 5 }).layoutId);
});

function pool(distance, seen = {}, purple = false) {
  return candidates({
    floor: 3,
    distance,
    seen,
    appearance: purple ? "purple-ferocity" : "unknown-mystery",
  }).list;
}
test("第三层按沿路距离和剩余数量收窄各类候选", () => {
  for (let d = 1; d <= 15; d++) {
    assert.equal(pool(d).includes("误入奇境"), d === 5 || d === 6);
    assert.equal(pool(d).includes("先行一步"), d >= 2 && d <= 4);
    assert.equal(pool(d).includes("秘境行商"), d >= 3 && d <= 6);
    assert.equal(pool(d).includes("诡意行商"), d >= 3 && d <= 8);
    assert.ok(!pool(d).includes("险路小径"));
    assert.equal(pool(d, {}, true).includes("紧急作战"), d >= 3);
  }
  assert.ok(!pool(6, { 误入奇境: 1 }).includes("误入奇境"));
  assert.equal(pool(6, { 紧急作战: 3 }, true).join(), "作战");
});
test("本层两类配额分别求解，未观测格、空环不入池，估计不写成已发现", () => {
  const layout = third.layouts[2],
    scene = capture(layout);
  const initial = buildReport(scene);
  const available = initial.nodes.filter((n) => n.label === "林间空地" && [5, 6].includes(n.distance));
  assert.ok(available.length >= 4);
  for (const [i, target] of available.entries()) {
    const cell = scene.cells.find((n) => key(n) === key(target));
    cell.text = i < 2 ? "未知的诡秘" : "未知的凶戾";
    cell.appearance = i < 2 ? "unknown-mystery" : "purple-ferocity";
  }
  const r = buildReport(scene);
  const rows = Object.values(r.forecast.rows);
  assert.equal(rows.length, available.length);
  assert.ok(r.nodes.filter((n) => n.label === "未知").every((n) => n.source === "候选"));
  assert.equal(r.forecast.reason, "");
  for (const row of rows) {
    assert.ok(Math.abs(Object.values(row.probs).reduce((a, b) => a + b, 0) - 1) < 1e-8);
    assert.equal(row.counts["作战"] !== undefined, row.group === "凶戾");
  }
  for (const name of r.forecast.events)
    assert.ok(rank(r, name).candidates.reduce((s, v) => s + v.probability, 0) <= LIMIT[name][3] + 1e-8);
  const conflict = forecast(3, r.nodes, { 作战: 5 });
  assert.match(conflict.reason, /凶戾/);
  assert.equal(Object.keys(conflict.rows).length, 2);
  assert.equal(
    Object.keys(
      forecast(
        3,
        r.nodes.map((n) => ({ ...n, observed: false })),
        {},
      ).rows,
    ).length,
    0,
  );
});
