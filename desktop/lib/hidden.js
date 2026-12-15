/* 公开资料里的基础敌人数量, 不含鸭爵, 高普尼克, 流泪小子, 圆仔.
   普通和紧急分开记. 来自 PRTS 关卡敌人数量速查, 不是官方实时接口. */
var STAGES = [
  { name: "猎犬病原", normal: [15], emergency: [14] },
  { name: "遗忘时间", normal: [18], emergency: [22] },
  { name: "急不可耐", normal: [15], emergency: [16] },
  { name: "灌水贤者", normal: [16, 17, 18] },
  { name: "虫虫游戏厅", normal: [65, 71, 77, 83] },
  { name: "无主地", normal: [30, 32, 33], emergency: [28, 30, 31] },
  { name: "本性难移", normal: [27, 28] },
  { name: "远北猎场", normal: [21] },
  { name: "枝头陷阱", normal: [24, 25, 26], emergency: [26, 27, 28] },
  { name: "预算否决", normal: [38] },
  { name: "生存习性", normal: [22], emergency: [24] },
  { name: "辟路行进", normal: [23], emergency: [24] },
  { name: "趁火打劫", normal: [20] },
  { name: "焦土之家", normal: [32, 33, 34] },
  { name: "黑色逆流", normal: [26] },
  { name: "未来见闻", normal: [36, 37], emergency: [41, 42] },
  { name: "种植园惊魂", normal: [40], emergency: [42] },
  { name: "选边站", normal: [24], emergency: [25] },
  { name: "诞生礼", normal: [27], emergency: [31] },
  { name: "暴力押运", normal: [27] },
  { name: "长刀寒夜", normal: [30], emergency: [31] },
  { name: "侵占家园", normal: [36] },
  { name: "一步之遥", normal: [30] },
  { name: "物欲遮天", normal: [33] },
  { name: "恶意讨薪", normal: [37, 39], emergency: [38, 40] },
  { name: "送别仪式", normal: [24], emergency: [27] },
  { name: "彼处水如酒", normal: [40] },
  { name: "丛林法则", normal: [51], emergency: [57] },
  { name: "过度繁殖", normal: [33] },
  { name: "命运共享", normal: [76] },
  { name: "同域共存", normal: [63] }
];

/* 这几类不会随机刷新那四类敌人. */
var NEVER = [
  "铁腕迷思", "光荣远征", "狂热敬虔", "哀悼铁腕", "赤金厄运", "冰冷流亡",
  "永无安宁", "混沌源阶理论", "痛苦将息", "失恒常量", "畸症", "熄日",
  "陌生旅伴", "安保措施", "开业剪彩", "合伙人会议",
  "无效验尸", "湖中魇", "灰坑"
];

function entries() {
  return STAGES.map(function (stage) {
    return stage.name;
  }).concat(NEVER);
}

/* 字按顺序出现即可, 中间可以缺字. */
function inOrder(title, name) {
  var at = 0;
  var i;
  for (i = 0; i < name.length; i += 1) {
    at = title.indexOf(name.charAt(i), at);
    if (at < 0) return false;
    at += 1;
  }
  return true;
}

/* 先全名, 再连续片段, 再按字序. 不必写全名. */
function search(raw) {
  var name = String(raw || "").replace(/\s/g, "");
  if (!name) return [];
  var all = entries();
  var exact = all.filter(function (title) { return title === name; });
  if (exact.length) return exact;
  var part = all.filter(function (title) { return title.indexOf(name) >= 0; });
  if (part.length) return part;
  if (name.length < 2) return [];
  return all.filter(function (title) { return inOrder(title, name); });
}

function basesOf(stage) {
  var seen = {};
  var list = [];
  (stage.normal || []).concat(stage.emergency || []).forEach(function (count) {
    if (seen[count]) return;
    seen[count] = true;
    list.push(count);
  });
  list.sort(function (a, b) { return a - b; });
  return list;
}

/* 连续数字写成 16-18, 断开的用逗号. */
function joinNums(list) {
  var parts = [];
  var start = list[0];
  var prev = list[0];
  function push(from, to) {
    parts.push(from === to ? String(from) : from + "-" + to);
  }
  var i;
  for (i = 1; i < list.length; i += 1) {
    if (list[i] === prev + 1) {
      prev = list[i];
      continue;
    }
    push(start, prev);
    start = list[i];
    prev = list[i];
  }
  push(start, prev);
  return parts.join(", ");
}

function modeLine(stage) {
  var parts = [];
  if (stage.normal && stage.normal.length) parts.push("普通 " + joinNums(stage.normal));
  if (stage.emergency && stage.emergency.length) parts.push("紧急 " + joinNums(stage.emergency));
  return parts.join("; ");
}

/* 不在公开基础数量里、且不低于最小基础数量的, 算可能有隐藏. */
function hiddenLine(bases) {
  var set = {};
  var gaps = [];
  var n;
  bases.forEach(function (count) { set[count] = true; });
  for (n = bases[0] + 1; n < bases[bases.length - 1]; n += 1) {
    if (!set[n]) gaps.push(n);
  }
  var above = (bases[bases.length - 1] + 1) + " 起";
  if (!gaps.length) return above;
  return joinNums(gaps) + ", " + above;
}

/* 输入关卡名后直接给出可对照的数量, 不需要再填看到的数量. */
function show(rawName) {
  var typed = String(rawName || "").replace(/\s/g, "");
  if (!typed) return "";
  var hits = search(rawName);
  if (!hits.length) return "公开表里没有这张图.";
  if (hits.length > 1) return "对上多张: " + hits.join(", ") + ".";
  var title = hits[0];
  if (NEVER.indexOf(title) >= 0) return title + " 不会随机刷新鸭爵, 高普尼克, 流泪小子, 圆仔.";
  var stage = null;
  STAGES.forEach(function (item) {
    if (item.name === title) stage = item;
  });
  if (!stage) return "公开表里没有这张图.";
  var bases = basesOf(stage);
  return stage.name
    + "\n可能有隐藏: " + hiddenLine(bases)
    + "\n没有隐藏: " + modeLine(stage)
    + "\n小于 " + bases[0] + " 对不上"
    + "\n多出来的是鸭爵, 高普尼克, 流泪小子, 圆仔. 按公开基础数量对照, 不是官方实时数据.";
}

module.exports = { show: show, search: search };
