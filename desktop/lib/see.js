/* 从截图像素里找节点和通路. 像素是紧凑的 BGRA. */
var icons = require("./icons");
const lattice = require("./lattice");
function luminance(b, g, r) {
  return Math.max(r, g, b);
}

function isInk(b, g, r) {
  var light = luminance(b, g, r);
  if (light < 96) return false;
  if (r > 210 && g > 210 && b > 210) return false;
  return true;
}

function appearanceAt(b, g, r, node) {
  /* 险路小径是暗金. 蓝明显更低. 要排在红色前面, 否则会被收成紧急作战. */
  if (b < 95 && r > 110 && g > 85 && r > b + 40 && g > b + 20 && r < g + 55) {
    var tall = node ? node.maxY - node.minY : 0;
    var wide = node ? node.maxX - node.minX : 1;
    if (tall > wide * 1.35) return "start";
    return "danger-path";
  }
  /* 紧急作战偏红, 蓝仍然不低. 金标蓝很低, 不会进这里. */
  if (r > 130 && b > 90 && g < 140 && r > g + 20 && r > b + 30 && r < b + 80) return "emergency-combat";
  if (r > 170 && g > 140 && b < 110) return "start";
  /* 未知的凶戾和普通作战都是暗紫. 白边会把红蓝拉近, 差一点也算. */
  if (r > 40 && b > 40 && r > g + 6 && b > g + 6 && Math.abs(r - b) < 55) return "purple-ferocity";
  /* 未知的诡秘偏青. 绿色未知也走这里, 不含任何作战. */
  if (g > 45 && b > 45 && g > r + 12 && b > r + 8 && Math.abs(g - b) < 55) return "unknown-mystery";
  /* 尽头是纯绿, 蓝接近红. 青绿色未知不要收成尽头. */
  if (g > r + 25 && g > b + 28 && g > 70 && b < r + 30) return "end";
  if (g > r + 18 && g > b + 8 && g > 60 && b > 35) return "unknown-mystery";
  return "";
}

/* 没有事件色、又比格子小一圈的, 是路上的空环, 不是未知事件. */
function asClearing(node, gap, appearance) {
  var wide = node.maxX - node.minX + 1;
  var tall = node.maxY - node.minY + 1;
  var size = wide > tall ? wide : tall;
  if (appearance) return appearance;
  var spread = Math.max(node.r, node.g, node.b) - Math.min(node.r, node.g, node.b);
  /* 作战图标偏白, 色差不大, 但比空环大. 只有很小的淡环才是空地. */
  if (spread < 28 && gap && size < gap * 0.3) return "clearing";
  return "";
}

function clusterAxis(values, minGap) {
  var sorted = values.map(function (value, index) {
    return { value: value, index: index };
  }).sort(function (a, b) { return a.value - b.value; });
  var groups = [];
  sorted.forEach(function (item) {
    var last = groups[groups.length - 1];
    if (!last || item.value - last.mean > minGap) {
      groups.push({ mean: item.value, items: [item] });
      return;
    }
    last.items.push(item);
    var sum = 0;
    last.items.forEach(function (entry) { sum += entry.value; });
    last.mean = sum / last.items.length;
  });
  var gaps = [];
  for (var i = 1; i < groups.length; i++) gaps.push(groups[i].mean - groups[i - 1].mean);
  gaps.sort(function (a, b) { return a - b; });
  var step = gaps.length ? gaps[Math.floor(gaps.length / 2)] : minGap;
  if (step < minGap) step = minGap;
  var cursor = 0;
  var placed = new Array(values.length);
  groups.forEach(function (group, groupIndex) {
    if (groupIndex > 0) {
      var jump = Math.round((group.mean - groups[groupIndex - 1].mean) / step);
      if (jump < 1) jump = 1;
      cursor += jump;
    }
    group.items.forEach(function (item) { placed[item.index] = cursor; });
  });
  return { index: placed, count: cursor + 1 };
}

