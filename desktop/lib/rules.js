/* 第 1、2、4 层的排除. 第 3、5 层暂不处理.
   查询概率时, 只在还合法的分法里均分, 不是游戏公布的掉率. */
var MYSTERY = [
  "诡意行商", "秘境行商", "安全的角落", "不期而遇", "得偿所愿",
  "失与得", "先行一步", "误入奇境", "狭路相逢", "应急助力", "险路小径"
];

var PURPLE_FEROCITY = ["作战", "紧急作战"];

/* 绿色未知不能出现这些. 紫色未知也不能出现它们以外的事件. */
var COMBAT = {
  "作战": true,
  "紧急作战": true,
  "险路恶敌": true,
  "“居民”据点": true
};

/* 距离: null 不出现, undetermined 不按距离排除. 只收第 1、2、4 层. */
var DISTANCE = {
  "作战": { 1: [1, 4], 2: [1, 7], 4: [1, 15] },
  "紧急作战": { 1: [2, 4], 2: [3, 7], 4: [3, 15] },
  "险路恶敌": { 1: null, 2: null, 4: null },
  "“居民”据点": { 1: null, 2: [4, 15], 4: [4, 15] },
  "诡意行商": { 1: [2, 4], 2: [3, 5], 4: [2, 15] },
  "秘境行商": { 1: [2, 4], 2: [2, 6], 4: [2, 6] },
  "安全的角落": { 1: null, 2: [3, 5], 4: [2, 15] },
  "不期而遇": { 1: [2, 5], 2: [2, 7], 4: [1, 15] },
  "得偿所愿": { 1: [2, 5], 2: [4, 7], 4: [4, 15] },
  "失与得": { 1: null, 2: [3, 5], 4: [2, 4] },
  "先行一步": { 1: null, 2: [2, 4], 4: [2, 4] },
  "误入奇境": { 1: null, 2: null, 4: [5, 8] },
  "狭路相逢": { 1: null, 2: null, 4: [2, 15] },
  "应急助力": { 1: null, 2: [2, 5], 4: [2, 3] },
  "曲折密道": { 1: null, 2: null, 4: [1, 15] },
  "羽瞰点": { 1: null, 2: [3, 6], 4: [3, 8] },
  "险路小径": { 1: "undetermined", 2: [5, 6], 4: [5, 15] },
  "险路尽头": { 1: [5, 5], 2: [3, 8], 4: [4, 15] }
};

/* 数量上限. 曲折密道第 4 层只能是 0 或 2, 上限按 2. */
var LIMIT = {
  "作战": { 1: 4, 2: 5, 4: 4 },
  "紧急作战": { 1: 1, 2: 1, 4: 3 },
  "险路恶敌": { 1: 0, 2: 0, 4: 0 },
  "“居民”据点": { 1: 0, 2: 1, 4: 1 },
  "诡意行商": { 1: 2, 2: 1, 4: 2 },
  "秘境行商": { 1: 1, 2: 1, 4: 2 },
  "安全的角落": { 1: 0, 2: 1, 4: 1 },
  "不期而遇": { 1: 2, 2: 2, 4: 3 },
  "得偿所愿": { 1: 1, 2: 1, 4: 2 },
  "失与得": { 1: 0, 2: 1, 4: 1 },
  "先行一步": { 1: 0, 2: 1, 4: 1 },
  "误入奇境": { 1: 0, 2: 0, 4: 1 },
  "狭路相逢": { 1: 0, 2: 0, 4: 2 },
  "应急助力": { 1: 0, 2: 1, 4: 1 },
  "曲折密道": { 1: 0, 2: 0, 4: 2 },
  "羽瞰点": { 1: 0, 2: 1, 4: 2 },
  "险路小径": { 1: 1, 2: 1, 4: 1 },
  "险路尽头": { 1: 2, 2: 2, 4: 3 }
};

var MYSTERY_MAX = { 1: 6, 2: 9, 4: 14 };

/* 数量下限. 只写大于 0 的. 下限没满、且只剩这么多格还可能是它时, 这些格定死. */
var LEAST = {
  "作战": { 1: 1, 2: 1, 4: 0 },
  "诡意行商": { 1: 1, 2: 0, 4: 0 },
  "险路尽头": { 1: 1, 2: 1, 4: 1 },
  "羽瞰点": { 1: 0, 2: 0, 4: 1 }
};

