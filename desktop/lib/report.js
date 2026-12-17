/* 把截图场景对上第 1 至 4 层布局, 再排除未知格. */
var fs = require("fs");
var path = require("path");
var rules = require("./rules");
var graph = require("./graph");

var cached = null;

function layoutsFile() {
  var packed = path.join(process.resourcesPath || "", "layouts.json");
  if (process.resourcesPath && fs.existsSync(packed)) return packed;
  return path.join(__dirname, "..", "..", "data", "layouts.json");
}

function loadLayouts() {
  if (cached) return cached;
  cached = JSON.parse(fs.readFileSync(layoutsFile(), "utf8"));
  cached.floors.push(require("./floor3.json"));
  cached.floors.sort((a,b) => a.floor - b.floor);
  return cached;
}

function cellChar(layout, c, r) {
  if (r < 0 || c < 0 || r >= layout.rows || c >= layout.cols) return ".";
  return layout.grid[r][c];
}

/* 节点类型以文字为主. 写了险路尽头就定成尽头, 颜色只在没字时辅助. */
function seenEnd(cell) {
  if (cell.text === "险路尽头") return true;
  if (cell.text && cell.text !== "未知的凶戾" && cell.text !== "未知的诡秘") return false;
  return cell.appearance === "end";
}

/* 文字已经写成作战类时, 不能落到地图尽头格. */
function seenCombat(cell) {
  return cell.text === "作战" || cell.text === "紧急作战" || cell.text === "险路恶敌";
}

function linkKey(a, b) {
  var left = a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? a : b;
  var right = left === a ? b : a;
  return left[0] + "," + left[1] + "-" + right[0] + "," + right[1];
}

function layoutLinkSet(layout) {
  var set = {};
  (layout.links || []).forEach(function (link) {
    set[linkKey(link[0], link[1])] = true;
  });
  return set;
}

/* 把截图格子挪到某张已有地图上. 落到空位或图外就否决.
   险路尽头的文字定尽头位置, 必须落在 E. 确认的通路方向要和图上一致.
   人物亮块不要当成出生点, 出生点只用地图上的 S.
   缺的格子按这张地图补回, 不另画一张. */
function bestAlign(layout, cells, links) {
  var chartLinks = layoutLinkSet(layout);
  var best = null;
  for (var ox = -3; ox <= 6; ox++) {
    for (var oy = -3; oy <= 4; oy++) {
      var placed = {};
      var extra = 0;
      var endHit = 0;
      cells.forEach(function (cell) {
        var c = cell.c + ox;
        var r = cell.r + oy;
        var ch = cellChar(layout, c, r);
        if (ch === ".") {
          extra += 1;
          return;
        }
        if (seenEnd(cell)) {
          if (ch !== "E") extra += 1;
          else endHit += 1;
        }
        if (seenCombat(cell) && ch === "E") extra += 1;
        placed[c + "," + r] = cell;
      });
      if (extra) continue;
      var missing = 0;
      for (var r = 0; r < layout.rows; r++) {
        for (var c = 0; c < layout.cols; c++) {
          if (layout.grid[r][c] === ".") continue;
          if (!placed[c + "," + r]) missing += 1;
        }
      }
      var linkHit = 0;
      var linkBad = 0;
      (links || []).forEach(function (link) {
        var a = [link.a[0] + ox, link.a[1] + oy];
        var b = [link.b[0] + ox, link.b[1] + oy];
        if (!placed[a[0] + "," + a[1]] || !placed[b[0] + "," + b[1]]) return;
        if (chartLinks[linkKey(a, b)]) linkHit += 1;
        else if (link.sure) linkBad += 1;
      });
      if (linkBad) continue;
      var shift = Math.abs(ox) + Math.abs(oy);
      var score = {
        missing: missing,
        shift: shift,
        placed: placed,
        linkHit: linkHit,
        endHit: endHit
      };
      if (!best || betterAlign(score, best)) best = score;
    }
  }
  return best;
}

/* 先看确认通路对上多少, 再看尽头落点, 最后看缺格和偏移. */
function betterAlign(a, b) {
  if (a.linkHit !== b.linkHit) return a.linkHit > b.linkHit;
  if (a.endHit !== b.endHit) return a.endHit > b.endHit;
  if (a.missing !== b.missing) return a.missing < b.missing;
  return a.shift < b.shift;
}

function sameAlign(a, b) {
  return a.linkHit === b.linkHit && a.endHit === b.endHit && a.missing === b.missing && a.shift === b.shift;
}

