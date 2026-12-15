/* 读图标下面的白字. 对上已知事件就用文字, 读不出再交给图标和颜色. */
var fs = require("fs");
var os = require("os");
var path = require("path");
var child = require("child_process");

var NAMES = [
  "紧急作战", "险路小径", "险路尽头", "险路恶敌", "诡意行商", "秘境行商",
  "安全的角落", "不期而遇", "得偿所愿", "失与得", "先行一步", "误入奇境",
  "狭路相逢", "应急助力", "曲折密道", "羽瞰点", "命运所指", "未知的凶戾",
  "未知的诡秘", "“居民”据点", "作战"
];

var APPEARANCE = {
  "作战": "purple-ferocity",
  "紧急作战": "emergency-combat",
  "险路恶敌": "purple-ferocity",
  "“居民”据点": "purple-ferocity",
  "未知的凶戾": "purple-ferocity",
  "险路小径": "danger-path",
  "险路尽头": "end",
  "未知的诡秘": "unknown-mystery"
};

/* 小字常被认错的形近字, 只用于比对, 不直接当结果. */
var ALIKE = {
  "耸": "险",
  "陰": "险",
  "谘": "险",
  "諮": "险",
  "哈": "险",
  "琶": "急",
  "河": "知",
  "夫": "未",
  "耒": "未",
  "轻": "径"
};

function appearanceOf(name) {
  return APPEARANCE[name] || "unknown-mystery";
}

/* 每层顶部的区域名. 只在这一层出现, 用来定层数. */
var TITLE = [
  [1, "玻利瓦尔肤层"],
  [2, "甜美的伤口"],
  [3, "血色空脉"],
  [4, "受害者腐殖"],
  [5, "卡德霍之颅"]
];

var TITLE_ALIKE = {
  "軎": "害",
  "膚": "肤",
  "傷": "伤",
  "脈": "脉",
  "顱": "颅"
};

function foldTitle(text) {
  var out = "";
  for (var i = 0; i < text.length; i++) out += TITLE_ALIKE[text.charAt(i)] || text.charAt(i);
  return out;
}

/* 顶部区域名对上就返回层数. 最多允许错一个字. 对不上返回 0. */
function pickFloor(raw) {
  var text = foldTitle(String(raw || "").replace(/\s/g, ""));
  if (text.length < 3) return 0;
  var best = null;
  var tie = false;
  TITLE.forEach(function (item) {
    var name = item[1];
    var hit = subsequence(text, name);
    if (hit < name.length - 1 || hit / name.length < 0.75) return;
    var rank = hit * 10 + name.length;
    if (!best || rank > best.rank) {
      best = { floor: item[0], rank: rank };
      tie = false;
    } else if (rank === best.rank && item[0] !== best.floor) {
      tie = true;
    }
  });
  if (!best || tie) return 0;
  return best.floor;
}

/* 区域名在画面上半部. 同一行的字拼起来再对名称. */
function floorFromWords(words, height) {
  var top = [];
  words.forEach(function (word) {
    if (word.y < height * 0.42) top.push(word);
  });
  var found = 0;
  clusters(top).forEach(function (line) {
    var floor = pickFloor(line.text);
    if (!floor) return;
    if (found && found !== floor) found = -1;
    else found = floor;
  });
  return found > 0 ? found : 0;
}

function normalize(text) {
  var out = "";
  for (var i = 0; i < text.length; i++) out += ALIKE[text.charAt(i)] || text.charAt(i);
  return out;
}

function subsequence(text, name) {
  var from = 0;
  var hit = 0;
  for (var i = 0; i < name.length; i++) {
    var at = text.indexOf(name.charAt(i), from);
    if (at < 0) continue;
    hit += 1;
    from = at + 1;
  }
  return hit;
}

function uniqueSuffix(name) {
  if (name.length < 4) return "";
  var tail = name.slice(-2);
  var count = 0;
  NAMES.forEach(function (other) {
    if (other.slice(-2) === tail) count += 1;
  });
  return count === 1 ? tail : "";
}

/* 整句对上, 或大部分字按顺序对上, 才收下. 短名必须整段都在. */
function pickName(raw) {
  var text = String(raw || "").replace(/\s/g, "");
  if (text.length < 2) return "";
  var forms = [text];
  var folded = normalize(text);
  if (folded !== text) forms.push(folded);
  var best = null;
  var tie = false;
  forms.forEach(function (form) {
    NAMES.forEach(function (name) {
      var hit = subsequence(form, name);
      if (hit < 2) return;
      if (name.length <= 2 && hit < name.length) return;
      var tail = uniqueSuffix(name);
      var suffix = tail && form.indexOf(tail) >= 0 && hit >= name.length - 1;
      if (name.length > 2 && hit / name.length < 0.75 && !suffix) return;
      var rank = hit * 10 + name.length;
      if (!best || rank > best.rank) {
        best = { name: name, rank: rank };
        tie = false;
      } else if (rank === best.rank && name !== best.name) {
        tie = true;
      }
    });
  });
  if (!best || tie) return "";
  return best.name;
}

