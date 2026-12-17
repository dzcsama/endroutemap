/* 读图标下面的白字. 对上已知事件就用文字, 读不出再交给图标和颜色. */
var fs = require("fs");
var os = require("os");
var path = require("path");
var child = require("child_process");

var NAMES = [
  "紧急作战",
  "险路小径",
  "险路尽头",
  "险路恶敌",
  "诡意行商",
  "秘境行商",
  "安全的角落",
  "不期而遇",
  "得偿所愿",
  "失与得",
  "先行一步",
  "误入奇境",
  "狭路相逢",
  "应急助力",
  "曲折密道",
  "羽瞰点",
  "命运所指",
  "未知的凶戾",
  "未知的诡秘",
  "“居民”据点",
  "作战",
];

var APPEARANCE = {
  作战: "purple-ferocity",
  紧急作战: "emergency-combat",
  险路恶敌: "purple-ferocity",
  "“居民”据点": "purple-ferocity",
  未知的凶戾: "purple-ferocity",
  险路小径: "danger-path",
  险路尽头: "end",
  未知的诡秘: "unknown-mystery",
};

/* 小字常被认错的形近字, 只用于比对, 不直接当结果. */
var ALIKE = {
  耸: "险",
  陰: "险",
  谘: "险",
  諮: "险",
  哈: "险",
  琶: "急",
  河: "知",
  夫: "未",
  耒: "未",
  轻: "径",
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
  [5, "卡德霍之颅"],
];

