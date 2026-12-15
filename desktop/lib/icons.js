/* 节点中心常落在文字上. 先在上方找有颜色的图标, 再和 desktop/icons 比对. 对不上就只用这块颜色. */
var fs = require("fs");
var path = require("path");
var zlib = require("zlib");

var GRID = 12;

var FILES = {
  "combat.png": { appearance: "purple-ferocity", label: "作战" },
  "emergency-combat.png": { appearance: "emergency-combat", label: "紧急作战" },
  "danger-path.png": { appearance: "danger-path", label: "险路小径" },
  "danger-end.png": { appearance: "end", label: "险路尽头" },
  "danger-enemy.png": { appearance: "purple-ferocity", label: "险路恶敌" },
  "rogue-trader.png": { appearance: "unknown-mystery", label: "诡意行商" },
  "secret-trader.png": { appearance: "unknown-mystery", label: "秘境行商" },
  "safe-corner.png": { appearance: "unknown-mystery", label: "安全的角落" },
  "encounter.png": { appearance: "unknown-mystery", label: "不期而遇" },
  "wish.png": { appearance: "unknown-mystery", label: "得偿所愿" },
  "gain-loss.png": { appearance: "unknown-mystery", label: "失与得" },
  "first-step.png": { appearance: "unknown-mystery", label: "先行一步" },
  "wrong-turn.png": { appearance: "unknown-mystery", label: "误入奇境" },
  "narrow-meet.png": { appearance: "unknown-mystery", label: "狭路相逢" },
  "emergency-aid.png": { appearance: "unknown-mystery", label: "应急助力" },
  "winding-path.png": { appearance: "unknown-mystery", label: "曲折密道" },
  "overlook.png": { appearance: "unknown-mystery", label: "羽瞰点" },
  "settlement.png": { appearance: "purple-ferocity", label: "“居民”据点" },
  "fate-choice.png": { appearance: "unknown-mystery", label: "命运所指" },
  "unknown-ferocity.png": { appearance: "purple-ferocity", label: "" },
  "unknown-mystery.png": { appearance: "unknown-mystery", label: "" }
};

var cached = null;

function paeth(a, b, c) {
  var p = a + b - c;
  var pa = Math.abs(p - a);
  var pb = Math.abs(p - b);
  var pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buf) {
  var off = 8;
  var width = 0;
  var height = 0;
  var colorType = 6;
  var parts = [];
  while (off + 8 <= buf.length) {
    var len = buf.readUInt32BE(off);
    var type = buf.toString("ascii", off + 4, off + 8);
    var data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === "IDAT") {
      parts.push(data);
    } else if (type === "IEND") {
      break;
    }
    off += 12 + len;
  }
  var bpp = colorType === 6 ? 4 : 3;
  var inflated = zlib.inflateSync(Buffer.concat(parts));
  var stride = width * bpp;
  var rgba = Buffer.alloc(width * height * 4);
  var prev = Buffer.alloc(stride);
  var pos = 0;
  for (var y = 0; y < height; y++) {
    var filter = inflated[pos];
    pos += 1;
    var cur = Buffer.alloc(stride);
    for (var x = 0; x < stride; x++) {
      var left = x >= bpp ? cur[x - bpp] : 0;
      var up = prev[x];
      var ul = x >= bpp ? prev[x - bpp] : 0;
      var value = inflated[pos + x];
      if (filter === 1) value = (value + left) & 255;
      else if (filter === 2) value = (value + up) & 255;
      else if (filter === 3) value = (value + ((left + up) >> 1)) & 255;
      else if (filter === 4) value = (value + paeth(left, up, ul)) & 255;
      cur[x] = value;
    }
    pos += stride;
    for (var px = 0; px < width; px++) {
      var src = px * bpp;
      var dst = (y * width + px) * 4;
      rgba[dst] = cur[src];
      rgba[dst + 1] = cur[src + 1];
      rgba[dst + 2] = cur[src + 2];
      rgba[dst + 3] = bpp === 4 ? cur[src + 3] : 255;
    }
    prev = cur;
  }
  return { width: width, height: height, rgba: rgba };
}

var KIND_APPEARANCE = {
  gold: "danger-path",
  red: "emergency-combat",
  purple: "purple-ferocity",
  teal: "unknown-mystery",
  green: "end"
};

