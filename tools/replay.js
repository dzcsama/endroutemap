const fs = require("node:fs");
const { readScene } = require("../desktop/lib/see");
const { buildReport } = require("../desktop/lib/report");
const words = require("../desktop/lib/words");
const { createMapSession } = require("../desktop/lib/map-session");
const assert = require("node:assert/strict");
// 独立按实机图核对人物和曾误读的标签，坐标按左上角从零编号。
const checks = {
  "live_20260801_012208_681396.png": ["4,4", { "2,2": "险路恶敌" }],
  "fullscreen_floor_4_template_05.png": ["4,2", { "6,1": "失与得", "7,1": "不期而遇" }],
  "live_20260801_154805_359643.png": ["2,0", {}],
  "live_20260802_163215_floor2_hud.png": ["4,0", {}],
  "live_20260802_214846_floor4_projection.png": [
    "0,4",
    { "4,1": "不期而遇", "2,3": "紧急作战", "5,3": "作战" },
  ],
  "live_20260804_floor4_text_priority.png": ["5,0", { "4,4": "紧急作战", "5,4": "紧急作战" }],
  "live_20260816_floor2_2400x1080.png": ["1,2", { "1,1": "作战" }],
  "live_20260816_085142_floor2_2400x1080.png": ["1,2", { "1,1": "作战" }],
};
const seriesChecks = {
  "floor3-template03-normal-001": "1,1",
  "floor3-template03-normal-002": "1,1",
  "floor3-template05-normal-001": "4,4",
  "floor3-template01-op7-001": "0,2",
  "floor3-template07-op12-001": "4,0",
  "floor1-template01-normal-001": "0,1",
  "floor1-template01-normal-002": "0,1",
  "floor1-template02-normal-001": "1,1",
  "floor2-template03-normal-001": "2,3",
  "floor2-template10-normal-001": "0,3",
  "floor2-template10-normal-002": "0,3",
  "floor4-template03-normal-001": "3,3",
};
let actors = 0,
  labels = 0,
  titles = 0;
const sessions = new Map();
// 三帧清单这两处和原图白字不符。原标注与人工核读分别统计，不修改外部文件。
const reviewed = {
  "floor3-template05-normal-001": { "1,3": ["不期而遇", "诡意行商"] },
  "floor3-template01-op7-001": { "3,3": ["安全的角落", "未知的凶戾"] },
};
const key = (p) => p.c + "," + p.r;

// 只在内存中交换公开图的两块像素，模拟人物离开起点。不可计入实机帧统计。
async function replayMovement(item, scene, frame, session) {
  const [width, height] = item.size;
  const start = scene.cells.find((n) => n.player);
  for (const destination of ["3,3", "4,3", "6,3", "7,3"]) {
    const target = scene.cells.find((n) => key(n) === destination);
    function exchange(buffer, w) {
      const scale = w / width;
      const radius = Math.round(scale * scene.gridStep * 0.4);
      const out = Buffer.from(buffer);
      for (let row = -radius; row < radius; row++) {
        const [a, b] = [start, target].map(({ x, y }) => 4 * ((y * scale + row) * w + x * scale - radius));
        buffer.copy(out, a, b, b + 8 * radius);
        buffer.copy(out, b, a, a + 8 * radius);
      }
      return out;
    }
    const moved = readScene(exchange(fs.readFileSync(item.path), width), width, height);
    await words.apply(moved, { ...frame, pixels: exchange(frame.pixels, frame.width) }, width, height);
    const result = session.observe(moved);
    assert.equal(result.layoutId, item.layout);
    assert.ok(!result.held);
    assert.deepEqual(result.nodes.filter((n) => n.player).map(key), [destination]);
    assert.equal(result.nodes.find((n) => key(n) === "4,1")?.label, "不期而遇");
    assert.equal(session.observe({ map: false, text: "作战" }).held, true);
  }
}

async function run() {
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
    originalMatches = 0,
    correct = 0;
  for (const item of cases) {
    const scene = readScene(fs.readFileSync(item.path), ...item.size);
    if (item.detail && item.layout) {
      const frame = { ...item.detail, pixels: fs.readFileSync(item.detail.path) };
      await words.apply(scene, frame, ...item.size);
      const [actor, expected] = item.series ? [seriesChecks[item.series], {}] : checks[item.name];
      const id = item.series || item.name;
      if (!sessions.has(id)) sessions.set(id, createMapSession());
      const result = sessions.get(id).observe(scene);
      assert.equal(result.layoutId, item.layout, id);
      assert.ok(!result.held, id);
      assert.deepEqual(result.nodes.filter((n) => n.player).map(key), [actor], item.name);
      if (item.name === "live_20260802_214846_floor4_projection.png" && item.size[0] === 960)
        await replayMovement(item, scene, frame, sessions.get(id));
      actors++;
      if (scene.titleFloor) titles++;
      for (const [k, name] of Object.entries(expected)) {
        assert.equal(scene.cells.find((n) => key(n) === k)?.text, name, item.name + " " + k);
        assert.equal(result.nodes.find((n) => key(n) === k)?.label, name, item.name + " " + k);
        labels++;
      }
    }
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
      const predicted = ["险路尽头", "险路恶敌"].includes(node?.label)
        ? node.label
        : cell?.text ||
          cell?.icon ||
          { "unknown-mystery": "未知的诡秘", "purple-ferocity": "未知的凶戾" }[cell?.appearance];
      if (matched && predicted === label) originalMatches++;
      const manual = reviewed[item.series]?.[k];
      if (manual) assert.equal(manual[0], label);
      if (matched && predicted === (manual?.[1] || label)) correct++;
      else console.log("node", item.name, k, label, predicted);
    }
  }
  console.log({
    hit,
    wrong,
    unsupported,
    rejected,
    total,
    found,
    extra,
    ends,
    trueEnds,
    types,
    originalMatches,
    correct,
    actors,
    labels,
    titles,
  });
  if (
    wrong ||
    rejected !== unsupported ||
    hit !== cases.length - unsupported ||
    ends !== trueEnds ||
    correct !== types ||
    extra ||
    found < total * (cases[0].series ? 0.93 : 0.95)
  )
    process.exitCode = 1;

  assert.ok(titles >= (cases[0].series ? 18 : 6));
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