function floorState(floor) {
  if (floor === 3 || floor === 5) return "第3层和第5层暂不处理";
  if (floor === 6) return "第6层不做";
  if (floor !== 1 && floor !== 2 && floor !== 4) return "只处理第1、2、4层";
  return "";
}

function distanceAllows(eventName, floor, distance) {
  var band = DISTANCE[eventName] && DISTANCE[eventName][floor];
  if (band == null) return false;
  if (band === "undetermined") return true;
  /* 走不到起点时没有步数, 距离先不套, 只留下数量还允许的事件. */
  if (distance == null) return true;
  return distance >= band[0] && distance <= band[1];
}

function countAllows(eventName, floor, seen) {
  var max = LIMIT[eventName][floor];
  var used = seen[eventName] || 0;
  return used < max;
}

function mysterySeen(seen) {
  var total = 0;
  MYSTERY.forEach(function (name) { total += seen[name] || 0; });
  return total;
}

/* appearance: purple-ferocity 或 unknown-mystery. seen 是已确定事件的个数.
   绿色未知只留诡秘. 紫色未知只留作战和紧急作战. */
function candidates(input) {
  var blocked = floorState(input.floor);
  if (blocked) return { ok: false, reason: blocked, list: [] };
  var seen = input.seen || {};
  var mystery = input.appearance === "unknown-mystery";
  var purple = input.appearance === "purple-ferocity";
  if (!mystery && !purple) return { ok: true, reason: "", list: [] };
  if (mystery && mysterySeen(seen) >= MYSTERY_MAX[input.floor]) {
    return { ok: true, reason: "", list: [] };
  }
  var pool = mystery ? MYSTERY.slice() : PURPLE_FEROCITY.slice();
  var list = pool.filter(function (name) {
    if (mystery && COMBAT[name]) return false;
    if (purple && !COMBAT[name]) return false;
    if (purple && PURPLE_FEROCITY.indexOf(name) < 0) return false;
    return distanceAllows(name, input.floor, input.distance) && countAllows(name, input.floor, seen);
  });
  return { ok: true, reason: "", list: list };
}

function countKey(counts) {
  return counts.join(",");
}

/* 先数全部合法分法, 再算每个未知诡秘格分到这个事件的次数. */
function solveMystery(input) {
  var blocked = floorState(input.floor);
  if (blocked) return { ok: false, reason: blocked };
  if (MYSTERY.indexOf(input.event) < 0) return { ok: false, reason: "只查诡秘事件" };
  var slots = input.slots || [];
  var seen = input.seen || {};
  var names = [];
  slots.forEach(function (slot) {
    (slot.list || []).forEach(function (name) {
      if (names.indexOf(name) < 0) names.push(name);
    });
  });
  Object.keys(LEAST).forEach(function (name) {
    if (MYSTERY.indexOf(name) < 0) return;
    var leastNeed = LEAST[name][input.floor] || 0;
    if (leastNeed > (seen[name] || 0) && names.indexOf(name) < 0) names.push(name);
  });
  if (!names.length) return { ok: true, total: 0n, slots: slots };
  var index = {};
  var cap = [];
  var least = [];
  names.forEach(function (name, at) {
    index[name] = at;
    var max = (LIMIT[name] && LIMIT[name][input.floor]) || 0;
    cap.push(Math.max(0, max - (seen[name] || 0)));
    var need = (LEAST[name] && LEAST[name][input.floor]) || 0;
    least.push(Math.max(0, need - (seen[name] || 0)));
  });
  var zeros = names.map(function () { return 0; });
  var forward = [new Map([[countKey(zeros), 1n]])];
  var guard = 0;
  for (var i = 0; i < slots.length; i++) {
    var next = new Map();
    forward[i].forEach(function (ways, state) {
      var counts = state.split(",").map(Number);
      (slots[i].list || []).forEach(function (name) {
        var at = index[name];
        if (at == null || counts[at] + 1 > cap[at]) return;
        counts[at] += 1;
        var key = countKey(counts);
        next.set(key, (next.get(key) || 0n) + ways);
        counts[at] -= 1;
      });
    });
    guard += next.size;
    if (guard > 250000) return { ok: false, reason: "这一层组合太多" };
    forward.push(next);
  }
  function legal(state) {
    var counts = state.split(",").map(Number);
    for (var n = 0; n < least.length; n++) {
      if (counts[n] < least[n]) return false;
    }
    return true;
  }
  var backward = new Array(slots.length + 1);
  backward[slots.length] = new Map();
  forward[slots.length].forEach(function (_ways, state) {
    backward[slots.length].set(state, legal(state) ? 1n : 0n);
  });
  for (var back = slots.length - 1; back >= 0; back--) {
    var tail = new Map();
    forward[back].forEach(function (_ways, state) {
      var counts = state.split(",").map(Number);
      var sum = 0n;
      (slots[back].list || []).forEach(function (name) {
        var at = index[name];
        if (at == null || counts[at] + 1 > cap[at]) return;
        counts[at] += 1;
        sum += backward[back + 1].get(countKey(counts)) || 0n;
        counts[at] -= 1;
      });
      tail.set(state, sum);
    });
    backward[back] = tail;
  }
  return {
    ok: true,
    total: backward[0].get(countKey(zeros)) || 0n,
    slots: slots,
    index: index,
    cap: cap,
    forward: forward,
    backward: backward
  };
}

