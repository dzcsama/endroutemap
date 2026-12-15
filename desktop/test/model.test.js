const test = require("node:test");
const assert = require("node:assert/strict");
const createModel = require("../../js/model");
const match = require("../../js/match");
const data = require("../../data/layouts.json");

test("切层清空标记并重置不可用的行商工具", () => {
  const model = createModel(data, match);
  model.setTool("B");
  model.paint(1, 1);
  assert.equal(model.resolve().marks[0].type, "B");
  model.setFloor(2);
  model.setTool("B");
  assert.equal(model.state.tool, "E");
  model.paint(0, 0);
  assert.deepEqual(model.resolve().marks, []);
});

test("逐张录入全部可见格后原图仍匹配，擦除后恢复所有候选", () => {
  const model = createModel(data, match);
  for (const { floor, layouts } of data.floors) {
    for (const layout of layouts) {
      model.setFloor(floor);
      model.state.focusId = layout.id;
      const start = match.findStart(layout.grid);
      layout.grid.forEach((row, r) => row.forEach((type, c) => {
        model.setTool(["P", "o"].includes(type) ? "C" : type);
        model.paint(c - start.c, r - start.r);
      }));
      const result = model.resolve();
      assert.equal(result.focus?.id, layout.id);
      model.setTool("");
      for (const { dc, dr } of result.marks) model.paint(dc, dr);
      assert.deepEqual(model.resolve().hits, layouts);
    }
  }
});
