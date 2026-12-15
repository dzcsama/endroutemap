var words = require("../lib/words");
var failed = 0;

function check(name, ok) {
  if (ok) return;
  failed += 1;
  console.error("FAIL " + name);
}

check("整句紧急作战", words.pickName("紧急作战") === "紧急作战");
check("形近字仍是险路尽头", words.pickName("耸路尽头") === "险路尽头");
check("形近字仍是险路小径", words.pickName("諮小径") === "险路小径");
check("缺一字仍是未知的诡秘", words.pickName("未知的秘") === "未知的诡秘");
check("夫被看成未", words.pickName("夫知的秘") === "未知的诡秘");
check("分不清的未知丢掉", words.pickName("未河的") === "");
check("作战不抢走紧急作战", words.pickName("紧急作战") === "紧急作战");
check("单独作战", words.pickName("作战") === "作战");

var grouped = words.clusters([
  { text: "紧", x: 573, y: 236, w: 9, h: 10 },
  { text: "急", x: 583, y: 236, w: 10, h: 10 },
  { text: "作", x: 594, y: 237, w: 10, h: 9 },
  { text: "战", x: 604, y: 236, w: 10, h: 10 },
  { text: "諮", x: 422, y: 250, w: 9, h: 9 },
  { text: "小", x: 432, y: 250, w: 10, h: 10 },
  { text: "径", x: 442, y: 249, w: 10, h: 11 }
]);
check("受害者腐殖是第四层", words.pickFloor("受害者腐殖") === 4);
check("害被看成軎仍是第四层", words.pickFloor("受軎者腐殖") === 4);
check("甜美的伤口是第二层", words.pickFloor("甜美的伤口") === 2);
check("血色空脉是第三层", words.pickFloor("血色空脉") === 3);
check("节点名不是层数", words.pickFloor("未知的诡秘") === 0);
check("只看到受害不算第四层", words.pickFloor("受害") === 0);
var title = words.clusters([
  { text: "受", x: 466, y: 154, w: 15, h: 15 },
  { text: "軎", x: 483, y: 154, w: 14, h: 15 },
  { text: "者", x: 500, y: 154, w: 14, h: 15 },
  { text: "腐", x: 516, y: 154, w: 15, h: 15 },
  { text: "殖", x: 532, y: 154, w: 16, h: 16 }
]);
check("拆开的区域名拼回第四层", title.some(function (item) {
  return words.pickFloor(item.text) === 4;
}));

check("同一行的字合成词", grouped.some(function (item) { return item.text === "紧急作战"; }));
check("隔开的字不并成一词", grouped.some(function (item) { return item.text === "諮小径"; }));

if (failed) process.exit(1);
console.log("ok");
