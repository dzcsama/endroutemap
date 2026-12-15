var report = require("../lib/report");
var failed = 0;

function check(name, ok) {
  if (ok) return;
  failed += 1;
  console.error("FAIL " + name);
}

var cells = [
  { c: 1, r: 0, appearance: "" },
  { c: 2, r: 0, appearance: "purple-ferocity" },
  { c: 3, r: 0, appearance: "" },
  { c: 0, r: 1, appearance: "" },
  { c: 1, r: 1, appearance: "start" },
  { c: 2, r: 1, appearance: "" },
  { c: 3, r: 1, appearance: "" },
  { c: 4, r: 1, appearance: "end" },
  { c: 1, r: 2, appearance: "" },
  { c: 2, r: 2, appearance: "" },
  { c: 3, r: 2, appearance: "" }
];

var out = report.buildReport({
  map: true,
  floor: 1,
  cols: 5,
  rows: 3,
  links: [],
  cells: cells
});

check("对上1-1", out.text.indexOf("1-1") >= 0);
check("有列行", out.cols === 5 && out.rows === 3);
check("整张用已有地图", out.nodes.length === 11);
check("通路来自已有地图", out.links.length > 0 && out.links.every(function (link) { return link.fromLayout; }));

function at(c, r) {
  var found = null;
  out.nodes.forEach(function (node) {
    if (node.c === c && node.r === r) found = node;
  });
  return found;
}

var combat = at(1, 0);
check("图上作战", combat && combat.label === "作战" && combat.candidates.length === 0);

var purple = at(2, 0);
check("紫色定成紧急作战", purple && purple.label === "紧急作战" && purple.candidates.length === 0);

var gray = at(3, 0);
check("普通作战和紧急作战满了以后灰格只剩诡秘", gray && gray.groups.length === 1 && gray.groups[0].name === "诡秘");
check("灰格不是作战", gray && gray.candidates.indexOf("作战") < 0 && gray.candidates.indexOf("紧急作战") < 0);
check("挨着商店不能再是诡意行商", gray && gray.candidates.indexOf("诡意行商") < 0);
check("离商店远的格子还能是第二家", at(2, 2) && at(2, 2).candidates.indexOf("诡意行商") >= 0);

var greenCells = cells.map(function (cell) {
  if (cell.c === 3 && cell.r === 0) return { c: cell.c, r: cell.r, appearance: "unknown-mystery" };
  if (cell.c === 2 && cell.r === 0) return { c: cell.c, r: cell.r, appearance: "" };
  return cell;
});
var greenOut = report.buildReport({
  map: true,
  floor: 1,
  cols: 5,
  rows: 3,
  links: [],
  cells: greenCells
});
var greenNode = null;
greenOut.nodes.forEach(function (node) {
  if (node.c === 3 && node.r === 0) greenNode = node;
});
check("绿色未知不含作战", greenNode && greenNode.candidates.indexOf("作战") < 0 && greenNode.candidates.indexOf("紧急作战") < 0);

/* 图一有两格已经是林间空地. 剩下的节点和出生点仍应定成 1-1. */
var openCells = cells.filter(function (cell) {
  return !(cell.c === 2 && cell.r === 0) && !(cell.c === 3 && cell.r === 2);
});
var opened = report.buildReport({
  map: true,
  floor: 1,
  cols: 5,
  rows: 3,
  links: [],
  cells: openCells
});

function openAt(c, r) {
  var found = null;
  opened.nodes.forEach(function (node) {
    if (node.c === c && node.r === r) found = node;
  });
  return found;
}

check("空地后仍是1-1", opened.text.indexOf("1-1") >= 0);
check("出生点旁边是作战", openAt(0, 1).label === "作战" && openAt(2, 1).label === "作战");
check("上方和下方作战固定", openAt(1, 0).label === "作战" && openAt(1, 2).label === "作战");
check("商店固定", openAt(3, 1).label === "诡意行商");
check("出生点", openAt(1, 1).label === "起点");
check("尽头固定", openAt(4, 1).label === "险路尽头");
check("缺掉的灰格是林间空地", openAt(2, 0).label === "林间空地" && openAt(3, 2).label === "林间空地");
check("空地不排事件", openAt(2, 0).candidates.length === 0 && openAt(3, 2).candidates.length === 0);

var shifted = cells.map(function (cell) {
  return { c: cell.c + 1, r: cell.r, appearance: cell.appearance };
});
var slid = report.buildReport({
  map: true,
  floor: 1,
  cols: 6,
  rows: 3,
  links: [],
  cells: shifted
});
check("错位后仍对上1-1", slid.text.indexOf("1-1") >= 0 && slid.nodes.length === 11);

