/* 第 1 至 4 层的排除. 第 5 层暂不处理.
   桌面预测使用公开步数频次与数量规则，结果是模型估计。 */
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

/* 距离: null 不出现, undetermined 不按距离排除. 只收第 1 至 4 层. */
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

// 第三层按 hlsh-helper 生成规则。只有诡秘与凶戾会进未知池，恶敌由布局识别。
const thirdRules = {
  "作战": [1,15,4], "紧急作战": [3,15,3], "险路恶敌": [5,8,1],
  "诡意行商": [3,8,1], "秘境行商": [3,6,1], "安全的角落": [3,6,1],
  "不期而遇": [1,15,3], "得偿所愿": [4,15,3], "失与得": [3,6,1],
  "先行一步": [2,4,1], "误入奇境": [5,6,1], "狭路相逢": [2,4,1],
  "应急助力": [4,15,1], "曲折密道": [1,15,2], "羽瞰点": [4,7,1]
};
for (const name of Object.keys(DISTANCE)) {
  const rule = thirdRules[name];
  DISTANCE[name][3] = rule ? rule.slice(0,2) : null;
  LIMIT[name][3] = rule?.[2] || 0;
}
var MYSTERY_MAX = { 1: 6, 2: 9, 3: 13, 4: 14 };

/* 数量下限. 只写大于 0 的. 下限没满、且只剩这么多格还可能是它时, 这些格定死. */
var LEAST = {
  "作战": { 1: 1, 2: 1, 4: 0 },
  "诡意行商": { 1: 1, 2: 0, 4: 0 },
  "险路尽头": { 1: 1, 2: 1, 4: 1 },
  "羽瞰点": { 1: 0, 2: 0, 4: 1 }
};