function findNodes(bgra, width, height) {
  var seen = new Uint8Array(width * height);
  var nodes = [];
  var stride = 2;
  for (var y = 0; y < height; y += stride) {
    for (var x = 0; x < width; x += stride) {
      var at = y * width + x;
      if (seen[at]) continue;
      var p = at * 4;
      if (!isInk(bgra[p], bgra[p + 1], bgra[p + 2])) continue;
      var stack = [at];
      seen[at] = 1;
      var count = 0;
      var sx = 0;
      var sy = 0;
      var sb = 0;
      var sg = 0;
      var sr = 0;
      var minX = x;
      var maxX = x;
      var minY = y;
      var maxY = y;
      while (stack.length && count < 2200) {
        var cur = stack.pop();
        var cx = cur % width;
        var cy = (cur - cx) / width;
        var q = cur * 4;
        count += 1;
        sx += cx;
        sy += cy;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        sb += bgra[q];
        sg += bgra[q + 1];
        sr += bgra[q + 2];
        var near = [cur - 1, cur + 1, cur - width, cur + width];
        for (var n = 0; n < near.length; n++) {
          var nb = near[n];
          if (nb < 0 || nb >= seen.length || seen[nb]) continue;
          var nx = nb % width;
          if (n < 2 && Math.abs(nx - cx) !== 1) continue;
          var np = nb * 4;
          if (!isInk(bgra[np], bgra[np + 1], bgra[np + 2])) continue;
          seen[nb] = 1;
          stack.push(nb);
        }
      }
      if (count < 6 || count >= 2200) continue;
      nodes.push({
        x: sx / count,
        y: sy / count,
        b: sb / count,
        g: sg / count,
        r: sr / count,
        count: count,
        minX: minX,
        maxX: maxX,
        minY: minY,
        maxY: maxY
      });
    }
  }
  return nodes;
}

function sampleLine(bgra, width, height, x1, y1, x2, y2) {
  var lights = [];
  for (var t = 3; t <= 7; t++) {
    var x = Math.round(x1 + (x2 - x1) * t / 10);
    var y = Math.round(y1 + (y2 - y1) * t / 10);
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    var p = (y * width + x) * 4;
    lights.push(luminance(bgra[p], bgra[p + 1], bgra[p + 2]));
  }
  if (!lights.length) return "miss";
  var sum = 0;
  lights.forEach(function (value) { sum += value; });
  var mean = sum / lights.length;
  if (mean > 70) return "sure";
  if (mean > 42) return "unsure";
  return "miss";
}

function nearestGap(nodes, index) {
  var best = Infinity;
  var node = nodes[index];
  for (var i = 0; i < nodes.length; i++) {
    if (i === index) continue;
    var dx = nodes[i].x - node.x;
    var dy = nodes[i].y - node.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < best) best = dist;
  }
  return best;
}

/* 顶栏底栏和细碎亮点不是地图节点. 节点之间的间距应接近同一套格子. */
function selectNodes(nodes, width, height) {
  var kept = [];
  nodes.forEach(function (node) {
    if (node.y < height * 0.08 || node.y > height * 0.88) return;
    var wide = node.maxX - node.minX + 1;
    var tall = node.maxY - node.minY + 1;
    var aspect = wide > tall ? wide / tall : tall / wide;
    if (aspect > 1.85) return;
    if (node.count < 20) return;
    kept.push(node);
  });
  if (kept.length < 8) return kept;
  var ranked = kept.slice().sort(function (a, b) { return b.count - a.count; });
  var probe = ranked.slice(0, Math.min(12, ranked.length));
  var gaps = probe.map(function (node) { return nearestGap(probe, probe.indexOf(node)); });
  gaps.sort(function (a, b) { return a - b; });
  var step = gaps[Math.floor(gaps.length / 2)];
  if (!step || step === Infinity) return kept;
  var guard = 0;
  while (kept.length > 8 && guard < 40) {
    guard += 1;
    var crowded = -1;
    var crowdedGap = step;
    kept.forEach(function (node, index) {
      var gap = nearestGap(kept, index);
      if (gap < step * 0.45 && gap < crowdedGap) {
        crowded = index;
        crowdedGap = gap;
      }
    });
    if (crowded < 0) break;
    var other = 0;
    var otherGap = Infinity;
    kept.forEach(function (node, index) {
      if (index === crowded) return;
      var dx = node.x - kept[crowded].x;
      var dy = node.y - kept[crowded].y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < otherGap) {
        other = index;
        otherGap = dist;
      }
    });
    var drop = kept[crowded].count < kept[other].count ? crowded : other;
    kept.splice(drop, 1);
  }
  return kept;
}