function hitOn(solved, place, eventName) {
  var atEvent = solved.index[eventName];
  var slot = solved.slots[place];
  if (atEvent == null || !slot || (slot.list || []).indexOf(eventName) < 0) return 0n;
  var hit = 0n;
  solved.forward[place].forEach(function (ways, state) {
    var counts = state.split(",").map(Number);
    if (counts[atEvent] + 1 > solved.cap[atEvent]) return;
    counts[atEvent] += 1;
    hit += ways * (solved.backward[place + 1].get(countKey(counts)) || 0n);
  });
  return hit;
}

/* 某个诡秘事件落在某一格未知诡秘上的比例. 每种不超上限、又满足下限的分法算一次. */
function mysteryChance(input) {
  var blocked = floorState(input.floor);
  if (blocked) return { ok: false, reason: blocked, percent: "" };
  if (MYSTERY.indexOf(input.event) < 0) return { ok: false, reason: "只查诡秘事件", percent: "" };
  var slots = input.slots || [];
  var target = null;
  slots.forEach(function (slot) {
    if (slot.key === input.key) target = slot;
  });
  if (!target) return { ok: false, reason: "这一格不是未知诡秘", percent: "" };
  if (!(target.list || []).length) return { ok: true, reason: "", percent: "0%" };
  var solved = solveMystery(input);
  if (!solved.ok) return { ok: false, reason: solved.reason, percent: "" };
  if (!solved.total) return { ok: true, reason: "", percent: "0%" };
  var place = slots.indexOf(target);
  return { ok: true, reason: "", percent: formatShare(hitOn(solved, place, input.event), solved.total) };
}

/* 一次算出这个事件在每个还能刷到它的未知诡秘上的比例. */
function mysterySpread(input) {
  var solved = solveMystery(input);
  if (!solved.ok) return { ok: false, reason: solved.reason, marks: {} };
  var marks = {};
  if (!solved.total) return { ok: true, reason: "", marks: marks };
  solved.slots.forEach(function (slot, place) {
    if ((slot.list || []).indexOf(input.event) < 0) return;
    var percent = formatShare(hitOn(solved, place, input.event), solved.total);
    if (percent !== "0%") marks[slot.key] = percent;
  });
  return { ok: true, reason: "", marks: marks };
}

function formatShare(hit, total) {
  if (hit === 0n) return "0%";
  if (hit === total) return "100%";
  var scaled = Number(hit * 1000n / total);
  var whole = Math.floor(scaled / 10);
  var frac = scaled % 10;
  if (!frac) return whole + "%";
  return whole + "." + frac + "%";
}

module.exports = {
  MYSTERY: MYSTERY,
  PURPLE_FEROCITY: PURPLE_FEROCITY,
  LIMIT: LIMIT,
  LEAST: LEAST,
  candidates: candidates,
  mysteryChance: mysteryChance,
  mysterySpread: mysterySpread,
  floorState: floorState
};
