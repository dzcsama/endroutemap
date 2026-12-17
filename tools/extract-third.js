// blackflow-guide 用 [行,列]，桌面端用 [列,行]。只保留通路、出生点和恶敌，随机事件不写入布局。
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { templates } = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const layouts = templates
  .filter((t) => t.floor === 3)
  .map((t) => {
    const { cols, rows, start, boss_terminal: boss } = t;
    const grid = Array.from({ length: rows }, () => Array(cols).fill("."));
    const links = t.edges.map((pair) =>
      pair.map(([r, c]) => {
        grid[r][c] = "o";
        return [c, r];
      }),
    );
    for (const [[r, c], type] of [
      [start, "S"],
      [boss, "X"],
    ]) {
      assert.equal(grid[r][c], "o");
      grid[r][c] = type;
    }
    return { id: "3-" + (t.template_id.charCodeAt(1) - 96), cols, rows, grid, links };
  });
assert.equal(layouts.length, 10);
console.log('{"floor":3,"layouts":[\n' + layouts.map((l) => JSON.stringify(l)).join(",\n") + "\n]}");
