const test = require("node:test");
const assert = require("node:assert/strict");
const { forecast, solveMystery, candidates, LIMIT } = require("../lib/rules");
const { rank, priority } = require("../lib/navigation");
const { surveyDistances, distances } = require("../lib/graph");
const { loadLayouts, buildReport } = require("../lib/report");
const source = require("../lib/node-counts.json");

function unknown(c, distance, floor = 4) {
  const list = candidates({ floor, distance, appearance: "unknown-mystery" }).list;
  return {
    c,
    r: 0,
    observed: true,
    label: "未知",
    mystery: true,
    distance,
    surveyDistance: distance,
    groups: [{ name: "诡秘", list }],
  };
}
function close(x, y) {
  assert.ok(Math.abs(x - y) < 1e-10, x + " != " + y);
}
test("数据表按同层同距计算分母，零观测不作为硬排除", () => {
  assert.deepEqual(
    Object.values(source.floors).map((f) => f.mapSampleCount),
    [4269, 4315, 4167, 3859],
  );
  const { rows } = forecast(4, [unknown(1, 5), unknown(2, 3)], {});
  assert.equal(rows["1,0"].samples, 4637);
  assert.equal(rows["1,0"].counts.误入奇境, 916);
  assert.ok(rows["2,0"].probs.不期而遇 > 0);
  assert.equal(rows["2,0"].probs.误入奇境, undefined);
  assert.ok(rows["2,0"].probs.先行一步 > rows["2,0"].probs.不期而遇);
  const single = forecast(4, [unknown(1, 5)], {}).rows["1,0"];
  close(single.probs.误入奇境, 917 / (4637 + Object.keys(single.probs).length));
});

test("迷雾、紫色与已探索节点不参与排序，已发现的奇境不再推荐其他格", () => {
  const nodes = [
    unknown(0, 5),
    { ...unknown(1, 6), observed: false },
    { ...unknown(2, 6), mystery: false },
    { ...unknown(3, 6), label: "林间空地" },
    { ...unknown(4, 6), label: "误入奇境" },
  ];
  const f = forecast(4, nodes, { 误入奇境: 1 });
  assert.deepEqual(Object.keys(f.rows), ["0,0"]);
  assert.equal(f.rows["0,0"].probs.误入奇境, undefined);
  assert.deepEqual(rank({ nodes, forecast: f }, "误入奇境").known, [nodes[4]]);
  assert.deepEqual(rank({ nodes, forecast: f }, "误入奇境").candidates, []);
});

test("多格精确加权结果与直接枚举一致，包括相邻行商和奇境数量限制", () => {
  const slots = Array.from({ length: 6 }, (_, i) => ({
    c: i % 3,
    r: Math.floor(i / 3),
    list: ["诡意行商", "误入奇境", "不期而遇", "秘境行商"],
    weights: { 诡意行商: i + 2, 误入奇境: 8 - i, 不期而遇: 1, 秘境行商: 3 },
  }));
  const seen = { 不期而遇: 1 };
  const result = solveMystery({ floor: 4, slots, seen });
  const hits = slots.map(() => ({}));
  let total = 0;
  function walk(labels, mass) {
    const s = slots[labels.length];
    if (!s) {
      total += mass;
      labels.forEach((name, i) => (hits[i][name] = (hits[i][name] || 0) + mass));
      return;
    }
    for (const name of s.list) {
      if (labels.filter((n) => name === n).length + (seen[name] || 0) >= LIMIT[name][4]) continue;
      if (
        name === "诡意行商" &&
        labels.some((n, i) => n === name && Math.abs(s.c - slots[i].c) + Math.abs(s.r - slots[i].r) === 1)
      )
        continue;
      walk([...labels, name], mass * s.weights[name]);
    }
  }
  walk([], 1);
  for (const [i, row] of result.results.entries()) {
    close(
      Object.values(row).reduce((a, b) => a + b, 0),
      1,
    );
    for (const name of slots[i].list) close(row[name], hits[i][name] / total);
  }
});
test("数量冲突不输出估计，按层提供常用目标与行商合计", () => {
  const nodes = [unknown(1, 3), unknown(2, 3)];
  assert.ok(forecast(4, nodes, { 先行一步: 2 }).reason);
  assert.equal(
    solveMystery({ floor: 4, slots: [{ list: ["误入奇境"] }, { list: ["误入奇境"] }] }).ok,
    false,
  );
  assert.ok(!priority(2).includes("误入奇境"));
  assert.ok(priority(4).includes("不期而遇"));
  const f = forecast(4, nodes, {});
  const list = rank({ nodes, forecast: f }, "任一行商").candidates;
  const p = f.rows["1,0"].probs;
  close(list[0].probability, p.诡意行商 + p.秘境行商);
  close(list[0].probability, list[1].probability);
});

test("同一尽头两侧只在查表时互连，不能改变实际路线", () => {
  const layout = {
    grid: [["S", "E", "o"]],
    links: [
      [
        [0, 0],
        [1, 0],
      ],
      [
        [1, 0],
        [2, 0],
      ],
    ],
  };
  assert.equal(surveyDistances(layout, [0, 0])["2,0"], 1);
  assert.equal(distances(layout.links, [0, 0])["2,0"], 2);
  assert.equal(layout.links.length, 2);
});
test("完整的第四层地图揭开奇境前后，候选与上限同步变化", () => {
  const layout = loadLayouts().floors.find((f) => f.floor === 4).layouts[0];
  const cells = layout.grid.flatMap((row, r) =>
    row.flatMap((ch, c) => (ch === "." ? [] : [{ r, c, appearance: ch === "E" ? "end" : "clearing" }])),
  );
  const scene = {
    map: true,
    floor: 4,
    cells,
    cols: layout.cols,
    rows: layout.rows,
    gridStep: 80,
    links: layout.links.map(([a, b]) => ({ a, b, sure: true })),
  };
  const first = buildReport(scene);
  const eligible = first.nodes
    .filter((n) => n.surveyDistance >= 5 && n.surveyDistance <= 8 && n.label === "林间空地")
    .slice(0, 4);
  const open = eligible.map((n) => cells.find((c) => c.c === n.c && c.r === n.r));
  for (const c of open) c.appearance = "unknown-mystery";
  const before = rank(buildReport(scene), "误入奇境");
  assert.ok(before.candidates.length >= 2);
  assert.ok(before.candidates.reduce((sum, v) => sum + v.probability, 0) <= 1 + 1e-9);
  open[0].icon = "误入奇境";
  const after = rank(buildReport(scene), "误入奇境");
  assert.equal(after.candidates.length, 0);
  assert.equal(after.known.length, 1);
});
