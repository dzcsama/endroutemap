var selectedId = "";
var selectedName = "";
var video = document.createElement("video");
var canvas = document.createElement("canvas");
var canvasCtx = canvas.getContext("2d", { willReadFrequently: true });

video.muted = true;
video.setAttribute("playsinline", "");
video.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none";
document.body.appendChild(video);

var windows = document.getElementById("windows");
var statusLine = document.getElementById("status");

/* 名字里带明日方舟的窗口不止游戏本体. 优先精确名字, 避开浏览器. */
function windowRank(name) {
  if (name.indexOf("树海路引") >= 0) return 100;
  var score = 50;
  if (name === "明日方舟" || name === "Arknights") score = 0;
  else if (name.indexOf("明日方舟") >= 0) score = 2;
  else if (name.indexOf("Arknights") >= 0) score = 3;
  if (/Chrome|Edge|Firefox|Cursor|浏览器/.test(name)) score += 20;
  return score;
}

function rememberSelection() {
  var option = windows.options[windows.selectedIndex];
  selectedId = option ? option.value : "";
  selectedName = option ? option.textContent : "";
  if (selectedName) statusLine.textContent = "当前选择: " + selectedName;
}

function refresh() {
  desk.listWindows().then(function (list) {
    windows.innerHTML = "";
    var best = -1;
    var bestScore = 50;
    list.forEach(function (item, index) {
      var option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.name;
      windows.appendChild(option);
      var score = windowRank(item.name);
      if (score < bestScore) {
        bestScore = score;
        best = index;
      }
    });
    if (best >= 0) windows.selectedIndex = best;
    else if (windows.options.length) windows.selectedIndex = 0;
    rememberSelection();
  });
}

windows.addEventListener("change", rememberSelection);

function sampleHash() {
  var data = canvasCtx.getImageData(0, 0, canvas.width, canvas.height).data;
  const pixels = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  let hash = 2166136261;
  for (let i = 0; i < pixels.length; i++) hash = Math.imul(hash ^ pixels[i], 16777619);
  return canvas.width + "x" + canvas.height + "/" + hash;
}

function readFrame(frameHash, source = video) {
  const w = source.videoWidth || source.width;
  const h = source.videoHeight || source.height;
  const scale = Math.min(1, 960 / w, 1200 / h);
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  canvas.width = width;
  canvas.height = height;
  canvasCtx.imageSmoothingQuality = "high";
  canvasCtx.drawImage(source, 0, 0, width, height);
  var hash = sampleHash();
  var payload = hash === frameHash
    ? { same: true, width: width, height: height }
    : { png: canvas.toDataURL("image/png"), width: width, height: height };
  return { hash, payload };
}

const picker = document.getElementById("image-file");
const importButton = document.getElementById("import");
let revision = 0;
importButton.onclick = () => picker.click();
picker.onchange = async () => {
  const file = picker.files[0];
  picker.value = "";
  if (!file || importButton.disabled) return;
  const current = ++revision;
  showReport({map:false,text:"正在分析本地截图…"});
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (current !== revision) return;
    const {payload} = readFrame("",bitmap);
    await desk.inspectImage(payload.png);
  } catch {
    if (current === revision) showReport({map:false,text:"无法分析截图，请选择完整的 PNG、JPEG 或 WebP 图片。"});
  } finally {
    bitmap?.close();
  }
};

function stopCapture() {
  revision++;
  importButton.disabled = false;
  capture.stop();
  windows.classList.remove("is-hidden");
  desk.stop();
}

var capture = createCapture({
  video,
  readFrame,
  open: () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }),
  send: payload => desk.frame(payload),
  onEnd(name, error) {
    stopCapture();
    statusLine.textContent = error
      ? "没有采到 " + name + ". " + error.message
      : "窗口采集中断. 来源: " + name;
  }
});