/* 金、红、紫、青、绿. 分档用画面里的圆标, 不用被文字拉白的色块均值. */
function kindOf(r, g, b) {
  if (b < 120 && r > 90 && g > 70 && r > b + 20 && g > b + 8 && r < g + 80) return "gold";
  if (r > 100 && r > g + 12 && r > b + 25 && g < 180) return "red";
  if (r > 40 && b > 40 && r > g + 6 && b > g + 6 && Math.abs(r - b) < 80) return "purple";
  if (g > 50 && b > 45 && g > r + 8 && b > r + 4 && Math.abs(g - b) < 50) return "teal";
  if (g > r + 4 && g > b + 8 && g > 50) return "green";
  return "";
}

function sampleDisk(bgra, width, height, cx, cy, side) {
  var x0 = Math.round(cx - side * 0.28);
  var x1 = Math.round(cx + side * 0.28);
  var y0 = Math.round(cy - side * 0.28);
  var y1 = Math.round(cy + side * 0.28);
  var r = 0;
  var g = 0;
  var b = 0;
  var n = 0;
  var sum = 0;
  var sum2 = 0;
  for (var y = y0; y <= y1; y++) {
    for (var x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      var p = (y * width + x) * 4;
      var pr = bgra[p + 2];
      var pg = bgra[p + 1];
      var pb = bgra[p];
      r += pr;
      g += pg;
      b += pb;
      n += 1;
      var light = pr > pg ? pr : pg;
      if (pb > light) light = pb;
      sum += light;
      sum2 += light * light;
    }
  }
  if (!n) return null;
  r /= n;
  g /= n;
  b /= n;
  var mid = (r + g + b) / 3;
  var mag = Math.sqrt((r - mid) * (r - mid) + (g - mid) * (g - mid) + (b - mid) * (b - mid));
  var mean = sum / n;
  return { x: cx, y: cy, r: r, g: g, b: b, mag: mag, variance: sum2 / n - mean * mean };
}

/* 文字在图标下面, 所以往上找最有颜色的一块. 范围不超过半格, 避免吃到旁边的图标. */
function findDisk(bgra, width, height, node, gap) {
  var side = gap ? Math.max(18, Math.min(gap * 0.5, 56)) : 32;
  var reachX = gap ? Math.min(gap * 0.28, 22) : 12;
  var reachY = gap ? Math.min(gap * 0.55, 48) : 28;
  var best = null;
  for (var dy = -Math.round(reachY); dy <= Math.round(side * 0.2); dy += 3) {
    for (var dx = -Math.round(reachX); dx <= Math.round(reachX); dx += 3) {
      var disk = sampleDisk(bgra, width, height, node.x + dx, node.y + dy, side);
      if (!disk) continue;
      disk.side = side;
      if (!best || disk.mag > best.mag) best = disk;
    }
  }
  return best;
}

function vectorOf(rgba, width, height, alpha) {
  var values = [];
  var x0 = Math.floor(width * 0.32);
  var x1 = Math.floor(width * 0.68);
  var y0 = Math.floor(height * 0.32);
  var y1 = Math.floor(height * 0.68);
  for (var gy = 0; gy < GRID; gy++) {
    for (var gx = 0; gx < GRID; gx++) {
      var xa = x0 + Math.floor((x1 - x0) * gx / GRID);
      var xb = Math.max(xa + 1, x0 + Math.floor((x1 - x0) * (gx + 1) / GRID));
      var ya = y0 + Math.floor((y1 - y0) * gy / GRID);
      var yb = Math.max(ya + 1, y0 + Math.floor((y1 - y0) * (gy + 1) / GRID));
      var sr = 0;
      var sg = 0;
      var sb = 0;
      var n = 0;
      for (var y = ya; y < yb && y < height; y++) {
        for (var x = xa; x < xb && x < width; x++) {
          var p = (y * width + x) * 4;
          if (alpha && rgba[p + 3] < 40) continue;
          sr += rgba[p];
          sg += rgba[p + 1];
          sb += rgba[p + 2];
          n += 1;
        }
      }
      values.push(n ? sr / n : 0, n ? sg / n : 0, n ? sb / n : 0);
    }
  }
  var mean = 0;
  values.forEach(function (value) { mean += value; });
  mean /= values.length;
  var scale = 0;
  var shifted = values.map(function (value) {
    var delta = value - mean;
    scale += delta * delta;
    return delta;
  });
  scale = Math.sqrt(scale) || 1;
  return shifted.map(function (value) { return value / scale; });
}