/* 界面图标离地图远. 只留靠近画面中心、彼此间距接近一格的那一组. */
function mapCluster(nodes, width, height) {
  if (nodes.length < 6) return nodes;
  var ranked = nodes.slice().sort(function (a, b) { return b.count - a.count; });
  var probe = ranked.slice(0, Math.min(10, ranked.length));
  var gaps = [];
  for (var i = 0; i < probe.length; i++) gaps.push(nearestGap(probe, i));
  gaps.sort(function (a, b) { return a - b; });
  var step = gaps[Math.floor(gaps.length / 2)];
  if (!step || step === Infinity) return nodes;
  var parent = nodes.map(function (_node, index) { return index; });
  function find(index) {
    while (parent[index] !== index) index = parent[index];
    return index;
  }
  function unite(a, b) {
    var pa = find(a);
    var pb = find(b);
    if (pa !== pb) parent[pa] = pb;
  }
  for (var a = 0; a < nodes.length; a++) {
    for (var b = a + 1; b < nodes.length; b++) {
      var dx = nodes[a].x - nodes[b].x;
      var dy = nodes[a].y - nodes[b].y;
      if (Math.sqrt(dx * dx + dy * dy) <= step * 1.25) unite(a, b);
    }
  }
  var groups = {};
  nodes.forEach(function (node, index) {
    var id = find(index);
    if (!groups[id]) groups[id] = [];
    groups[id].push(node);
  });
  var best = null;
  var bestScore = -1;
  Object.keys(groups).forEach(function (id) {
    var group = groups[id];
    if (group.length < 6) return;
    var sx = 0;
    var sy = 0;
    group.forEach(function (node) { sx += node.x; sy += node.y; });
    var dx = sx / group.length / width - 0.5;
    var dy = sy / group.length / height - 0.5;
    var score = group.length * (1 - Math.sqrt(dx * dx + dy * dy));
    if (score > bestScore) {
      bestScore = score;
      best = group;
    }
  });
  var chosen = best || nodes;
  var chosenStep = medianGap(chosen);
  if (!chosenStep) return chosen;
  var cx = 0;
  var cy = 0;
  chosen.forEach(function (node) { cx += node.x; cy += node.y; });
  cx /= chosen.length;
  cy /= chosen.length;
  var drop = {};
  /* 贴在节点边上的光标比真正的一格更近, 丢掉离中心更远的那个. */
  chosen.forEach(function (node, index) {
    var near = -1;
    var nearDist = Infinity;
    chosen.forEach(function (other, otherIndex) {
      if (otherIndex === index) return;
      var dx = node.x - other.x;
      var dy = node.y - other.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < nearDist) {
        near = otherIndex;
        nearDist = dist;
      }
    });
    if (near < 0 || nearDist >= chosenStep * 0.72) return;
    var nodeOff = Math.pow(node.x - cx, 2) + Math.pow(node.y - cy, 2);
    var otherOff = Math.pow(chosen[near].x - cx, 2) + Math.pow(chosen[near].y - cy, 2);
    drop[nodeOff > otherOff ? index : near] = true;
  });
  return chosen.filter(function (_node, index) { return !drop[index]; });
}

function medianGap(nodes) {
  if (nodes.length < 2) return 0;
  var gaps = [];
  for (var i = 0; i < nodes.length; i++) gaps.push(nearestGap(nodes, i));
  gaps.sort(function (a, b) { return a - b; });
  return gaps[Math.floor(gaps.length / 2)];
}

var FLOORS = { "5x3": 1, "5x4": 2, "8x5": 4, "7x5": 3, "10x5": 5 };

function gridSpan(placed) {
  var minC = placed[0].c;
  var maxC = placed[0].c;
  var minR = placed[0].r;
  var maxR = placed[0].r;
  placed.forEach(function (item) {
    if (item.c < minC) minC = item.c;
    if (item.c > maxC) maxC = item.c;
    if (item.r < minR) minR = item.r;
    if (item.r > maxR) maxR = item.r;
  });
  return { cols: maxC - minC + 1, rows: maxR - minR + 1, minC: minC, minR: minR };
}