function floorState(floor) {
  if (floor === 5) return "第5层暂不处理";
  if (floor === 6) return "第6层不做";
  if (floor !== 1 && floor !== 2 && floor !== 3 && floor !== 4) return "只处理第1至4层";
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

// 以混合进制编码每类已分配数。另用低位掩码记录相邻诡意行商的禁放位置。
// 每条路径的质量为各格权重乘积，前向累积、反向求和，一次求出全部边缘分布。
function solveMystery(input) {
  return solveGroup(input, MYSTERY, MYSTERY_MAX[input.floor]);
}
function solveGroup({ floor, seen = {}, slots = [] }, pool, max) {
  const reason = floorState(floor);
  if (reason) return { ok: false, reason };
  const invalid = { ok: false, reason: "观测与数量规则冲突，请核对截图。" };
  if (
    slots.length + pool.reduce((total,name) => total + (seen[name] || 0),0) > max ||
    pool.some((name) => (seen[name] || 0) > LIMIT[name][floor])
  )
    return invalid;
  const maskBase = 2 ** slots.length;
  let stride = maskBase;
  const types = new Map();
  for (const name of pool) {
    const used = seen[name] || 0;
    const cap = Math.min(LIMIT[name][floor] - used, slots.filter((s) => s.list.includes(name)).length);
    const need = Math.max(0, (LEAST[name]?.[floor] || 0) - used);
    if (need > cap) return invalid;
    if (!cap) continue;
    types.set(name, { stride, base: cap + 1, need });
    stride *= cap + 1;
  }
  const choices = slots.map((s, i) => {
    const blocked = slots.reduce(
      (mask, other, j) =>
        j > i && Math.abs(s.c - other.c) + Math.abs(s.r - other.r) === 1 ? mask | (1 << j) : mask,
      0,
    );
    return [...new Set(s.list)]
      .filter((name) => types.has(name))
      .map((name) => ({
        name,
        ...types.get(name),
        weight: s.weights?.[name] ?? 1,
        merchant: name === "诡意行商",
        blocked,
      }));
  });
  const count = (state, choice) => Math.floor(state / choice.stride) % choice.base;
  function advance(state, i, choice) {
    const used = count(state, choice);
    const bit = 1 << i;
    if (used + 1 >= choice.base || (choice.merchant && state & bit)) return -1;
    if (choice.merchant) {
      const nextMask = used + 2 === choice.base ? 0 : state % maskBase | choice.blocked;
      return state - (state % maskBase) + nextMask + choice.stride;
    }
    return state - (state & bit) + choice.stride;
  }
  const forward = [new Map([[0, 1]])];
  for (const [i, row] of choices.entries()) {
    const next = new Map();
    for (const [state, mass] of forward[i]) {
      for (const choice of row) {
        const dest = advance(state, i, choice);
        if (dest >= 0) next.set(dest, (next.get(dest) || 0) + mass * choice.weight);
      }
    }
    if (!next.size) return invalid;
    forward.push(next);
  }
  const required = [...types.values()].filter((t) => t.need);
  let tail = new Map();
  for (const state of forward.at(-1).keys()) {
    if (required.every((t) => count(state, t) >= t.need)) tail.set(state, 1);
  }
  if (!tail.size) return invalid;
  const results = slots.map(() => ({}));
  for (let i = slots.length - 1; i >= 0; i--) {
    const previous = new Map();
    for (const [state, mass] of forward[i]) {
      let sum = 0;
      for (const choice of choices[i]) {
        const dest = advance(state, i, choice);
        const weight = (tail.get(dest) || 0) * choice.weight;
        if (!weight) continue;
        sum += weight;
        const row = results[i];
        row[choice.name] = (row[choice.name] || 0) + mass * weight;
      }
      if (sum) previous.set(state, sum);
    }
    tail = previous;
  }
  const total = tail.get(0);
  if (!total) return invalid;
  for (const row of results) for (const name of Object.keys(row)) row[name] /= total;
  return { ok: true, results };
}

// 先按同层、同统计步数取原始频次。每个合法类别加一，避免把零样本当成禁用规则。
const frequencies = require("./node-counts.json");
function forecast(floor, nodes, seen) {
  const source = frequencies.floors[floor];
  const rows = {};
  const errors = [];
  const events = MYSTERY.filter(name => LIMIT[name][floor] > 0);
  function estimate(pool, group, max) {
    const slots = [];
    for (const n of nodes) {
      if (!n.observed || !(group === "诡秘" ? n.mystery : n.ferocity) ||
          !["未知", "类型未认出"].includes(n.label)) continue;
      const list = n.groups.find(g => g.name === group)?.list || [];
      const counts = {};
      let samples = 0;
      for (const name of pool) {
        counts[name] = source.counts[name]?.[n.surveyDistance] || 0;
        samples += counts[name];
      }
      const weights = Object.fromEntries(list.map(name => [name, (counts[name] || 0) + 1]));
      slots.push({ key: n.c + "," + n.r, c: n.c, r: n.r, list, counts, samples, weights });
    }
    const solved = solveGroup({ floor, slots, seen }, pool, max);
    if (!solved.ok) {
      errors.push(group + " · " + solved.reason);
      return;
    }
    slots.forEach(({ key, counts, samples }, i) => {
      rows[key] = { group, samples, counts, probs: solved.results[i] };
    });
  }
  estimate(MYSTERY,"诡秘",MYSTERY_MAX[floor]);
  if (floor === 3) {
    estimate(PURPLE_FEROCITY,"凶戾",7);
    events.push(...PURPLE_FEROCITY);
  }
  return {
    rows,
    reason: errors.join(" "),
    maps: source.mapSampleCount,
    events,
    limits: Object.fromEntries(events.map(name => [name, LIMIT[name][floor]])),
  };
}

// 兼容旧调用，未提供权重时等权分配。
function mysterySpread(input) {
  if (!MYSTERY.includes(input.event)) return { ok: false, reason: "只查诡秘事件", marks: {} };
  const out = solveMystery(input);
  if (!out.ok) return { ...out, marks: {} };
  const marks = {};
  out.results.forEach((row, i) => {
    const p = row[input.event];
    if (p) marks[input.slots[i].key] = Math.floor(p * 1000) / 10 + "%";
  });
  return { ok: true, reason: "", marks };
}
function mysteryChance(input) {
  if (!input.slots?.some((s) => s.key === input.key))
    return { ok: false, reason: "这一格不是未知诡秘", percent: "" };
  const { ok, reason, marks } = mysterySpread(input);
  return { ok, reason, percent: ok ? marks[input.key] || "0%" : "" };
}

module.exports = {
  forecast,
  solveMystery,
  MYSTERY: MYSTERY,
  PURPLE_FEROCITY: PURPLE_FEROCITY,
  LIMIT: LIMIT,
  LEAST: LEAST,
  candidates: candidates,
  mysteryChance: mysteryChance,
  mysterySpread: mysterySpread,
  floorState: floorState,
};
