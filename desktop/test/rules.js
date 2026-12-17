var rules = require("../lib/rules");
var graph = require("../lib/graph");
var failed = 0;

function check(name, ok) {
  if (ok) return;
  failed += 1;
  console.error("FAIL " + name);
}

var near = rules.candidates({ floor: 1, distance: 1, appearance: "purple-ferocity", seen: {} });
check("第1层步数1只有作战", near.list.join(",") === "作战");

var both = rules.candidates({ floor: 1, distance: 3, appearance: "purple-ferocity", seen: {} });
check("第1层步数3两种作战", both.list.join(",") === "作战,紧急作战");

var full = rules.candidates({ floor: 1, distance: 3, appearance: "purple-ferocity", seen: { "紧急作战": 1 } });
check("紧急作战满了只剩作战", full.list.join(",") === "作战");

var mystery = rules.candidates({ floor: 1, distance: 3, appearance: "unknown-mystery", seen: { "秘境行商": 1 } });
check("秘境行商满了不再出现", mystery.list.indexOf("秘境行商") < 0);
check("不期而遇还可以", mystery.list.indexOf("不期而遇") >= 0);
check("紫色凶戾不是不期而遇", both.list.indexOf("不期而遇") < 0);

var open = rules.candidates({ floor: 1, distance: null, appearance: "purple-ferocity", seen: {} });
check("没有步数时不按距离排除", open.list.join(",") === "作战,紧急作战");

var green = rules.candidates({ floor: 1, distance: 3, appearance: "unknown-mystery", seen: {} });
check("绿色未知没有作战", green.list.indexOf("作战") < 0 && green.list.indexOf("紧急作战") < 0);

var purpleOnly = rules.candidates({ floor: 2, distance: 4, appearance: "purple-ferocity", seen: {} });
check("紫色只有作战", purpleOnly.list.length > 0 && purpleOnly.list.every(function (name) {
  return name === "作战" || name === "紧急作战";
}));

var floor1 = rules.candidates({ floor: 1, distance: null, appearance: "unknown-mystery", seen: {} });
["安全的角落", "失与得", "先行一步", "误入奇境", "狭路相逢", "应急助力"].forEach(function (name) {
  check("第1层不出现" + name, floor1.list.indexOf(name) < 0);
});

var share = rules.mysteryChance({
  floor: 1,
  seen: {},
  event: "诡意行商",
  key: "0",
  slots: [
    { key: "0", list: ["诡意行商", "不期而遇"] },
    { key: "1", list: ["诡意行商", "不期而遇"] }
  ]
});
check("两格里商店约占三分之二", share.ok && share.percent === "66.6%");

var spread = rules.mysterySpread({
  floor: 1,
  seen: {},
  event: "诡意行商",
  slots: [
    { key: "0", list: ["诡意行商", "不期而遇"] },
    { key: "1", list: ["诡意行商", "不期而遇"] }
  ]
});
check("两格同时标出商店概率", spread.ok && spread.marks["0"] === "66.6%" && spread.marks["1"] === "66.6%");

var third = rules.mysteryChance({
  floor: 1,
  seen: {},
  event: "不期而遇",
  key: "0",
  slots: [
    { key: "0", list: ["诡意行商", "不期而遇"] },
    { key: "1", list: ["诡意行商", "不期而遇"] }
  ]
});
check("不期而遇约占三分之一", third.ok && third.percent === "33.3%");

var none = rules.mysteryChance({
  floor: 1,
  seen: {},
  event: "作战",
  key: "0",
  slots: [{ key: "0", list: ["不期而遇"] }]
});
check("作战不能查诡秘概率", none.ok === false);

var skip = rules.candidates({ floor: 3, distance: 2, appearance: "purple-ferocity", seen: {} });
check("三层两步凶戾只有普通作战", skip.ok && skip.list.join() === "作战");

var dist = graph.distances([[[0, 0], [1, 0]], [[1, 0], [1, 1]]], [0, 0]);
check("沿通路两步", dist["1,1"] === 2);
check("斜向没有步数", dist["0,1"] == null);

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("ok");