document.getElementById("refresh").addEventListener("click", refresh);
document.getElementById("start").addEventListener("click", function () {
  rememberSelection();
  if (!selectedId) {
    statusLine.textContent = "还没有选择窗口.";
    return;
  }
  revision++;
  importButton.disabled = true;
  windows.classList.add("is-hidden");
  desk.arm(selectedId, selectedName);
  capture.start(selectedName);
});
document.getElementById("stop").addEventListener("click", stopCapture);
document.getElementById("debug-open").addEventListener("click", function () { desk.openDebug(); });

var map = document.getElementById("map");
var lastMap = null;
var lastKey = "";

var ICON = {
  "作战": "icons/combat.png",
  "紧急作战": "icons/emergency-combat.png",
  "险路尽头": "icons/danger-end.png",
  "险路恶敌": "icons/danger-enemy.png",
  "险路小径": "icons/danger-path.png",
  "应急助力": "icons/emergency-aid.png",
  "不期而遇": "icons/encounter.png",
  "命运所指": "icons/fate-choice.png",
  "先行一步": "icons/first-step.png",
  "失与得": "icons/gain-loss.png",
  "狭路相逢": "icons/narrow-meet.png",
  "羽瞰点": "icons/overlook.png",
  "诡意行商": "icons/rogue-trader.png",
  "安全的角落": "icons/safe-corner.png",
  "秘境行商": "icons/secret-trader.png",
  "“居民”据点": "icons/settlement.png",
  "曲折密道": "icons/winding-path.png",
  "得偿所愿": "icons/wish.png",
  "误入奇境": "icons/wrong-turn.png"
};

function cellClass(node) {
  if (node.label === "起点") return "is-start";
  if (node.label === "险路尽头") return "is-end";
  if (node.label === "作战") return "is-combat";
  if (node.label === "紧急作战") return "is-emergency";
  if (node.label === "诡意行商") return "is-shop";
  if (node.groups && node.groups.length === 1 && node.groups[0].name === "凶戾") return "is-unknown is-combat";
  if (node.label === "未知") return "is-unknown";
  return "is-miss";
}

function drawLinks(links, cells) {
  var svg = map.querySelector(".map-links");
  if (!svg) return;
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  var origin = map.getBoundingClientRect();
  svg.setAttribute("width", String(map.scrollWidth));
  svg.setAttribute("height", String(map.scrollHeight));
  (links || []).forEach(function (link) {
    var a = cells[link.a[0] + "," + link.a[1]];
    var b = cells[link.b[0] + "," + link.b[1]];
    if (!a || !b) return;
    var ar = a.getBoundingClientRect();
    var br = b.getBoundingClientRect();
    var x1 = ar.left + ar.width / 2 - origin.left + map.scrollLeft;
    var y1 = ar.top + ar.height / 2 - origin.top + map.scrollTop;
    var x2 = br.left + br.width / 2 - origin.left + map.scrollLeft;
    var y2 = br.top + br.height / 2 - origin.top + map.scrollTop;
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    /* 线端离开图标一段, 通路留在两格之间. */
    var gap = 30;
    if (len < gap * 2 + 8) gap = Math.max(8, (len - 8) / 2);
    var ux = dx / len;
    var uy = dy / len;
    var line = document.createElementNS(svg.namespaceURI, "line");
    if (link.observed) line.classList.add("observed");
    line.setAttribute("x1", String(x1 + ux * gap));
    line.setAttribute("y1", String(y1 + uy * gap));
    line.setAttribute("x2", String(x2 - ux * gap));
    line.setAttribute("y2", String(y2 - uy * gap));
    svg.appendChild(line);
  });
}

var detail = document.getElementById("map-detail");
let selectedCell = "";
const oddsText = document.getElementById("odds-result");
const defaultOdds = "选择事件查看可行分配占比，实际掉率未知。";

function showDetail(node) {
  if (!node) {
    detail.textContent = "点击节点查看依据和距起点的最短步数";
    return;
  }
  const step = node.distance == null ? "距离未知" : "距起点 " + node.distance + " 步";
  const title = document.createElement("strong");
  title.textContent = node.label + "  ·  " + step;
  const note = document.createElement("span");
  note.textContent = "相对起点 (" + node.dc + ", " + node.dr + ")  ·  " + node.source +
    (node.observed ? "" : "  ·  截图未读到该格");
  detail.replaceChildren(title,note);
  for (const group of node.groups || []) {
    const row = document.createElement("div");
    row.textContent = group.name + "  ·  " + group.list.join("、");
    detail.appendChild(row);
  }
}