/* 横竖间距分开量. 贴在节点上的光标比一格近, 不拿它当格子宽度. */
function axisSteps(nodes) {
  var horizontal = [];
  var vertical = [];
  nodes.forEach(function (node, index) {
    var bestX = Infinity;
    var bestY = Infinity;
    nodes.forEach(function (other, otherIndex) {
      if (otherIndex === index) return;
      var dx = Math.abs(node.x - other.x);
      var dy = Math.abs(node.y - other.y);
      if (dx > dy * 1.8 && dx < bestX) bestX = dx;
      if (dy > dx * 1.8 && dy < bestY) bestY = dy;
    });
    if (bestX < Infinity) horizontal.push(bestX);
    if (bestY < Infinity) vertical.push(bestY);
  });
  function robust(list) {
    if (!list.length) return 0;
    list.sort(function (a, b) { return a - b; });
    var mid = list[Math.floor(list.length / 2)];
    var kept = list.filter(function (value) {
      return value >= mid * 0.55 && value <= mid * 1.45;
    });
    if (!kept.length) return mid;
    return kept[Math.floor(kept.length / 2)];
  }
  var stepX = robust(horizontal);
  var stepY = robust(vertical);
  if (!stepX) stepX = stepY;
  if (!stepY) stepY = stepX;
  return { x: stepX, y: stepY };
}

/* 从画面中心的节点往外走. 正对的下一格可以是林间空地, 空地再过去仍有节点就收.
   已经是第1、2、4层, 再往外又到不了更大的层, 就停.
   floorHint 是顶部罗马数字. 1 和 2 用来卡住行数, 避免两层互相吃进去. */
function growFromCenter(nodes, width, height, floorHint) {
  if (nodes.length < 6) return null;
  var cx = width / 2;
  var cy = height / 2;
  var order = nodes.map(function (node, index) {
    return { index: index, d: Math.hypot(node.x - cx, node.y - cy) };
  }).sort(function (a, b) { return a.d - b.d; });
  var seed = nodes[order[0].index];
  var sample = order.slice(0, Math.min(12, order.length)).map(function (item) {
    return nodes[item.index];
  });
  var step = axisSteps(sample);
  if (!step.x || !step.y) return null;
  var placed = [{ node: seed, c: 0, r: 0 }];
  var used = {};
  used[order[0].index] = true;
  var occupied = { "0,0": true };

  function snap(node) {
    var dc = Math.round((node.x - seed.x) / step.x);
    var dr = Math.round((node.y - seed.y) / step.y);
    var rx = Math.abs(node.x - seed.x - dc * step.x);
    var ry = Math.abs(node.y - seed.y - dr * step.y);
    if (rx > step.x * 0.35 || ry > step.y * 0.35) return null;
    if (Math.abs(dc) > 7 || Math.abs(dr) > 4) return null;
    return { c: dc, r: dr };
  }

  /* 1 是紧邻. 2 是中间隔着一格林间空地. 0 是接不上. */
  function bridge(c, r) {
    var found = 0;
    placed.forEach(function (item) {
      var dc = c - item.c;
      var dr = r - item.r;
      var adx = Math.abs(dc);
      var ady = Math.abs(dr);
      if (adx + ady === 1) found = 1;
      if (found === 1) return;
      if (adx === 2 && ady === 0 && !occupied[(item.c + dc / 2) + "," + item.r]) found = 2;
      if (ady === 2 && adx === 0 && !occupied[item.c + "," + (item.r + dr / 2)]) found = 2;
    });
    return found;
  }

  function opensLargerFloor(c, r) {
    var span = gridSpan(placed.concat([{ c: c, r: r }]));
    var floor = FLOORS[span.cols + "x" + span.rows];
    return floor === 2 || floor === 4;
  }

  var guard = 0;
  while (guard < 80) {
    guard += 1;
    var best = -1;
    var bestBridge = 99;
    var bestD = Infinity;
    var bestC = 0;
    var bestR = 0;
    nodes.forEach(function (node, index) {
      if (used[index]) return;
      var cell = snap(node);
      if (!cell || occupied[cell.c + "," + cell.r]) return;
      var gap = bridge(cell.c, cell.r);
      if (!gap) return;
      var dist = Math.hypot(node.x - cx, node.y - cy);
      if (gap < bestBridge || (gap === bestBridge && dist < bestD)) {
        best = index;
        bestBridge = gap;
        bestD = dist;
        bestC = cell.c;
        bestR = cell.r;
      }
    });
    if (best < 0) break;
    var now = gridSpan(placed);
    var next = gridSpan(placed.concat([{ c: bestC, r: bestR }]));
    var nowFloor = FLOORS[now.cols + "x" + now.rows];
    var nextFloor = FLOORS[next.cols + "x" + next.rows];
    var sameBox = next.cols === now.cols && next.rows === now.rows;
    /* 顶部已经写明层数时, 不再把这一层收到另一层的尺寸. */
    if (floorHint === 1 && (next.rows > 3 || next.cols > 5)) break;
    if (floorHint === 2 && (next.rows > 4 || next.cols > 5)) break;
    if (floorHint === 4 && (next.rows > 5 || next.cols > 8)) break;
    if ((nowFloor === 1 || nowFloor === 2 || nowFloor === 4) && !sameBox) {
      var keep = floorHint === 2 && nowFloor === 1 && nextFloor === 2;
      if (!keep && floorHint === 4 && (nextFloor === 2 || nextFloor === 4)) keep = true;
      if (!keep) {
        if (nowFloor === 1 && nextFloor !== 2 && nextFloor !== 4) break;
        if (nowFloor === 2 && nextFloor !== 4) break;
        if (nowFloor === 4) break;
      }
    }
    if (next.cols > 8 || next.rows > 5) break;
    if (nextFloor === 3 || nextFloor === 5) break;
    used[best] = true;
    occupied[bestC + "," + bestR] = true;
    placed.push({ node: nodes[best], c: bestC, r: bestR });
    var doneFloor = FLOORS[next.cols + "x" + next.rows];
    if (doneFloor !== 1 && doneFloor !== 2 && doneFloor !== 4) continue;
    var extra = false;
    nodes.forEach(function (node, index) {
      if (used[index] || extra) return;
      var cell = snap(node);
      if (!cell || occupied[cell.c + "," + cell.r]) return;
      if (!bridge(cell.c, cell.r)) return;
      if (opensLargerFloor(cell.c, cell.r)) extra = true;
    });
    if (!extra) break;
  }
  return placed;
}