/* 人物站在出生点右边的作战上. 出生点仍是地图上的 S, 步数从那里算. */
var away = cells.map(function (cell) {
  if (cell.c === 1 && cell.r === 1) return { c: cell.c, r: cell.r, appearance: "" };
  if (cell.c === 2 && cell.r === 1) return { c: cell.c, r: cell.r, appearance: "start" };
  return cell;
});
var mid = report.buildReport({
  map: true,
  floor: 1,
  cols: 5,
  rows: 3,
  links: [],
  cells: away
});
function midAt(c, r) {
  var found = null;
  mid.nodes.forEach(function (node) {
    if (node.c === c && node.r === r) found = node;
  });
  return found;
}
check("途中仍对上1-1", mid.text.indexOf("1-1") >= 0);
check("出生点不是人物脚下", midAt(1, 1).label === "起点" && midAt(1, 1).distance === 0);
check("人物脚下仍是作战", midAt(2, 1).label === "作战" && midAt(2, 1).distance === 1);
check("尽头仍按地图", midAt(4, 1).label === "险路尽头" && midAt(4, 1).distance === 5);
check("错位后坐标回到地图", slid.nodes.some(function (node) {
  return node.c === 2 && node.r === 0 && node.label === "紧急作战";
}));

/* 作战画面只剩稀稀落落几个点, 不能收成第二层. */
var sparse = [
  { c: 3, r: 0, appearance: "" },
  { c: 1, r: 1, appearance: "" },
  { c: 0, r: 2, appearance: "" },
  { c: 1, r: 2, appearance: "" },
  { c: 4, r: 1, appearance: "" },
  { c: 4, r: 2, appearance: "" },
  { c: 3, r: 2, appearance: "" },
  { c: 3, r: 3, appearance: "" }
];
var fightMap = report.buildReport({
  map: true,
  floor: 2,
  cols: 5,
  rows: 4,
  links: [],
  cells: sparse
});
check("作战稀疏点对不上地图", fightMap.nodes.length === 0 && fightMap.text.indexOf("2-1") < 0);

/* 走一步后, 险路小径和紧急作战已经揭开, 空环是林间空地. */
var stepped = [
  { c: 1, r: 0, appearance: "danger-path" },
  { c: 2, r: 0, appearance: "clearing" },
  { c: 3, r: 0, appearance: "emergency-combat" },
  { c: 4, r: 0, appearance: "end" },
  { c: 0, r: 1, appearance: "" },
  { c: 2, r: 1, appearance: "clearing" },
  { c: 3, r: 1, appearance: "unknown-mystery" },
  { c: 1, r: 2, appearance: "purple-ferocity" },
  { c: 2, r: 2, appearance: "purple-ferocity" },
  { c: 3, r: 2, appearance: "unknown-mystery" },
  { c: 4, r: 2, appearance: "unknown-mystery" }
];
var moved = report.buildReport({
  map: true,
  floor: 1,
  cols: 5,
  rows: 3,
  links: [],
  cells: stepped
});
function movedAt(c, r) {
  var found = null;
  moved.nodes.forEach(function (node) {
    if (node.c === c && node.r === r) found = node;
  });
  return found;
}
check("走一步后仍是1-2", moved.text.indexOf("1-2") >= 0);
check("右上是险路小径", movedAt(1, 0) && movedAt(1, 0).label === "险路小径");
check("紧急作战已揭开", movedAt(3, 0) && movedAt(3, 0).label === "紧急作战");
check("空环是林间空地", movedAt(2, 0).label === "林间空地" && movedAt(2, 1).label === "林间空地");
check("出生点还在", movedAt(0, 1).label === "起点");
check("紫色格子不再有紧急作战", movedAt(1, 2).label === "作战" && movedAt(2, 2).label === "作战");
check("其他诡秘不再有险路小径", movedAt(3, 2).candidates.indexOf("险路小径") < 0);
check("人物脚下不是作战", movedAt(1, 1) && movedAt(1, 1).label === "人物");
check("商店旁边不是诡意行商", movedAt(3, 2).candidates.indexOf("诡意行商") < 0);

