// 输入 blackflow-guide 的公开模板快照。外部坐标为 [行, 列]。
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { floors } = require("../data/layouts.json");
const { templates } = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const key = ([row, col]) => col + "," + row;
const edge = ([a, b]) => [a, b].sort().join("-");
let count = 0;
for (const { floor, layouts } of floors) {
  const external = templates.filter(t => t.floor === floor);
  assert.equal(external.length, layouts.length);
  for (const layout of layouts) {
    const id = floor + String.fromCharCode(96 + Number(layout.id.split("-")[1]));
    const ref = external.find(t => t.template_id === id);
    assert.ok(ref, id);
    const nodes = new Map();
    layout.grid.forEach((row,r) => row.forEach((type,c) => {
      if (type !== ".") nodes.set(c + "," + r, type);
    }));
    const ofType = type => new Set([...nodes.keys()].filter(k => nodes.get(k) === type));
    assert.deepEqual(ofType("S"), new Set([key(ref.start)]), id);
    assert.deepEqual(ofType("E"), new Set(ref.final_slots.map(key)), id);
    assert.deepEqual(new Set(nodes.keys()),new Set(ref.edges.flat().map(key)),id);
    assert.deepEqual(new Set(layout.links.map(pair => edge(pair.map(p => p.join())))),
      new Set(ref.edges.map(pair => edge(pair.map(key)))), id);
    count++;
  }
}
console.log(count + " 张布局的节点、起点、尽头和无向边一致");