function measureGrid(nodes, width, height) {
  var gap = Math.max(10, Math.min(width, height) / 28);
  var cols = clusterAxis(nodes.map(function (node) { return node.x; }), gap);
  var rows = clusterAxis(nodes.map(function (node) { return node.y; }), gap);
  return { cols: cols, rows: rows, shape: cols.count + "x" + rows.count };
}

/* 把一种颜色收成色块. 字与字之间有空隙, 先略微膨胀再连通. */
function colorBlobs(kind, bw, bh, want) {
  var dil = new Uint8Array(bw * bh);
  var y = 0;
  while (y < bh) {
    var x = 0;
    while (x < bw) {
      if (kind[y * bw + x] === want) {
        var dy = -2;
        while (dy <= 2) {
          var ny = y + dy;
          dy += 1;
          if (ny < 0 || ny >= bh) continue;
          var dx = -3;
          while (dx <= 3) {
            var nx = x + dx;
            dx += 1;
            if (nx < 0 || nx >= bw) continue;
            dil[ny * bw + nx] = 1;
          }
        }
      }
      x += 1;
    }
    y += 1;
  }
  var seen = new Uint8Array(bw * bh);
  var out = [];
  y = 0;
  while (y < bh) {
    var x2 = 0;
    while (x2 < bw) {
      var start = y * bw + x2;
      if (dil[start] && !seen[start]) {
        var stack = [start];
        seen[start] = 1;
        var minx = x2;
        var miny = y;
        var maxx = x2;
        var maxy = y;
        var count = 0;
        while (stack.length) {
          var cur = stack.pop();
          var cy = Math.floor(cur / bw);
          var cx = cur - cy * bw;
          if (kind[cur] === want) {
            count += 1;
            if (cx < minx) minx = cx;
            if (cy < miny) miny = cy;
            if (cx > maxx) maxx = cx;
            if (cy > maxy) maxy = cy;
          }
          var neigh = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
          var k = 0;
          while (k < 4) {
            var nx2 = neigh[k][0];
            var ny2 = neigh[k][1];
            k += 1;
            if (nx2 < 0 || ny2 < 0 || nx2 >= bw || ny2 >= bh) continue;
            var nxt = ny2 * bw + nx2;
            if (!dil[nxt] || seen[nxt]) continue;
            seen[nxt] = 1;
            stack.push(nxt);
          }
        }
        if (count) out.push({ x: minx, y: miny, w: maxx - minx + 1, h: maxy - miny + 1, n: count });
      }
      x2 += 1;
    }
    y += 1;
  }
  return out;
}