/* 只把单独的诡秘未知拿来查. 凶戾不在这里. */
function mysteryList(node) {
  var list = [];
  if (!node || node.label !== "未知" || !node.groups || node.groups.length !== 1) return list;
  if (node.groups[0].name !== "诡秘") return list;
  node.groups[0].list.forEach(function (name) {
    if (list.indexOf(name) < 0) list.push(name);
  });
  return list;
}

function nodeKey(node) {
  return node.c + "," + node.r;
}

var pickedEvent = "";

function mysterySlots(status) {
  var slots = [];
  (status.nodes || []).forEach(function (node) {
    var list = mysteryList(node);
    if (!list.length) return;
    slots.push({ key: nodeKey(node), list: list });
  });
  return slots;
}

function paintOdds(eventName, marks) {
  var src = ICON[eventName];
  map.querySelectorAll(".map-cell").forEach(function (cell) {
    var old = cell.querySelector(".map-odds");
    if (old) cell.removeChild(old);
    var percent = marks[cell.dataset.key];
    if (!percent) return;
    cell.classList.add("is-odds");
    var img = cell.querySelector(".map-icon");
    if (img && src) {
      img.src = src;
    }
    var badge = document.createElement("p");
    badge.className = "map-odds";
    badge.textContent = percent;
    cell.appendChild(badge);
  });
}

function showEvent(eventName) {
  var result = document.getElementById("odds-result");
  if (!lastMap) return;
  const snapshot = lastMap;
  var slots = mysterySlots(lastMap);
  desk.odds({
    floor: lastMap.floor,
    seen: lastMap.seen || {},
    slots: slots,
    event: eventName
  }).then(function (out) {
    if (snapshot !== lastMap || pickedEvent !== eventName) return;
    if (!out.ok) {
      result.textContent = out.reason;
      return;
    }
    paintOdds(eventName, out.marks || {});
    result.textContent = eventName + "  ·  可行分配等权计算，实际掉率未知。";
  });
}

function fillEventIcons(status) {
  var bar = document.getElementById("odds-icons");
  if (!bar) return;
  var names = [];
  mysterySlots(status).forEach(function (slot) {
    slot.list.forEach(function (name) {
      if (ICON[name] && names.indexOf(name) < 0) names.push(name);
    });
  });
  if (pickedEvent && names.indexOf(pickedEvent) < 0) pickedEvent = "";
  bar.innerHTML = "";
  names.forEach(function (name) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "odds-pick";
    button.title = name;
    button.setAttribute("aria-label", name);
    if (name === pickedEvent) button.classList.add("is-on");
    var img = document.createElement("img");
    img.src = ICON[name];
    img.alt = "";
    button.appendChild(img);
    button.addEventListener("click", function () {
      pickedEvent = pickedEvent === name ? "" : name;
      drawMap(lastMap);
    });
    bar.appendChild(button);
  });
  if (pickedEvent) showEvent(pickedEvent);
}