var read = stepped.map(function (cell) {
  var copy = { c: cell.c, r: cell.r, appearance: cell.appearance };
  if (cell.c === 1 && cell.r === 0) {
    copy.appearance = "clearing";
    copy.text = "险路小径";
  }
  if (cell.c === 4 && cell.r === 2) copy.text = "未知的诡秘";
  return copy;
});
read.push({ c: 3, r: 1, appearance: "unknown-mystery", text: "未知的诡秘" });
var readReport = report.buildReport({
  map: true,
  floor: 1,
  cols: 5,
  rows: 3,
  links: [],
  cells: read
});
function readAt(c, r) {
  var found = null;
  readReport.nodes.forEach(function (node) {
    if (node.c === c && node.r === r) found = node;
  });
  return found;
}
check("文字优先于空地颜色", readAt(1, 0) && readAt(1, 0).label === "险路小径");
check("未知的诡秘不盖掉地图尽头", readAt(4, 2) && readAt(4, 2).label === "险路尽头");
check("商店格固定是诡意行商", readAt(3, 1) && readAt(3, 1).label === "诡意行商");

/* 第四层画面往往只有 6 列. 两个尽头落在 E 上时对上 4-2. */
var floor4 = [
  [1, 0], [2, 0], [3, 0], [4, 0], [5, 0],
  [2, 1], [3, 1], [4, 1], [5, 1],
  [0, 2], [1, 2], [2, 2], [3, 2], [5, 2],
  [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3],
  [0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4]
].map(function (pair) {
  var end = (pair[0] === 3 && pair[1] === 0) || (pair[0] === 0 && pair[1] === 3);
  return { c: pair[0], r: pair[1], appearance: end ? "end" : "" };
});
var floor4Report = report.buildReport({
  map: true,
  floor: 4,
  floorMark: 4,
  cols: 6,
  rows: 5,
  links: [],
  cells: floor4
});
check("不满八列的第四层对上4-2", floor4Report.text.indexOf("4-2") >= 0);

/* 第二层: 文字定尽头, 通路方向区分 2-2 和格子数相近的图. */
var floor2Cells = [
  { c: 0, r: 0, text: "未知的诡秘", appearance: "unknown-mystery" },
  { c: 1, r: 0, text: "未知的诡秘", appearance: "unknown-mystery" },
  { c: 2, r: 0, text: "险路尽头", appearance: "unknown-mystery" },
  { c: 3, r: 0, text: "未知的诡秘", appearance: "unknown-mystery" },
  { c: 4, r: 0, text: "未知的诡秘", appearance: "unknown-mystery" },
  { c: 0, r: 1, text: "未知的诡秘", appearance: "unknown-mystery" },
  { c: 1, r: 1, text: "作战", appearance: "purple-ferocity" },
  { c: 2, r: 1, appearance: "unknown-mystery" },
  { c: 3, r: 1, appearance: "purple-ferocity" },
  { c: 4, r: 1, appearance: "unknown-mystery" },
  { c: 0, r: 2, text: "作战", appearance: "purple-ferocity" },
  { c: 1, r: 2, appearance: "start" },
  { c: 2, r: 2, text: "作战", appearance: "purple-ferocity" },
  { c: 3, r: 2, appearance: "unknown-mystery" },
  { c: 4, r: 2, text: "险路尽头", appearance: "end" },
  { c: 0, r: 3, appearance: "unknown-mystery" },
  { c: 1, r: 3, text: "作战", appearance: "purple-ferocity" },
  { c: 2, r: 3, appearance: "unknown-mystery" },
  { c: 3, r: 3, appearance: "purple-ferocity" },
  { c: 4, r: 3, appearance: "purple-ferocity" }
];
var floor2Links = [
  { a: [1, 0], b: [2, 0], sure: true },
  { a: [1, 0], b: [1, 1], sure: true },
  { a: [1, 1], b: [1, 2], sure: true },
  { a: [0, 2], b: [1, 2], sure: true },
  { a: [1, 2], b: [2, 2], sure: true },
  { a: [1, 2], b: [1, 3], sure: true }
];
var floor2Report = report.buildReport({
  map: true,
  floor: 2,
  floorMark: 2,
  cols: 5,
  rows: 4,
  links: floor2Links,
  cells: floor2Cells
});
check("文字尽头和通路对上2-2", floor2Report.text.indexOf("2-2") >= 0);
check("文字尽头不吃颜色", floor2Report.nodes.some(function (node) {
  return node.c === 2 && node.r === 0 && node.label === "险路尽头";
}));

var kept = report.keepKnown(
  { layoutId: "1-2", nodes: [{ c: 2, r: 2, label: "作战", groups: [], candidates: [] }] },
  { layoutId: "1-2", nodes: [{ c: 2, r: 2, label: "林间空地", groups: [], candidates: ["不期而遇"] }] }
);
check("空地不能盖掉已经认出的作战", kept.nodes[0].label === "作战" && kept.nodes[0].candidates.length === 0);

if (failed) {
  console.error(failed + " failed");
  console.error(JSON.stringify(purple));
  process.exit(1);
}
console.log("ok");
