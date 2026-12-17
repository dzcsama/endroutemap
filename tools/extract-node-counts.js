// 从路标档案馆导出的频次表提取支持楼层。第三层额外保留凶戾类计数。
const fs = require("node:fs");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");
const { MYSTERY, PURPLE_FEROCITY } = require("../desktop/lib/rules");
const raw = fs.readFileSync(process.argv[2]);
const data = JSON.parse(raw);
assert.equal(data.topicId, "rogue_6");
assert.equal(data.denominator, "node-type-within-floor");
const result = {
  source: "https://www.lubiao.wiki/data/node-distance-frequencies-rogue_6.json",
  sha256: crypto.createHash("sha256").update(raw).digest("hex"),
  updatedAt: data.updatedAt,
  floors: {},
};
for (const floor of [1, 2, 3, 4]) {
  const { mapSampleCount, rows } = data.floors.find((f) => f.id === String(floor));
  const counts = {};
  for (const name of floor === 3 ? MYSTERY.concat(PURPLE_FEROCITY) : MYSTERY) {
    const row = rows.find((r) => r.name === name);
    assert.equal(
      Object.values(row.counts).reduce((a, b) => a + b, 0),
      row.sampleCount,
    );
    // 数组下标即步数，缺失的距离记 0 次，不作不可能处理。
    if (row.sampleCount)
      counts[name] = Array.from(
        { length: 1 + Math.max(...Object.keys(row.counts).map(Number)) },
        (_, d) => row.counts[d] || 0,
      );
  }
  result.floors[floor] = { mapSampleCount, counts };
}
process.stdout.write(JSON.stringify(result, null, 2) + "\n");