/* (IV) 是四段: 括号, 竖线, 更宽的 V, 括号. II 的两竖一样宽, 这里排除. */
function fourGlyph(gold, bw, box) {
  var cols = [];
  var x = box.x;
  var mid = box.y + box.h / 2;
  while (x < box.x + box.w) {
    var top = 0;
    var bot = 0;
    var y = box.y;
    while (y < box.y + box.h) {
      if (gold[y * bw + x]) {
        if (y < mid) top += 1;
        else bot += 1;
      }
      y += 1;
    }
    cols.push(top + bot ? { top: top, bot: bot } : null);
    x += 1;
  }
  var i = 1;
  while (i < cols.length - 1) {
    if (!cols[i] && cols[i - 1] && cols[i + 1]) cols[i] = { top: 0, bot: 0 };
    i += 1;
  }
  var runs = [];
  i = 0;
  while (i < cols.length) {
    if (!cols[i]) {
      i += 1;
      continue;
    }
    var topSum = 0;
    var botSum = 0;
    var tall = 0;
    var a = i;
    while (i < cols.length && cols[i]) {
      topSum += cols[i].top;
      botSum += cols[i].bot;
      if (cols[i].top && cols[i].bot) tall += 1;
      i += 1;
    }
    runs.push({ w: i - a, top: topSum, bot: botSum, tall: tall });
  }
  if (runs.length !== 4) return false;
  var bar = runs[1];
  var wide = runs[2];
  if (bar.w < 1 || bar.w > 4) return false;
  if (wide.w < bar.w + 1) return false;
  if (!bar.tall && !(bar.top && bar.bot)) return false;
  if (runs[0].w > bar.w + 2 || runs[3].w > bar.w + 2) return false;
  return true;
}

/* 第4层标题是矮的金色 (IV), 右边紧挨白色关卡名. 对上才返回 4. */
function readStageFloor(bgra, width, height) {
  var y0 = Math.floor(height * 0.05);
  var y1 = Math.floor(height * 0.38);
  var x0 = Math.floor(width * 0.16);
  var x1 = Math.floor(width * 0.84);
  if (y1 - y0 < 16 || x1 - x0 < 48) return 0;
  var bw = x1 - x0;
  var bh = y1 - y0;
  var kind = new Uint8Array(bw * bh);
  var y = y0;
  var i = 0;
  while (y < y1) {
    var row = y * width * 4;
    var x = x0;
    while (x < x1) {
      var p = row + x * 4;
      var b = bgra[p];
      var g = bgra[p + 1];
      var r = bgra[p + 2];
      var light = r > g ? r : g;
      if (b > light) light = b;
      if (light > 155 && r > 140 && Math.abs(r - g) < 40 && Math.abs(g - b) < 50) kind[i] = 2;
      else if (r > 110 && g > 80 && r > b + 12 && g + 6 >= b && r < 230) kind[i] = 1;
      i += 1;
      x += 1;
    }
    y += 1;
  }
  var words = colorBlobs(kind, bw, bh, 2);
  var n = 0;
  while (n < words.length) {
    var word = words[n];
    n += 1;
    if (word.n < 20 || word.h < 6 || word.h > 24 || word.w < 16 || word.w > 180) continue;
    var reach = Math.max(28, Math.round(word.h * 4.6));
    var xL = word.x - reach;
    if (xL < 0) xL = 0;
    var xR = word.x - 1;
    var yL = word.y - 3;
    var yH = word.y + word.h + 3;
    if (yL < 0) yL = 0;
    if (yH > bh) yH = bh;
    if (xR <= xL) continue;
    var gold = new Uint8Array(bw * bh);
    var gy = yL;
    while (gy < yH) {
      var gx = xL;
      while (gx < xR) {
        if (kind[gy * bw + gx] === 1) gold[gy * bw + gx] = 1;
        gx += 1;
      }
      gy += 1;
    }
    var parts = colorBlobs(gold, bw, bh, 1);
    var best = null;
    var pi = 0;
    while (pi < parts.length) {
      var part = parts[pi];
      pi += 1;
      var gap = word.x - (part.x + part.w);
      if (gap < 0 || gap > Math.max(16, word.h + 4)) continue;
      if (part.n < 16 || part.h < 6 || part.h > word.h * 1.8) continue;
      if (part.w < part.h * 1.3 || part.w > part.h * 5.5) continue;
      if (!best || part.x + part.w > best.x + best.w) best = part;
    }
    if (best && fourGlyph(gold, bw, best)) return 4;
  }
  return 0;
}