function chartCount(layout) {
  var total = 0;
  for (var r = 0; r < layout.rows; r++) {
    for (var c = 0; c < layout.cols; c++) {
      if (layout.grid[r][c] !== ".") total += 1;
    }
  }
  return total;
}

/* 截图里对上的点太少时, 不要把作战画面收成一张地图. */
function covered(layout, align) {
  if (!align) return false;
  var total = chartCount(layout);
  var present = total - align.missing;
  return present >= 6 && present * 2 >= total;
}

function pickLayout(floor, cells, links) {
  var data = loadLayouts();
  var floorData = null;
  data.floors.forEach(function (item) {
    if (item.floor === floor) floorData = item;
  });
  if (!floorData || !cells.length) return null;
  var winners = [];
  var best = null;
  floorData.layouts.forEach(function (layout) {
    var align = bestAlign(layout, cells, links);
    if (!covered(layout, align)) return;
    var score = {
      layout: layout,
      placed: align.placed,
      missing: align.missing,
      shift: align.shift,
      linkHit: align.linkHit,
      endHit: align.endHit
    };
    if (!best || betterAlign(score, best)) {
      best = score;
      winners = [score];
    } else if (sameAlign(score, best)) {
      winners.push(score);
    }
  });
  if (winners.length !== 1) return null;
  return winners[0];
}

// 全幅网格的坐标已固定。漏一格不能成为另一张较小地图的加分项。
function resolveGrid(scene) {
  const floor = loadLayouts().floors.find(item => item.floor === scene.floor);
  const third = scene.floor === 3;
  if (third && (scene.titleFloor || scene.padded) && scene.titleFloor !== 3) return null;
  let matches = [];
  for (const layout of floor.layouts) {
    if (layout.cols !== scene.cols || layout.rows !== scene.rows) continue;
    const placed = {};
    let conflict = false;
    for (const cell of scene.cells) {
      const ch = cellChar(layout, cell.c, cell.r);
      // 险路恶敌是固定锚点。人物可能已经移动，不拿它替代出生点。
      if (third && ((cell.text === "险路恶敌" && ch !== "X") ||
          (ch === "X" && cell.text && cell.text !== "险路恶敌") ||
          (ch === "S" && cell.text))) {
        conflict = true;
        break;
      }
      if (ch === "." || (seenEnd(cell) && ch !== "E") || (seenCombat(cell) && ch === "E")) {
        conflict = true;
        break;
      }
      placed[cell.c + "," + cell.r] = cell;
    }
    if (!conflict) matches.push({layout, placed});
  }
  // 部分布局有相同的尽头。若文字与起点或固定作战冲突两次以上，优先零冲突布局。
  if (matches.length > 1) {
    for (const item of matches) {
      item.conflicts = scene.cells.filter(cell => {
        if (!cell.text) return false;
        const ch = cellChar(item.layout,cell.c,cell.r);
        return ch === "S" || (ch === "P" && !["作战","未知的凶戾"].includes(cell.text));
      }).length;
    }
    if (matches.some(item => !item.conflicts)) matches = matches.filter(item => item.conflicts < 2);
  }
  let match = matches[0];
  if (!match) return null;
  if (matches.length > 1) {
    for (const item of matches) {
      const paths = layoutLinkSet(item.layout);
      item.votes = (scene.links || []).filter(l => l.sure && paths[linkKey(l.a,l.b)]).length;
    }
    matches.sort((a,b) => b.votes - a.votes);
    if (matches[0].votes - matches[1].votes < 2) return null;
    match = matches[0];
  }
  const coverage = Object.keys(match.placed).length / chartCount(match.layout);
  if (third) {
    const boss = scene.cells.some(c => c.text === "险路恶敌");
    const confirmed = scene.cells.filter(c => c.text).length;
    const paths = layoutLinkSet(match.layout);
    const links = (scene.links || []).filter(l => l.sure && paths[linkKey(l.a,l.b)]).length;
    const anchored = boss && confirmed >= 5;
    const titled = scene.titleFloor === 3 && confirmed >= 8 && coverage >= .70;
    const fullMap = coverage >= .90 && links >= 6;
    if (coverage < .60 || !(anchored || titled || fullMap)) return null;
  } else if (coverage < .75) return null;
  return match;
}

function findStart(layout) {
  for (var r = 0; r < layout.rows; r++) {
    for (var c = 0; c < layout.cols; c++) {
      if (layout.grid[r][c] === "S") return [c, r];
    }
  }
  return null;
}

