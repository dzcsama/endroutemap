var shot = document.getElementById("shot");
var overlay = document.getElementById("overlay");
var log = document.getElementById("debug-log");
var last = null;

function appearanceName(appearance) {
  if (appearance === "start") return "起点";
  if (appearance === "end") return "尽头";
  if (appearance === "purple-ferocity") return "紫色凶戾";
  if (appearance === "unknown-mystery") return "未知的诡秘";
  return "未分色";
}

function strokeFor(appearance) {
  if (appearance === "start") return "#daac69";
  if (appearance === "end") return "#3d9a4a";
  if (appearance === "purple-ferocity") return "#7a5cff";
  return "#a28555";
}

function add(parent, name, attrs) {
  var node = document.createElementNS(overlay.namespaceURI, name);
  Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
  parent.appendChild(node);
  return node;
}

function drawOverlay(status) {
  var scene = status.scene || { cells: [], links: [] };
  var width = status.shotWidth || 960;
  var height = status.shotHeight || 540;
  overlay.setAttribute("viewBox", "0 0 " + width + " " + height);
  while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
  var byKey = {};
  (scene.cells || []).forEach(function (cell) { byKey[cell.c + "," + cell.r] = cell; });
  (scene.links || []).forEach(function (link) {
    var a = byKey[link.a[0] + "," + link.a[1]];
    var b = byKey[link.b[0] + "," + link.b[1]];
    if (!a || !b) return;
    add(overlay, "line", {
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      stroke: link.sure ? "#c4a574" : "#979797",
      "stroke-width": 2,
      "stroke-dasharray": link.sure ? "" : "5 4"
    });
  });
  (scene.cells || []).forEach(function (cell) {
    add(overlay, "circle", {
      cx: cell.x,
      cy: cell.y,
      r: 8,
      fill: "none",
      stroke: strokeFor(cell.appearance),
      "stroke-width": 2
    });
    add(overlay, "text", {
      x: cell.x + 10,
      y: cell.y - 8,
      fill: "#dfdfdf",
      "font-size": 12
    }).textContent = cell.c + "," + cell.r;
  });
}

function writeLog(status) {
  var scene = status.scene;
  var lines = [];
  if (status.text) lines.push(status.text);
  if (status.shotWidth) lines.push(status.shotWidth + "x" + status.shotHeight);
  if (!scene) {
    log.textContent = lines.join("\n") || "还没有截图.";
    return;
  }
  lines.push("网格 " + (scene.cols || 0) + "x" + (scene.rows || 0) + "  层 " + (scene.floor || 0));
  if (scene.text) lines.push(scene.text);
  (scene.cells || []).forEach(function (cell) {
    lines.push("(" + cell.c + "," + cell.r + ")  " + appearanceName(cell.appearance) + "  " + Math.round(cell.x) + "," + Math.round(cell.y));
  });
  (scene.links || []).forEach(function (link) {
    lines.push("(" + link.a.join(",") + ")-(" + link.b.join(",") + ")  " + (link.sure ? "通路确认" : "通路未确认"));
  });
  log.textContent = lines.join("\n");
}

function show(status) {
  if (!status) return;
  if (status.shot) {
    last = status;
    shot.src = status.shot;
    drawOverlay(status);
  } else if (last) {
    last.text = status.text || last.text;
  }
  writeLog(status.shot ? status : (last || status));
}

desk.lastShot().then(show);
desk.onStatus(show);
