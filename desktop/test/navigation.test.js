const test = require("node:test");
const assert = require("node:assert/strict");
const { atlas, shortest, key, slots, chooseWindow } = require("../lib/navigation");
const { distances } = require("../lib/graph");
const { loadLayouts } = require("../lib/report");

test("图鉴中每个节点都可沿高亮边从出生点走到，步数与识别共用的距离计算一致", () => {
  const maps = atlas(loadLayouts(), distances);
  assert.equal(maps.length, 23);
  assert.equal(maps.flatMap((m) => m.nodes).length, 554);
  for (const map of maps) {
    const start = map.nodes.find((n) => n.label === "起点");
    assert.ok(map.nodes.every((n) => n.label && n.groups.length === 0));
    for (const target of map.nodes) {
      const path = shortest(map, key(target));
      assert.equal(path.length, target.distance, map.layoutId);
      let current = key(start);
      for (const index of path) {
        const { a, b } = map.links[index];
        assert.ok(a.join() === current || b.join() === current);
        current = a.join() === current ? b.join() : a.join();
      }
      assert.equal(current, key(target));
    }
  }
});

test("等长路线优先观测边，更短的布局通路仍优先；无路不画线", () => {
  const map = {
    nodes: [{ c: 0, r: 0, label: "起点" }],
    links: [
      { a: [0, 0], b: [1, 0] },
      { a: [1, 0], b: [1, 1] },
      { a: [0, 1], b: [0, 0], observed: true },
      { a: [1, 1], b: [0, 1], observed: true },
    ],
  };
  assert.deepEqual(shortest(map, "1,1"), [2, 3]);
  assert.deepEqual(shortest(map, "1,0"), [0]);
  assert.deepEqual(shortest(map, "2,2"), []);
  assert.deepEqual(shortest({ nodes: [], links: [] }, "1,1"), []);
});

test("只对类型明确的未知诡秘计算分配，去除重复候选", () => {
  const secret = { name: "诡秘", list: ["羽瞰点", "羽瞰点"] };
  const combat = { name: "凶戾", list: ["作战"] };
  const nodes = [[secret], [secret, combat], [combat], []].map((groups, c) => ({
    c,
    r: 1,
    label: "未知",
    groups,
  }));
  assert.deepEqual(slots({ nodes }), [{ key: "0,1", list: ["羽瞰点"] }]);
});

test("刷新时保留选择，不自动采集攻略页面或其他窗口", () => {
  const list = [
    { name: "明日方舟攻略 - Chrome", id: "1" },
    { name: "模拟器", id: "2" },
  ];
  assert.equal(chooseWindow(list), undefined);
  list.push({ name: "明日方舟", id: "3" });
  assert.equal(chooseWindow(list).id, "3");
  assert.equal(chooseWindow(list, "2").id, "2");
});