function confirmedName(ch) {
  /* 出生点只认地图上的 S. 途中人物所在格即使发亮, 也不是第 0 步. */
  if (ch === "S") return "起点";
  /* 只有地图上的尽头格才定成尽头. 绿色未知不是尽头, 也不能当作战. */
  if (ch === "E") return "险路尽头";
  if (ch === "X") return "险路恶敌";
  if (ch === "P") return "作战";
  if (ch === "B") return "诡意行商";
  return "";
}

/* 游戏里已经揭开的图标. 只盖在地图上还没写死的格子. */
function revealedName(appearance) {
  if (appearance === "emergency-combat") return "紧急作战";
  if (appearance === "danger-path") return "险路小径";
  return "";
}

var ROMAN = { 1: "I", 2: "II", 3: "III", 4: "IV", 5: "V" };

function buildReport(scene, previous = null) {
  if (!scene.map) return { map: false, text: scene.text, wait: 2000, nodes: [] };
  if (scene.floor === 5) {
    return { map: true, text: "第" + scene.floor + "层暂不处理.", wait: 2000, nodes: [] };
  }
  if (scene.floor !== 1 && scene.floor !== 2 && scene.floor !== 3 && scene.floor !== 4) {
    var shape = (scene.cols || 0) + "x" + (scene.rows || 0);
    return { map: true, text: "网格 " + shape + " 对不上第1至4层.", wait: 2000, nodes: [] };
  }
  const picked = scene.gridStep ? resolveGrid(scene) :
    scene.floor === 3 ? null : pickLayout(scene.floor,scene.cells,scene.links);
  if (!picked) {
    return {
      map: true,
      text: scene.floor === 3 ? "第三层布局未确认，请露出顶部区域名、完整地图和险路恶敌。" : floorHead(scene) + "第" + scene.floor + "层，证据不足或存在冲突，请露出完整地图和尽头。",
      wait: 1000,
      floor: scene.floor,
      layoutId: "",
      cols: scene.cols,
      rows: scene.rows,
      links: [],
      nodes: []
    };
  }
  var layout = picked.layout;
  const prior = new Map(previous?.layoutId === layout.id
    ? previous.nodes.map(n => [n.c + "," + n.r, n]) : []);
  var start = findStart(layout);
  const translated = new Map(Object.entries(picked.placed).map(([key, cell]) =>
    [cell.c + "," + cell.r, key.split(",").map(Number)]));
  const observedLinks = new Set();
  for (const link of scene.links || []) {
    const a = translated.get(link.a.join());
    const b = translated.get(link.b.join());
    if (link.sure && a && b) observedLinks.add(linkKey(a,b));
  }
  var sure = layout.links.map(function (link) {
    return { a: link[0], b: link[1], fromLayout: true, observed: observedLinks.has(linkKey(...link)) };
  });
  var dist = start ? graph.distances(sure.map(function (link) {
    return [link.a, link.b];
  }), start) : {};
  const survey = graph.surveyDistances(layout, start);
  var seen = {};
  var slots = [];
  for (var r = 0; r < layout.rows; r++) {
    for (var c = 0; c < layout.cols; c++) {
      var ch = layout.grid[r][c];
      if (ch === ".") continue;
      var seenCell = picked.placed[c + "," + r];
      var textName = seenCell && seenCell.text ? seenCell.text : "";
      var category = textName === "未知的凶戾" || textName === "未知的诡秘";
      /* 类型以文字为主. 文字已经定过的外观盖掉颜色. */
      var appearance = seenCell ? seenCell.appearance : "";
      if (textName === "险路尽头") appearance = "end";
      else if (textName === "紧急作战") appearance = "emergency-combat";
      else if (textName === "险路小径") appearance = "danger-path";
      else if (textName === "作战" || textName === "险路恶敌") appearance = "purple-ferocity";
      else if (textName === "未知的凶戾") appearance = "purple-ferocity";
      else if (textName === "未知的诡秘") appearance = "unknown-mystery";
      /* 地图上的 S、P、B、E 已经写死. 文字只补还是 o 的格子, 不能把诡意行商改成未知. */
      var name = confirmedName(ch);
      if (!name && textName && !category) name = textName;
      var revealed = revealedName(appearance);
      /* 图标比对已经认出的事件, 优先于颜色分档. */
      if (!name && !category && seenCell && seenCell.icon) name = seenCell.icon;
      if (!name && revealed) name = revealed;
      /* 未观测与看见空环不同，不根据缺失信息排除事件。 */
      if (!name && ch === "o" && appearance === "clearing") name = "林间空地";
      var key = c + "," + r;
      const player = !!seenCell?.player;
      if (player && !name && !textName) name = "人物";
      let source = confirmedName(ch) ? "布局" : !seenCell ? "未观测" :
        textName && name ? "文字" : name && seenCell.icon ? "图标" :
        name ? "外观" : "候选";
      // 只记住直接读到的事件。走过后显示空地，但仍占用本局名额。
      const old = prior.get(key);
      let history = "";
      if (ch === "o" && old?.memory && source !== "文字" && (!category || old.readBy || old.history)) {
        if (name === "林间空地" || name === "人物" || old.history) {
          history = old.memory;
          if (old.history && !player) {
            name = "林间空地";
            source = "上次识别";
          }
        } else if (old.readBy || source !== "图标") {
          name = old.memory;
          source = "上次识别";
        }
      }
      const memory = history || (["文字","图标","上次识别"].includes(source) ? name : "");
      const counted = history || name;
      if (counted && !["起点","林间空地","人物"].includes(counted)) seen[counted] = (seen[counted] || 0) + 1;
      var steps = dist[key];
      slots.push({
        c: c,
        r: r,
        dc: start ? c - start[0] : null,
        dr: start ? r - start[1] : null,
        distance: steps == null ? null : steps,
        surveyDistance: survey[key],
        appearance: appearance,
        ch: ch,
        observed: !!seenCell,
        readBy: source === "上次识别" ? old.readBy : seenCell?.readBy,
        player, memory, history,
        source: source,
        label: name,
        groups: [],
        list: []
      });
    }
  }
  /* 人物离开出生点后, 脚下那一格不是作战图标. */
  if (!scene.gridStep && !slots.some(n => n.player) && scene.titleFloor == null) markPlayer(slots, seen);
  settle(scene.floor, slots, seen);
  var nodes = slots.map(function (slot) {
    var label = slot.label;
    if (!label) label = slot.groups.length ? "未知" : "类型未认出";
    if (scene.floor === 3 && !slot.observed && !slot.label) label = "未观测";
    return {
      c: slot.c,
      r: slot.r,
      dc: slot.dc,
      dr: slot.dr,
      distance: slot.distance,
      surveyDistance: slot.surveyDistance,
      ferocity: slot.appearance === "purple-ferocity",
      mystery: slot.appearance === "unknown-mystery" || (slot.ch === "o" && slot.appearance === "end"),
      label: label,
      observed: slot.observed,
      readBy: slot.readBy,
      player: slot.player,
      memory: slot.memory,
      history: slot.history,
      source: slot.source === "候选" && slot.label ? "规则推断" : slot.source,
      groups: slot.label ? [] : slot.groups,
      candidates: slot.label ? [] : slot.list
    };
  });
  const count = nodes.filter(n => n.observed).length;
  var text = "第" + scene.floor + "层 · " + layout.id + "  已观测 " + count + "/" + nodes.length + " 个节点";
  return {
    map: true,
    text: text,
    wait: 1000,
    floor: scene.floor,
    layoutId: layout.id,
    cols: layout.cols,
    rows: layout.rows,
    links: sure,
    seen: seen,
    forecast: rules.forecast(scene.floor,nodes,seen),
    nodes: nodes
  };
}