/* 顶部 I II III 是竖笔画. 认不出就返回 0, 仍用网格. IV 靠标题字形, 不靠竖线根数. */
function readFloorMark(bgra, width, height) {
  var stage = readStageFloor(bgra, width, height);
  if (stage === 4) return 4;
  var y1 = Math.max(12, Math.floor(height * 0.18));
  var minH = Math.max(8, Math.floor(height * 0.035));
  var cols = new Array(width);
  for (var x = 0; x < width; x++) {
    var run = 0;
    var best = 0;
    var top = 0;
    var bestTop = 0;
    for (var y = 0; y < y1; y++) {
      var p = (y * width + x) * 4;
      var b = bgra[p];
      var g = bgra[p + 1];
      var r = bgra[p + 2];
      var light = r > g ? r : g;
      if (b > light) light = b;
      var gold = r > 150 && g > 120 && r > b + 30 && light > 150;
      var paper = r > 200 && g > 200 && b > 200;
      if (gold || paper) {
        if (!run) top = y;
        run += 1;
        if (run > best) {
          best = run;
          bestTop = top;
        }
      } else {
        run = 0;
      }
    }
    cols[x] = { h: best, y: bestTop };
  }
  var bars = [];
  var x = 0;
  while (x < width) {
    if (cols[x].h < minH) {
      x += 1;
      continue;
    }
    var x0 = x;
    var h = 0;
    var y0 = cols[x].y;
    while (x < width && cols[x].h >= minH) {
      if (cols[x].h > h) h = cols[x].h;
      if (cols[x].y < y0) y0 = cols[x].y;
      x += 1;
    }
    var w = x - x0;
    if (w <= h * 0.45) bars.push({ x: x0, w: w, h: h, y: y0 });
  }
  if (!bars.length) return 0;
  var bestCount = 0;
  var bestOff = Infinity;
  var i = 0;
  while (i < bars.length) {
    var group = [bars[i]];
    var j = i + 1;
    while (j < bars.length) {
      var prev = group[group.length - 1];
      var gap = bars[j].x - (prev.x + prev.w);
      if (gap < 1 || gap > minH * 1.6) break;
      if (Math.abs(bars[j].h - prev.h) > prev.h * 0.45) break;
      group.push(bars[j]);
      j += 1;
    }
    var count = group.length;
    var left = group[0].x;
    var right = group[count - 1].x + group[count - 1].w;
    var off = Math.abs((left + right) / 2 - width / 2);
    var wide = right - left;
    if (count >= 1 && count <= 3 && wide < width * 0.22 && off < bestOff) {
      bestOff = off;
      bestCount = count;
    }
    i = j > i ? j : i + 1;
  }
  if (!bestCount || bestOff > width * 0.28) return 0;
  return bestCount;
}

/* 画面中部有多少像素是亮的. 作战图会很高, 树海地图不会. */
function centerBright(bgra, width, height) {
  var x0 = Math.floor(width * 0.22);
  var x1 = Math.floor(width * 0.78);
  var y0 = Math.floor(height * 0.24);
  var y1 = Math.floor(height * 0.76);
  var bright = 0;
  var count = 0;
  for (var y = y0; y < y1; y += 3) {
    for (var x = x0; x < x1; x += 3) {
      var p = (y * width + x) * 4;
      count += 1;
      if (luminance(bgra[p], bgra[p + 1], bgra[p + 2]) > 55) bright += 1;
    }
  }
  if (!count) return 0;
  return bright / count;
}