function loadTemplates() {
  if (cached) return cached;
  var dir = path.join(__dirname, "..", "icons");
  cached = Object.keys(FILES).map(function (file) {
    var decoded = decodePng(fs.readFileSync(path.join(dir, file)));
    var x0 = Math.floor(decoded.width * 0.3);
    var x1 = Math.floor(decoded.width * 0.7);
    var y0 = Math.floor(decoded.height * 0.3);
    var y1 = Math.floor(decoded.height * 0.7);
    var r = 0;
    var g = 0;
    var b = 0;
    var n = 0;
    for (var y = y0; y < y1; y++) {
      for (var x = x0; x < x1; x++) {
        var p = (y * decoded.width + x) * 4;
        if (decoded.rgba[p + 3] < 40) continue;
        r += decoded.rgba[p];
        g += decoded.rgba[p + 1];
        b += decoded.rgba[p + 2];
        n += 1;
      }
    }
    return {
      appearance: FILES[file].appearance,
      label: FILES[file].label,
      kind: n ? kindOf(r / n, g / n, b / n) : "",
      vector: vectorOf(decoded.rgba, decoded.width, decoded.height, true)
    };
  });
  return cached;
}

function frameAt(bgra, width, height, cx, cy, side) {
  var span = Math.max(GRID, Math.round(side));
  var rgba = Buffer.alloc(span * span * 4);
  for (var y = 0; y < span; y++) {
    for (var x = 0; x < span; x++) {
      var ix = Math.round(cx - side / 2 + x);
      var iy = Math.round(cy - side / 2 + y);
      var dst = (y * span + x) * 4;
      if (ix < 0 || iy < 0 || ix >= width || iy >= height) continue;
      var p = (iy * width + ix) * 4;
      rgba[dst] = bgra[p + 2];
      rgba[dst + 1] = bgra[p + 1];
      rgba[dst + 2] = bgra[p];
      rgba[dst + 3] = 255;
    }
  }
  return vectorOf(rgba, span, span, false);
}

function dot(a, b) {
  var sum = 0;
  for (var i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

/* 只在同色图标里比花纹. 同一窗口里分差不够, 就不当成某一种事件. */
function matchIcon(bgra, width, height, disk) {
  if (disk.variance < 280) return null;
  var templates = loadTemplates().filter(function (icon) { return icon.kind && icon.kind === disk.kind; });
  if (templates.length < 2) return null;
  var best = null;
  [0.85, 1, 1.15].forEach(function (scale) {
    [-4, 0, 4].forEach(function (dx) {
      [-4, 0, 4].forEach(function (dy) {
        var frame = frameAt(bgra, width, height, disk.x + dx, disk.y + dy, disk.side * scale);
        var first = null;
        var second = -1;
        templates.forEach(function (icon) {
          var score = dot(frame, icon.vector);
          if (!first || score > first.score) {
            second = first ? first.score : second;
            first = { score: score, appearance: icon.appearance, label: icon.label };
          } else if (score > second) {
            second = score;
          }
        });
        if (!first || !first.label) return;
        first.margin = first.score - second;
        if (!best || first.score > best.score) best = first;
      });
    });
  });
  if (!best || best.score < 0.66 || best.margin < 0.12) return null;
  return { appearance: best.appearance, label: best.label, score: best.score };
}

function match(bgra, width, height, node, gap) {
  var disk = findDisk(bgra, width, height, node, gap);
  if (!disk || disk.mag < 14) return null;
  disk.kind = kindOf(disk.r, disk.g, disk.b);
  if (!disk.kind) return null;
  var hit = matchIcon(bgra, width, height, disk);
  if (process.env.ICON_DEBUG) {
    console.log(Math.round(node.x), Math.round(node.y), disk.kind, hit ? hit.label : KIND_APPEARANCE[disk.kind]);
  }
  if (hit) return hit;
  var appearance = KIND_APPEARANCE[disk.kind];
  var tall = node.maxY - node.minY;
  var wide = node.maxX - node.minX || 1;
  if (disk.kind === "gold" && tall > wide * 1.35) appearance = "start";
  return { appearance: appearance, label: "", score: 0 };
}

module.exports = { match: match, decodePng: decodePng };

// 网格给出的坐标是圆心。每种图标分别取最佳尺度与偏移，再比较前两名。
function atCenter(buf,w,h,cell,gap) {
  const icons=loadTemplates();
  const scores=icons.map(()=>-1);
  for(const scale of [.77,.90,1.02]) {
    for(const dy of [-.07,-.035,0,.035]) for(const dx of [-.04,0,.04]) {
      const frame=frameAt(buf,w,h,cell.x+dx*gap,cell.y+dy*gap,gap*scale);
      icons.forEach((icon,i)=>{ scores[i]=Math.max(scores[i],dot(frame,icon.vector)); });
    }
  }
  const best=icons[scores.indexOf(Math.max(...scores))];
  scores.sort((a,b)=>b-a);
  if(scores[0]<.72 || scores[0]-scores[1]<.10) return null;
  return {appearance:best.appearance,icon:best.label};
}
module.exports.atCenter=atCenter;