/* 出生点已经空了, 且旁边只剩一格没有作战色: 那是人物脚下, 不要写成作战. */
function markPlayer(slots, seen) {
  var birth = null;
  slots.forEach(function (slot) {
    if (slot.ch === "S") birth = slot;
  });
  if (!birth || birth.appearance === "start") return;
  var stood = [];
  slots.forEach(function (slot) {
    if (slot.ch !== "P" || slot.label !== "作战") return;
    if (Math.abs(slot.c - birth.c) + Math.abs(slot.r - birth.r) !== 1) return;
    if (slot.appearance === "purple-ferocity" || slot.appearance === "emergency-combat") return;
    stood.push(slot);
  });
  if (stood.length !== 1) return;
  stood[0].label = "人物";
  stood[0].groups = [];
  stood[0].list = [];
  if (seen["作战"]) seen["作战"] -= 1;
  if (!seen["作战"]) delete seen["作战"];
}

function besideShop(slots, slot) {
  return slots.some(function (other) {
    if (other === slot || other.label !== "诡意行商") return false;
    return Math.abs(other.c - slot.c) + Math.abs(other.r - slot.r) === 1;
  });
}

/* 先按距离和上限列候选. 只剩一种就定死. 下限还差的个数如果刚好等于还能是它的格子数, 这些格也定死. */
function settle(floor, slots, seen) {
  var guard = 0;
  while (guard < 12) {
    guard += 1;
    var open = [];
    slots.forEach(function (slot) {
      if (slot.label || (floor === 3 && !slot.observed)) return;
      slot.groups = unknownGroups(floor, slot.distance, seen, slot.appearance, slot.ch, slot.surveyDistance);
      slot.list = [];
      slot.groups.forEach(function (group) {
        group.list.forEach(function (name) {
          if (slot.list.indexOf(name) < 0) slot.list.push(name);
        });
      });
      /* 诡意行商不会紧挨着另一家诡意行商. */
      if (besideShop(slots, slot)) {
        slot.list = slot.list.filter(function (name) { return name !== "诡意行商"; });
        slot.groups.forEach(function (group) {
          group.list = group.list.filter(function (name) { return name !== "诡意行商"; });
        });
        slot.groups = slot.groups.filter(function (group) { return group.list.length; });
      }
      open.push(slot);
    });
    // 第三层保留未知状态，单候选也只提供估计，不写成已探索事件。
    if (floor === 3) return;
    var changed = false;
    Object.keys(rules.LEAST).forEach(function (name) {
      var least = rules.LEAST[name][floor];
      if (!least) return;
      var need = least - (seen[name] || 0);
      if (need <= 0) return;
      var possible = open.filter(function (slot) { return slot.list.indexOf(name) >= 0; });
      if (possible.length !== need) return;
      possible.forEach(function (slot) { changed = lockSlot(slot, name, seen) || changed; });
    });
    var claimed = {};
    open.forEach(function (slot) {
      if (slot.label || slot.list.length !== 1) return;
      var name = slot.list[0];
      if (claimed[name]) return;
      var alone = open.filter(function (other) {
        return !other.label && other.list.length === 1 && other.list[0] === name;
      });
      var room = (rules.LIMIT[name][floor] || 0) - (seen[name] || 0);
      if (alone.length < 1 || alone.length > room) return;
      claimed[name] = true;
      alone.forEach(function (other) { changed = lockSlot(other, name, seen) || changed; });
    });
    if (!changed) break;
  }
}

