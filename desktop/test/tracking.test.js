const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createMapSession } = require("../lib/map-session");
const { loadLayouts } = require("../lib/report");
const words = require("../lib/words");

function sceneAt(index = 0) {
  const layout = loadLayouts().floors[0].layouts[index];
  const cells = [];
  layout.grid.forEach((line, r) =>
    line.forEach((ch, c) => {
      if (ch !== ".")
        cells.push({ c, r, x: c * 100 + 50, y: r * 100 + 50, appearance: ch === "E" ? "end" : "clearing" });
    }),
  );
  return {
    map: true,
    floor: 1,
    titleFloor: 1,
    gridStep: 100,
    cols: layout.cols,
    rows: layout.rows,
    cells,
    links: [],
  };
}
function at(list, c, r) {
  return list.find((node) => node.c === c && node.r === r);
}

test("只在标题、布局一致时锁定，战斗和其他布局不替换地图，停止可重新绑定", () => {
  const tracker = createMapSession();
  const scene = sceneAt();
  assert.equal(tracker.observe({ ...scene, titleFloor: 2 }).map, false);
  assert.equal(tracker.observe({ ...scene, titleFloor: 0 }).map, false);
  const first = tracker.observe(scene);
  assert.equal(first.layoutId, "1-1");
  for (const other of [
    { map: false, text: "作战" },
    { ...scene, cells: scene.cells.slice(0, 2) },
    sceneAt(1),
    { ...scene, titleFloor: 4 },
    { ...scene, titleFloor: 2, floor: 2 },
  ]) {
    const hold = tracker.observe(other);
    assert.equal(hold.held, true);
    assert.deepEqual(hold.nodes, first.nodes);
  }
  assert.ok(!tracker.observe(scene).held);
  tracker.reset();
  assert.equal(tracker.hold("等待").map, false);
  assert.equal(tracker.observe(sceneAt(1)).layoutId, "1-2");
});
test("确定的文字压过图标，短时遮挡不降级，空地保留计数但不再推荐", () => {
  const tracker = createMapSession();
  const scene = sceneAt();
  const target = at(scene.cells, 2, 0);
  Object.assign(target, { text: "不期而遇", readBy: "本地字形", icon: "先行一步" });
  const read = () => tracker.observe(scene);
  assert.equal(at(read().nodes, 2, 0).label, "不期而遇");
  Object.assign(target, { text: "", readBy: "", appearance: "unknown-mystery" });
  assert.equal(at(read().nodes, 2, 0).label, "不期而遇");
  Object.assign(target, { text: "失与得", readBy: "本地字形" });
  assert.equal(at(read().nodes, 2, 0).label, "失与得");
  Object.assign(target, { text: "", readBy: "", icon: "", appearance: "clearing" });
  for (let i = 0; i < 3; i++) {
    const r = read(),
      node = at(r.nodes, 2, 0);
    assert.equal(node.history, "失与得");
    assert.equal(node.label, "林间空地");
    assert.equal(r.seen["失与得"], 1);
    assert.equal(r.forecast.rows["2,0"], undefined);
  }
  tracker.reset();
  assert.equal(at(read().nodes, 2, 0).history, "");
});

test("中途启动时识别非起点的独立人物，即使脚下环未检出，双标记和无标记都不猜", async () => {
  const frame = { width: 500, height: 300, pixels: Buffer.alloc(500 * 300 * 4) };
  function draw(x, y) {
    for (let j = y - 16; j <= y + 16; j++)
      for (let i = x - 28; i < x - 21; i++) {
        frame.pixels.set(i === x - 28 ? [20, 180, 218, 255] : [255, 255, 255, 255], (j * 500 + i) * 4);
      }
  }
  async function run() {
    const scene = sceneAt();
    scene.cells = scene.cells.filter((n) => n.c !== 2 || n.r !== 1);
    await words.apply(scene, frame, 500, 300);
    scene.titleFloor = 1;
    return createMapSession().observe(scene).nodes;
  }
  assert.equal(
    (await run()).some((n) => n.player),
    false,
  );
  draw(250, 150);
  const nodes = await run();
  assert.equal(at(nodes, 1, 1).label, "起点");
  assert.equal(at(nodes, 1, 1).player, false);
  assert.equal(at(nodes, 2, 1).player, true);
  assert.equal(at(nodes, 2, 1).label, "作战");
  assert.equal(at(nodes, 2, 1).distance, 1);
  draw(150, 150);
  assert.equal(
    (await run()).some((n) => n.player),
    false,
  );
});
test("系统文字按独立行还原，短词作战不得吞掉残缺长词", () => {
  const rows = [{ heading: true }, { cell: {} }, { cell: {} }, { cell: {} }];
  const word = (text, x, y) => ({ text, x, y, w: 40, h: 32 });
  words.readRows(rows, [
    word("受害者腐殖", 20, 90),
    word("而遇", 60, 170),
    word("不期", 10, 170),
    word("作战中", 10, 250),
    word("作战", 10, 330),
  ]);
  assert.equal(rows[0].result, 4);
  assert.equal(rows[1].cell.text, "不期而遇");
  assert.equal(rows[2].cell.text, undefined);
  assert.equal(rows[3].cell.text, "作战");
});
