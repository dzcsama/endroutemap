const test = require("node:test");
const assert = require("node:assert/strict");
const { floors } = require("../../data/layouts.json");
const { buildReport } = require("../lib/report");
const { readScene } = require("../lib/see");
const { distances } = require("../lib/graph");
const { findStart } = require("../../js/match");

function sceneFor(layout) {
  const cells = [];
  layout.grid.forEach((row, r) =>
    row.forEach((ch, c) => {
      if (ch !== ".") cells.push({ c, r, appearance: ch === "E" ? "end" : "" });
    }),
  );
  return {
    map: true,
    floor: Number(layout.id.split("-")[0]),
    gridStep: 80,
    cells,
    cols: layout.cols,
    rows: layout.rows,
    links: layout.links.map(([a, b]) => ({ a, b, sure: true })),
  };
}

test("地图边唯一、四向相邻、全部可达，完整观测可还原布局和尽头", () => {
  for (const { layouts } of floors)
    for (const layout of layouts) {
      const scene = sceneFor(layout);
      const { c, r } = findStart(layout.grid);
      const steps = distances(layout.links, [c, r]);
      const keys = new Set(scene.cells.map((p) => p.c + "," + p.r));
      assert.deepEqual(new Set(Object.keys(steps)), keys, layout.id);
      const unique = new Set();
      for (const [a, b] of layout.links) {
        assert.equal(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), 1, layout.id);
        unique.add([a.join(), b.join()].sort().join("-"));
      }
      assert.equal(unique.size, layout.links.length, layout.id);
      const result = buildReport(scene);
      assert.equal(result.layoutId, layout.id);
      assert.equal(result.nodes.length, keys.size);
      assert.ok(result.links.every((l) => l.observed));
      for (const n of result.nodes) {
        assert.equal(n.label === "险路尽头", layout.grid[n.r][n.c] === "E");
        assert.equal(n.distance, steps[n.c + "," + n.r]);
      }
    }
});

test("2-4 与 2-2 的尽头相同，通路不足时拒绝猜图", () => {
  const scene = sceneFor(floors[1].layouts.find((l) => l.id === "2-4"));
  scene.links = [];
  assert.equal(buildReport(scene).nodes.length, 0);
  scene.links = [{ a: [0, 0], b: [1, 0], sure: true }];
  assert.equal(buildReport(scene).nodes.length, 0);
  scene.links.push({ a: [3, 1], b: [3, 2], sure: true });
  assert.equal(buildReport(scene).layoutId, "2-4");
});

test("遮挡超过四分之一或尽头冲突时拒识", () => {
  const scene = sceneFor(floors[0].layouts[0]);
  scene.cells[0].text = "险路尽头";
  assert.equal(buildReport(scene).nodes.length, 0);
  scene.cells = scene.cells.slice(4);
  assert.equal(buildReport(scene).nodes.length, 0);
});

test("暗屏和亮屏不能显示地图", () => {
  for (const v of [0, 32, 245])
    assert.equal(readScene(Buffer.alloc(640 * 360 * 4, v), 640, 360).map, false);
});

test("对照公开原图补回的小径影响最短路", () => {
  for (const [id, c, r, expected] of [
    ["2-2", 4, 1, 4],
    ["4-7", 3, 0, 6],
    ["4-7", 2, 0, 7],
    ["4-7", 1, 0, 8],
  ]) {
    const layout = floors.flatMap((f) => f.layouts).find((l) => l.id === id);
    const node = buildReport(sceneFor(layout)).nodes.find((n) => n.c === c && n.r === r);
    assert.equal(node.distance, expected);
  }
});