var TITLE_ALIKE = {
  軎: "害",
  膚: "肤",
  傷: "伤",
  脈: "脉",
  顱: "颅",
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
  words
    .slice()
    .sort(function (a, b) {
      return a.y - b.y || a.x - b.x;
    })
    .forEach(function (word) {
      var joined = null;
      groups.forEach(function (group) {
        if (joined) return;
        var cy = 0;
        group.forEach(function (item) {
          cy += item.y;
        });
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
    group.sort(function (a, b) {
      return a.x - b.x;
    });
    var right = group[group.length - 1];
    return {
      text: group
        .map(function (item) {
          return item.text;
        })
        .join(""),
      x: (group[0].x + right.x + right.w) / 2,
      y: group[0].y,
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
  gaps.sort(function (a, b) {
    return a - b;
  });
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

// 每块只包含一个标签，用固定行号绑定节点。未识别的标签不会错配给相邻格。
function sheet(patches) {
  const width = 400,
    height = 80 * (patches.length + 1);
  const pixels = Buffer.alloc(width * height * 4, 255);
  patches.forEach(({ crop }, index) => {
    const { bw, bh, left, top, w, ink } = crop;
    const scale = Math.min(350 / bw, 46 / bh);
    const ox = Math.floor((width - bw * scale) / 2),
      oy = 80 * (index + 1) + Math.floor((80 - bh * scale) / 2);
    let peak = 1;
    for (let y = 0; y < bh; y++)
      for (let x = 0; x < bw; x++) peak = Math.max(peak, ink[(top + y) * w + left + x]);
    for (let y = 0; y < bh * scale; y++)
      for (let x = 0; x < bw * scale; x++) {
        const p = 4 * ((oy + y) * width + ox + x);
        const v = ink[(top + Math.floor(y / scale)) * w + left + Math.floor(x / scale)];
        pixels[p] = pixels[p + 1] = pixels[p + 2] = 255 - Math.round((255 * v) / peak);
      }
  });
  return { pixels, width, height };
}

function readFile(script, imagePath) {
  return new Promise((resolve) => {
    child.execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, imagePath],
      { encoding: "utf8", timeout: 5000, windowsHide: true },
      (err, stdout) => {
        if (err) return resolve([]);
        const words = [];
        for (const line of stdout.split(/\r?\n/)) {
          const [tag, text, x, y, w, h] = line.split("|");
          if (tag !== "WORD" || !text) continue;
          const box = [x, y, w, h].map((v) => Number(v?.replace(",", ".")));
          if (box.every(Number.isFinite)) words.push({ text, x: box[0], y: box[1], w: box[2], h: box[3] });
        }
        resolve(words);
      },
    );
  });
}

function readRows(patches, words) {
  for (const [i, p] of patches.entries()) {
    const line = words.filter((w) => Math.floor((w.y + w.h / 2) / 80) === i + 1).sort((a, b) => a.x - b.x);
    const raw = line
      .map((w) => w.text)
      .join("")
      .replace(/\s/g, "");
    if (p.heading) {
      p.result = pickFloor(raw);
      continue;
    }
    const name = pickName(raw);
    if (!name || (name === "作战" && raw !== "作战")) continue;
    if (name.length > 2 && Math.abs(name.length - raw.length) > 1) continue;
    setText(p.cell, name, "系统文字");
  }
}

async function supplement(patches) {
  if (process.platform !== "win32" || !patches.length) return;
  let tmp;
  try {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "end-route-"));
    const script = path.join(tmp, "ocr.ps1"),
      image = path.join(tmp, "labels.bmp");
    fs.writeFileSync(script, fs.readFileSync(path.join(__dirname, "ocr.ps1")));
    const { pixels, width, height } = sheet(patches);
    writeBmp(image, pixels, width, height);
    readRows(patches, await readFile(script, image));
  } catch {
    // 缺少语言包时继续使用本地字形和图标。
  } finally {
    if (tmp) fs.rm(tmp, { recursive: true, force: true, maxRetries: 2 }, () => {});
  }
}

const labels = require("./labels");
const player = require("./player");
function setText(cell, text, method) {
  cell.text = text;
  cell.readBy = method;
  cell.appearance = appearanceOf(text);
  cell.icon = "";
}

// 在原图上寻找小空环。中心亮点、黑色内圈和外侧光晕必须同时存在。
function hasRing({ pixels, width, height }, x, y, gap) {
  if (gap < 55 || x < gap * 0.2 || y < gap * 0.2 || x >= width - gap * 0.2 || y >= height - gap * 0.2)
    return false;
  const value = (i, j) => pixels[4 * (Math.round(j) * width + Math.round(i)) + 1];
  const reach = Math.ceil(gap * 0.055);
  for (let j = Math.round(y) - reach; j <= y + reach; j++)
    for (let i = Math.round(x) - reach; i <= x + reach; i++) {
      const center = value(i, j);
      if (center < 62) continue;
      let votes = 0;
      for (let n = 0; n < 16; n++) {
        const angle = (n * Math.PI) / 8,
          dx = Math.cos(angle) * gap,
          dy = Math.sin(angle) * gap;
        const sample = (r) => value(i + dx * r, j + dy * r);
        const dark = Math.min(sample(0.042), sample(0.052), sample(0.061));
        const glow = Math.max(sample(0.066), sample(0.075), sample(0.084));
        if (dark < 55 && center - dark > 30 && glow - dark > 32) votes++;
      }
      if (votes >= 9) return true;
    }
  return false;
}

async function apply(scene, frame, previewWidth, previewHeight) {
  const sx = frame.width / previewWidth,
    sy = frame.height / previewHeight;
  const { cells, cols, rows } = scene;
  const step = scene.gridStep || gapOf(cells);
  const gap = step * sx;
  // 局部检测器可能把格心吸到人物或图标的亮边，用各行列的中位偏移复位。
  function origin(axis, index) {
    const offsets = cells.map((p) => p[axis] - step * p[index]).sort((a, b) => a - b);
    return offsets[Math.floor(offsets.length / 2)];
  }
  const x0 = origin("x", "c"),
    y0 = origin("y", "r");
  const aligned = cells.filter(
    (p) => Math.hypot(p.x - x0 - step * p.c, p.y - y0 - step * p.r) < step * 0.15,
  ).length;
  const regular = scene.gridStep || (aligned >= 6 && aligned >= cells.length * 0.8);
  const positions = cells.map((cell) => {
    const x = regular && !scene.gridStep ? x0 + step * cell.c : cell.x;
    const y = regular && !scene.gridStep ? y0 + step * cell.r : cell.y;
    return { cell, x: x * sx, y: y * sy };
  });
  // 人物可能盖住空环。用拟合网格补查漏格，还需人物、文字或空环证据才算观测。
  const extra = [];
  if (regular) {
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (cells.some((p) => p.c === c && p.r === r)) continue;
        const x = x0 + c * step,
          y = y0 + r * step;
        const cell = { c, r, x, y, appearance: "" };
        extra.push(cell);
        positions.push({ cell, x: x * sx, y: y * sy });
      }
  }
  const actor = player.locate(frame, positions, gap);
  if (actor) actor.cell.player = true;
  const titles = TITLE.map(([, name]) => name);
  const heading = labels.heading(frame, titles);
  const patches = [];
  const top = { heading: true };
  if (!heading) {
    top.crop = labels.region(frame, frame.width * 0.5, 0, frame.height * 0.2, true, 130);
    if (top.crop) patches.push(top);
  }
  for (const { cell, x, y } of positions) {
    let { text, crop } = labels.recognize(frame, x, y, gap, NAMES);
    if (scene.floor === 3 && !text && cell.appearance !== "clearing") {
      // 亮边和恶敌特效可能与字行粘连。下移裁切起点，第二轮只接受恶敌全名。
      text = labels.recognize(frame, x, y + gap * 0.038, gap, NAMES).text;
      if (!text && labels.recognize(frame, x, y + gap * 0.205, gap, NAMES).text === "险路恶敌")
        text = "险路恶敌";
    }
    if (text) setText(cell, text, "本地字形");
    else if (crop && !extra.includes(cell)) patches.push({ cell, crop });
  }
  await supplement(patches);
  for (const c of extra) {
    if (c.text || c.player) scene.cells.push(c);
    else if (scene.floor === 3 && hasRing(frame, c.x * sx, c.y * sy, gap)) {
      c.appearance = "clearing";
      scene.cells.push(c);
    }
  }
  scene.titleFloor = pickFloor(heading) || top.result || 0;
  // 底栏弱文字偶尔撑出第四行。只有第一层标题和实际 5×3 占位一致才收回空行。
  if (
    scene.titleFloor === 1 &&
    scene.floor === 2 &&
    scene.gridStep &&
    rows === 4 &&
    cols === 5 &&
    cells.every((p) => p.r < 3) &&
    cells.some((p) => p.r === 2)
  ) {
    scene.rows = 3;
    scene.floor = 1;
  }
  if (scene.titleFloor && scene.floor !== scene.titleFloor) {
    scene.map = false;
    scene.text = "顶部区域名与地图结构不符。";
  }
}
module.exports = { NAMES, TITLE, pickName, pickFloor, clusters, appearanceOf, apply, readRows };