/* 节点直径相对格子间距. 平台格子接近 1, 地图图标更小. */
function iconScale(grown) {
  var sizes = grown.map(function (item) {
    var wide = item.node.maxX - item.node.minX;
    var tall = item.node.maxY - item.node.minY;
    return wide > tall ? wide : tall;
  }).sort(function (a, b) { return a - b; });
  var med = sizes[Math.floor(sizes.length / 2)] || 1;
  var step = axisSteps(grown.map(function (item) { return item.node; }));
  var gap = step.x && step.y ? Math.min(step.x, step.y) : (step.x || step.y || med);
  if (!gap) return 1;
  return med / gap;
}

function readScene(bgra, width, height) {
  var inkCount = 0;
  var total = width * height;
  for (var i = 0; i < total; i += 8) {
    var p = i * 4;
    if (luminance(bgra[p], bgra[p + 1], bgra[p + 2]) > 96) inkCount += 1;
  }
  if (width >= 480 && inkCount / (total / 8) < .45) {
    const fitted = lattice.detect(bgra, width, height);
    if (fitted) return fitted;
  }
  var nodes = selectNodes(findNodes(bgra, width, height), width, height);
  var mark = readFloorMark(bgra, width, height);
  var grown = growFromCenter(nodes, width, height, 0);
  /* 作战部署画面中间是亮的平台. 树海地图中间是暗的, 只有小图标. */
  if (!grown || grown.length < 6 || inkCount / (total / 8) > 0.45 || centerBright(bgra, width, height) > 0.28 || iconScale(grown) > 0.85) {
    return { map: false, text: "没有确认是黑流树海地图.", cells: [], links: [] };
  }
  var span = gridSpan(grown);
  var shaped = FLOORS[span.cols + "x" + span.rows] || 0;
  /* 5 列的第1层和第2层最容易差一行. 顶部数字和网格不一致时, 按数字重收. */
  if ((mark === 1 || mark === 2) && (shaped === 1 || shaped === 2) && mark !== shaped) {
    var again = growFromCenter(nodes, width, height, mark);
    if (again && again.length >= 6) {
      grown = again;
      span = gridSpan(grown);
      shaped = FLOORS[span.cols + "x" + span.rows] || 0;
    }
  }
  var floor = shaped;
  if (mark && (shaped === 1 || shaped === 2 || shaped === 0)) floor = mark;
  var cols = { count: span.cols };
  var rows = { count: span.rows };
    var step = axisSteps(grown.map(function (item) { return item.node; }));
  var gap = step.x && step.y ? Math.min(step.x, step.y) : (step.x || step.y || 0);
  var cells = grown.map(function (item) {
    var hit = icons.match(bgra, width, height, item.node, gap);
    var appearance = hit ? hit.appearance : asClearing(item.node, gap, appearanceAt(item.node.b, item.node.g, item.node.r, item.node));
    return {
      c: item.c - span.minC,
      r: item.r - span.minR,
      x: item.node.x,
      y: item.node.y,
      appearance: appearance,
      icon: hit && hit.label ? hit.label : ""
    };
  });
  var byKey = {};
  cells.forEach(function (cell) { byKey[cell.c + "," + cell.r] = cell; });
  var links = [];
  cells.forEach(function (cell) {
    [[1, 0], [0, 1]].forEach(function (step) {
      var other = byKey[(cell.c + step[0]) + "," + (cell.r + step[1])];
      if (!other) return;
      var state = sampleLine(bgra, width, height, cell.x, cell.y, other.x, other.y);
      if (state === "miss") return;
      links.push({
        a: [cell.c, cell.r],
        b: [other.c, other.r],
        sure: state === "sure"
      });
    });
  });
  if (width >= 480 && !cells.some(cell => cell.appearance === "end") &&
      links.filter(link => link.sure).length < 2) {
    return { map: false, text: "缺少可辨认的尽头或通路，请展开地图。", cells: [], links: [] };
  }
  return {
    map: true,
    text: "",
    floor: floor,
    floorMark: mark,
    cols: cols.count,
    rows: rows.count,
    cells: cells,
    links: links
  };
}

module.exports = { readScene: readScene };