function clusters(words) {
  var groups = [];
  words.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (word) {
    var joined = null;
    groups.forEach(function (group) {
      if (joined) return;
      var cy = 0;
      group.forEach(function (item) { cy += item.y; });
      cy /= group.length;
      if (Math.abs(word.y - cy) > 10) return;
      var close = group.some(function (item) {
        var gap = word.x - (item.x + item.w);
        if (gap < 0) gap = item.x - (word.x + word.w);
        return gap < 16;
      });
      if (close) joined = group;
    });
    if (joined) joined.push(word);
    else groups.push([word]);
  });
  return groups.map(function (group) {
    group.sort(function (a, b) { return a.x - b.x; });
    var right = group[group.length - 1];
    return {
      text: group.map(function (item) { return item.text; }).join(""),
      x: (group[0].x + right.x + right.w) / 2,
      y: group[0].y
    };
  });
}

function gapOf(cells) {
  var gaps = [];
  cells.forEach(function (cell, index) {
    var best = Infinity;
    cells.forEach(function (other, otherIndex) {
      if (index === otherIndex) return;
      var dist = Math.hypot(cell.x - other.x, cell.y - other.y);
      if (dist < best) best = dist;
    });
    if (best < Infinity) gaps.push(best);
  });
  gaps.sort(function (a, b) { return a - b; });
  return gaps.length ? gaps[Math.floor(gaps.length / 2)] : 40;
}

function writeBmp(file, bgra, width, height) {
  var header = 54;
  var stride = width * 4;
  var buf = Buffer.alloc(header + stride * height);
  buf.write("BM", 0);
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(header, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(32, 28);
  for (var y = 0; y < height; y++) {
    var src = (height - 1 - y) * stride;
    bgra.copy(buf, header + y * stride, src, src + stride);
  }
  fs.writeFileSync(file, buf);
}

function scriptFile() {
  var dest = path.join(os.tmpdir(), "end-route-ocr.ps1");
  var src = path.join(__dirname, "ocr.ps1");
  var body = fs.readFileSync(src);
  if (!fs.existsSync(dest) || fs.statSync(dest).size !== body.length) fs.writeFileSync(dest, body);
  return dest;
}

function readFile(imagePath) {
  var run = child.spawnSync("powershell.exe", [
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    scriptFile(),
    imagePath
  ], { encoding: "utf8", timeout: 8000, windowsHide: true });
  if (run.error || run.status) return [];
  var words = [];
  String(run.stdout || "").split(/\r?\n/).forEach(function (line) {
    if (line.indexOf("WORD|") !== 0) return;
    var part = line.split("|");
    if (part.length < 6 || !part[1]) return;
    words.push({
      text: part[1],
      x: parseFloat(part[2]) || 0,
      y: parseFloat(part[3]) || 0,
      w: parseFloat(part[4]) || 0,
      h: parseFloat(part[5]) || 0
    });
  });
  return words;
}

/* 把读到的词贴回最近的节点. 对不上的词丢掉. 上半部的区域名用来定层数. */
function apply(bgra, width, height, cells) {
  if (!cells || cells.length < 6 || width < 500) return 0;
  var file = path.join(os.tmpdir(), "end-route-frame.bmp");
  try {
    writeBmp(file, bgra, width, height);
    var raw = readFile(file);
    var titled = floorFromWords(raw, height);
    var found = clusters(raw);
    var gap = gapOf(cells);
    var used = {};
    cells.forEach(function (cell) {
      var best = null;
      var bestDist = Infinity;
      found.forEach(function (word, index) {
        if (used[index]) return;
        var name = pickName(word.text);
        if (!name) return;
        var dx = Math.abs(word.x - cell.x);
        var dy = word.y - cell.y;
        if (dx > gap * 0.5 || dy < -gap * 0.35 || dy > gap * 0.65) return;
        var dist = dx + Math.abs(dy);
        if (dist < bestDist) {
          bestDist = dist;
          best = { index: index, name: name };
        }
      });
      if (!best) return;
      used[best.index] = true;
      cell.text = best.name;
      cell.appearance = appearanceOf(best.name);
    });
    return titled;
  } catch (err) {
    return 0;
  }
}

module.exports = {
  pickName: pickName,
  pickFloor: pickFloor,
  clusters: clusters,
  appearanceOf: appearanceOf,
  apply: apply,
  readFile: readFile
};