function lockSlot(slot, name, seen) {
  if (slot.label || !slot.observed) return false;
  slot.label = name;
  slot.groups = [];
  slot.list = [];
  seen[name] = (seen[name] || 0) + 1;
  return true;
}

function floorHead(scene) {
  var roman = ROMAN[scene.floorMark];
  return roman ? "顶部 " + roman + ". " : "";
}

/* 认不出图标时, 凶戾和诡秘分开列. 不合成百分比.
   紫色未知只有作战. 绿色未知没有作战. */
function unknownGroups(floor, distance, seen, appearance, ch, surveyDistance) {
  var wantPurple = appearance === "purple-ferocity";
  var wantMystery = appearance === "unknown-mystery";
  /* 绿色被看成尽头色, 但这一格不是地图上的尽头: 仍按诡秘, 不放作战. */
  if (appearance === "end" && ch !== "E") wantMystery = true;
  /* 人物挡住格子时看不清颜色, 不当成出生点, 仍按未知排除. */
  if ((!appearance || appearance === "start") && ch === "o") {
    wantPurple = true;
    wantMystery = true;
  }
  var groups = [];
  if (wantPurple) {
    var combat = rules.candidates({
      floor: floor,
      distance: distance,
      appearance: "purple-ferocity",
      seen: seen
    });
    if (combat.list.length) groups.push({ name: "凶戾", list: combat.list });
  }
  if (wantMystery) {
    var secret = rules.candidates({
      floor: floor,
      distance: surveyDistance,
      appearance: "unknown-mystery",
      seen: seen
    });
    if (secret.list.length) groups.push({ name: "诡秘", list: secret.list });
  }
  return groups;
}

/* 已经认出的事件, 不要被下一帧的空环盖掉. */
function keepKnown(previous, next) {
  if (!previous || !next || previous.layoutId !== next.layoutId) return next;
  var old = {};
  (previous.nodes || []).forEach(function (node) {
    old[node.c + "," + node.r] = node;
  });
  (next.nodes || []).forEach(function (node) {
    var was = old[node.c + "," + node.r];
    if (!was || node.label !== "林间空地") return;
    if (!was.label || was.label === "林间空地" || was.label === "未知" || was.label === "人物") return;
    node.label = was.label;
    node.groups = [];
    node.candidates = [];
  });
  return next;
}

module.exports = { loadLayouts, buildReport: buildReport, keepKnown: keepKnown };