function drawMap(status) {
  if (lastMap?.layoutId !== status.layoutId) {
    selectedCell = "";
    pickedEvent = "";
    map.scrollLeft = 0;
  }
  lastMap = status;
  map.replaceChildren();
  oddsText.textContent = defaultOdds;
  showDetail(null);
  map.style.gridTemplateColumns = "repeat(" + (status.cols || 1) + ", 56px)";
  var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "map-links");
  map.appendChild(svg);
  var cells = {};
  (status.nodes || []).forEach(function (node) {
    if (node.c == null || node.r == null) return;
    var cell = document.createElement("button");
    cell.type = "button";
    cell.className = "map-cell " + cellClass(node);
    cell.style.gridColumn = String(node.c + 1);
    cell.style.gridRow = String(node.r + 1);
    if (node.label === "起点") {
      var ring = document.createElement("div");
      ring.className = "map-start";
      cell.appendChild(ring);
    } else if (node.label === "林间空地") {
      var clearing = document.createElement("div");
      clearing.className = "map-clearing";
      cell.appendChild(clearing);
    } else if (node.label === "人物") {
      var here = document.createElement("div");
      here.className = "map-player";
      cell.appendChild(here);
    } else if (node.label === "未知") {
      const mystery = node.groups.length === 1 && node.groups[0].name === "诡秘";
      const ferocity = node.groups.length === 1 && node.groups[0].name === "凶戾";
      if (mystery || ferocity) {
        const icon = document.createElement("img");
        icon.className = "map-icon";
        icon.src = mystery ? "icons/unknown-mystery.png" : "icons/unknown-ferocity.png";
        icon.alt = "";
        cell.appendChild(icon);
      } else cell.textContent = "?";
    } else if (ICON[node.label]) {
      var img = document.createElement("img");
      img.className = "map-icon";
      img.src = ICON[node.label];
      img.alt = "";
      cell.appendChild(img);
    }
    if (!cell.childNodes.length) cell.textContent = "?";
    if (!node.observed) cell.classList.add("unseen");
    const caption = document.createElement("span");
    caption.className = "node-label";
    caption.textContent = node.source === "规则推断" ? "推测·" + node.label :
      node.label === "未知" ? node.candidates.length + " 个候选" : node.label;
    cell.appendChild(caption);
    cell.title = node.label + " · " + node.source + (node.observed ? "" : " · 未观测");
    cell.dataset.key = nodeKey(node);
    if (cell.dataset.key === selectedCell) {
      cell.classList.add("is-pick");
      showDetail(node);
    }
    cell.addEventListener("click", function () {
      selectedCell = cell.dataset.key;
      map.querySelectorAll(".map-cell").forEach(function (item) { item.classList.remove("is-pick"); });
      cell.classList.add("is-pick");
      showDetail(node);
    });
    cells[node.c + "," + node.r] = cell;
    map.appendChild(cell);
  });
  requestAnimationFrame(function () { if (svg.isConnected) drawLinks(status.links, cells); });
  fillEventIcons(status);
}

function showReport(status) {
  statusLine.textContent = status.text || "";
  if (status.map === false || !status.nodes?.length) {
    lastKey = "";
    lastMap = null;
    pickedEvent = "";
    selectedCell = "";
    map.replaceChildren();
    detail.replaceChildren();
    oddsText.textContent = "";
    document.getElementById("odds-icons").replaceChildren();
    return;
  }
  const key = JSON.stringify([status.layoutId,status.nodes,status.links,status.seen]);
  if (key === lastKey) return;
  lastKey = key;
  drawMap(status);
}

window.addEventListener("resize", function () {
  if (!lastMap) return;
  drawMap(lastMap);
});
desk.onStatus(showReport);
refresh();

var hiddenBox = document.getElementById("hidden-box");
var hiddenResult = document.getElementById("hidden-result");
var hiddenName = document.getElementById("hidden-name");
var hiddenList = document.getElementById("hidden-list");

function fillHiddenList(names) {
  hiddenList.innerHTML = "";
  var typed = hiddenName.value.replace(/\s/g, "");
  if (!names || !names.length || (names.length === 1 && names[0] === typed)) {
    hiddenList.classList.add("is-hidden");
    return;
  }
  names.forEach(function (name) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "hidden-item";
    button.textContent = name;
    button.addEventListener("click", function () {
      hiddenName.value = name;
      hiddenList.classList.add("is-hidden");
      loadHidden(name);
    });
    hiddenList.appendChild(button);
  });
  hiddenList.classList.remove("is-hidden");
}

document.getElementById("hidden-open").addEventListener("click", function () {
  hiddenBox.classList.toggle("is-hidden");
});
function loadHidden(name) {
  desk.hidden(name).then(function (text) {
    hiddenResult.textContent = text || "";
  });
}

hiddenName.addEventListener("input", function () {
  desk.hiddenSearch(hiddenName.value).then(fillHiddenList);
  loadHidden(hiddenName.value);
});
