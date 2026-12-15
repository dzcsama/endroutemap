var see = require("../lib/see");
var failed = 0;

function check(name, ok) {
  if (ok) return;
  failed += 1;
  console.error("FAIL " + name);
}

function blank(width, height) {
  return Buffer.alloc(width * height * 4, 12);
}

function paint(buf, width, x, y, radius, b, g, r) {
  for (var dy = -radius; dy <= radius; dy++) {
    for (var dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      var px = x + dx;
      var py = y + dy;
      var p = (py * width + px) * 4;
      buf[p] = b;
      buf[p + 1] = g;
      buf[p + 2] = r;
      buf[p + 3] = 255;
    }
  }
}

function dot(buf, width, x, y, b, g, r) {
  for (var dy = -3; dy <= 3; dy++) {
    for (var dx = -3; dx <= 3; dx++) {
      if (dx * dx + dy * dy > 10) continue;
      var px = x + dx;
      var py = y + dy;
      var p = (py * width + px) * 4;
      buf[p] = b;
      buf[p + 1] = g;
      buf[p + 2] = r;
      buf[p + 3] = 255;
    }
  }
}

function line(buf, width, x1, y1, x2, y2) {
  for (var t = 0; t <= 10; t++) {
    var x = Math.round(x1 + (x2 - x1) * t / 10);
    var y = Math.round(y1 + (y2 - y1) * t / 10);
    var p = (y * width + x) * 4;
    buf[p] = 120;
    buf[p + 1] = 120;
    buf[p + 2] = 140;
  }
}

var width = 180;
var height = 120;
var buf = blank(width, height);
var spots = [];
for (var r = 0; r < 3; r++) {
  for (var c = 0; c < 5; c++) {
    if (r !== 1 && (c === 0 || c === 4)) continue;
    var x = 20 + c * 32;
    var y = 24 + r * 32;
    var color = [150, 40, 40];
    if (c === 1 && r === 1) color = [40, 180, 220];
    if (c === 4 && r === 1) color = [40, 190, 40];
    dot(buf, width, x, y, color[0], color[1], color[2]);
    spots.push([x, y]);
  }
}
line(buf, width, 20 + 32, 24 + 32, 20 + 64, 24 + 32);
dot(buf, width, 30, 4, 180, 180, 180);
for (var n = 0; n < 8; n++) {
  var p = (40 * width + (40 + n * 4)) * 4;
  buf[p] = 200;
  buf[p + 1] = 200;
  buf[p + 2] = 200;
}

var scene = see.readScene(buf, width, height);
check("认出地图", scene.map === true);
check("第1层网格", scene.floor === 1);
check("有通路", scene.links.some(function (link) { return link.sure; }));
check("绿点是尽头", scene.cells.some(function (cell) {
  return cell.appearance === "end";
}));

var wide = blank(400, 240);
for (var rr = 0; rr < 3; rr++) {
  for (var cc = 0; cc < 5; cc++) {
    if (rr !== 1 && (cc === 0 || cc === 4)) continue;
    var color2 = [150, 40, 40];
    if (cc === 1 && rr === 1) color2 = [40, 180, 220];
    if (cc === 4 && rr === 1) color2 = [40, 190, 40];
    dot(wide, 400, 80 + cc * 40, 70 + rr * 40, color2[0], color2[1], color2[2]);
  }
}
for (var h = 0; h < 8; h++) dot(wide, 400, 30 + h * 18, 18, 180, 170, 40);
dot(wide, 400, 252, 110, 200, 200, 80);
var zoomed = see.readScene(wide, 400, 240);
check("顶栏和贴边标记不把第一层拆散", zoomed.floor === 1 && zoomed.cols === 5 && zoomed.rows === 3);

/* 中间一格是空地. 空地对面的节点仍要算进 5x3. 再往外三格的点不算. */
var hole = blank(400, 180);
for (var hr = 0; hr < 3; hr++) {
  for (var hc = 0; hc < 5; hc++) {
    if (hr !== 1 && (hc === 0 || hc === 4)) continue;
    if (hc === 3 && hr === 0) continue;
    if (hc === 4 && hr === 1) continue;
    dot(hole, 400, 40 + hc * 40, 36 + hr * 26, 150, 40, 40);
  }
}
dot(hole, 400, 40 + 4 * 40, 36, 40, 190, 40);
dot(hole, 400, 40 + 7 * 40, 36 + 26, 180, 180, 40);
var holed = see.readScene(hole, 400, 180);
check("隔着林间空地仍是第一层", holed.floor === 1 && holed.cols === 5 && holed.rows === 3);
check("空地对面的尽头还在", holed.cells.some(function (cell) {
  return cell.c === 4 && cell.r === 0 && cell.appearance === "end";
}));

function bar(buf, width, x, y, h) {
  for (var dy = 0; dy < h; dy++) {
    for (var dx = 0; dx < 2; dx++) {
      var p = ((y + dy) * width + (x + dx)) * 4;
      buf[p] = 60;
      buf[p + 1] = 180;
      buf[p + 2] = 220;
      buf[p + 3] = 255;
    }
  }
}

/* 网格像第一层, 顶部是 II, 层数跟罗马数字. */
var marked = blank(400, 180);
for (var mr = 0; mr < 3; mr++) {
  for (var mc = 0; mc < 5; mc++) {
    if (mr !== 1 && (mc === 0 || mc === 4)) continue;
    dot(marked, 400, 80 + mc * 40, 50 + mr * 32, 150, 40, 40);
  }
}
bar(marked, 400, 188, 4, 16);
bar(marked, 400, 196, 4, 16);
var two = see.readScene(marked, 400, 180);
check("顶部II改判第二层", two.floor === 2 && two.floorMark === 2);

/* 网格能收到第四行, 顶部是 I, 停在第一层. */
var fourRows = blank(400, 220);
for (var fr = 0; fr < 4; fr++) {
  for (var fc = 0; fc < 5; fc++) {
    dot(fourRows, 400, 80 + fc * 40, 40 + fr * 36, 150, 40, 40);
  }
}
var plain = see.readScene(fourRows, 400, 220);
bar(fourRows, 400, 196, 4, 16);
var one = see.readScene(fourRows, 400, 220);
check("四行本身是第二层", plain.floor === 2);
check("顶部I停在第一层", one.floor === 1 && one.floorMark === 1 && one.rows <= 3);

/* 中间整片发亮是作战平台, 不能收成树海地图. */
var fight = blank(400, 220);
for (var fy = 40; fy < 180; fy++) {
  for (var fx = 70; fx < 330; fx++) {
    var fp = (fy * 400 + fx) * 4;
    fight[fp] = 90;
    fight[fp + 1] = 120;
    fight[fp + 2] = 150;
  }
}
for (var fr2 = 0; fr2 < 4; fr2++) {
  for (var fc2 = 0; fc2 < 5; fc2++) {
    dot(fight, 400, 90 + fc2 * 40, 60 + fr2 * 28, 40, 40, 220);
  }
}
var battle = see.readScene(fight, 400, 220);
check("作战画面不是地图", battle.map === false);

/* 木板没有亮到被当成色块, 但中间仍然比树海亮. */
var wood = blank(400, 220);
for (var wy = 50; wy < 170; wy++) {
  for (var wx = 80; wx < 320; wx++) {
    var wp = (wy * 400 + wx) * 4;
    wood[wp] = 40;
    wood[wp + 1] = 50;
    wood[wp + 2] = 64;
  }
}
for (var wr = 0; wr < 4; wr++) {
  for (var wc = 0; wc < 5; wc++) {
    dot(wood, 400, 100 + wc * 40, 70 + wr * 28, 40, 40, 220);
  }
}
var deck = see.readScene(wood, 400, 220);
check("木板作战画面不是地图", deck.map === false);

/* 第4层网格往往不满 8 列. 标题 (IV) 加白色关卡名时层数是 4. */
function paintFour(buf, width, x, y) {
  function stroke(cx, y0, y1) {
    var yy = y0;
    while (yy < y1) {
      var p = (yy * width + cx) * 4;
      buf[p] = 40;
      buf[p + 1] = 150;
      buf[p + 2] = 210;
      buf[p + 3] = 255;
      yy += 1;
    }
  }
  stroke(x, y, y + 9);
  stroke(x + 1, y + 2, y + 7);
  stroke(x + 5, y, y + 9);
  stroke(x + 6, y, y + 9);
  stroke(x + 9, y, y + 5);
  stroke(x + 10, y + 1, y + 7);
  stroke(x + 11, y + 2, y + 9);
  stroke(x + 12, y, y + 5);
  stroke(x + 16, y + 1, y + 8);
  stroke(x + 17, y, y + 9);
  var wy = y;
  while (wy < y + 9) {
    var wx = x + 22;
    while (wx < x + 54) {
      var wp = (wy * width + wx) * 4;
      buf[wp] = 210;
      buf[wp + 1] = 210;
      buf[wp + 2] = 220;
      buf[wp + 3] = 255;
      wx += 1;
    }
    wy += 1;
  }
}
var stage = blank(360, 280);
var sr = 0;
while (sr < 5) {
  var sc = 0;
  while (sc < 6) {
    dot(stage, 360, 50 + sc * 44, 70 + sr * 36, 150, 40, 40);
    sc += 1;
  }
  sr += 1;
}
paintFour(stage, 360, 140, 16);
var fourth = see.readScene(stage, 360, 280);
check("标题IV把不满的网格判成第四层", fourth.map === true && fourth.floor === 4 && fourth.floorMark === 4);

/* 走一步后: 金标是险路小径, 红标是紧急作战, 灰环是空地. */
var named = blank(400, 180);
for (var nr = 0; nr < 3; nr++) {
  for (var nc = 0; nc < 5; nc++) {
    if (nr !== 1 && (nc === 0 || nc === 4)) continue;
    var nb = 150;
    var ng = 40;
    var nrr = 40;
    if (nc === 3 && nr === 0) { nb = 106; ng = 108; nrr = 110; }
    if (nc === 4 && nr === 1) { nb = 40; ng = 190; nrr = 40; }
    if (nc === 2 && nr === 1) { nb = 130; ng = 45; nrr = 150; }
    if (nc === 1 && nr === 0) paint(named, 400, 80 + nc * 40, 40 + nr * 32, 12, 50, 105, 129);
    else if (nc === 2 && nr === 0) paint(named, 400, 80 + nc * 40, 40 + nr * 32, 12, 117, 115, 158);
    else dot(named, 400, 80 + nc * 40, 40 + nr * 32, nb, ng, nrr);
  }
}
var namedScene = see.readScene(named, 400, 180);
function namedAt(c, r) {
  var found = null;
  namedScene.cells.forEach(function (cell) {
    if (cell.c === c && cell.r === r) found = cell;
  });
  return found;
}
check("金标是险路小径", namedAt(1, 0) && namedAt(1, 0).appearance === "danger-path");
check("红标是紧急作战", namedAt(2, 0) && namedAt(2, 0).appearance === "emergency-combat");
check("紫标仍是凶戾", namedAt(2, 1) && namedAt(2, 1).appearance === "purple-ferocity");
check("灰环是空地", namedAt(3, 0) && namedAt(3, 0).appearance === "clearing");

if (failed) {
  console.error(failed + " failed", JSON.stringify({
    floor: scene.floor,
    zoomed: zoomed.floor,
    holed: holed.floor,
    cols: holed.cols,
    rows: holed.rows,
    cells: holed.cells.map(function (cell) { return cell.c + "," + cell.r + ":" + cell.appearance; })
  }));
  process.exit(1);
}
console.log("ok");
