"use strict";
const { id, el } = ui;
const board = createBoard();
const picker = id("image-file"),
  windows = id("windows");
let mode = "home",
  paused = false,
  session = 0,
  refreshId = 0,
  atlasData = null;
let toastTimer,
  deferred = null;
function notify(text) {
  id("toast").textContent = text;
  id("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (id("toast").hidden = true), 3800);
}
function sourceState(message = "") {
  id("start").disabled = !windows.value;
  id("home-note").hidden = !message;
  id("home-note").textContent = message;
}
async function refresh() {
  const ticket = ++refreshId;
  const last = windows.value;
  id("refresh").disabled = true;
  sourceState();
  id("start").disabled = true;
  windows.disabled = true;
  try {
    const list = await desk.listWindows();
    if (ticket !== refreshId) return;
    const selected = routes.chooseWindow(list, last);
    windows.replaceChildren(new Option(list.length ? "选择游戏窗口" : "未找到可采集窗口", ""));
    for (const item of list) windows.add(new Option(item.name, item.id));
    windows.value = selected?.id || "";
    windows.disabled = !list.length;
    sourceState(list.length ? "" : "请启动游戏后刷新，或直接导入截图。");
  } catch {
    windows.replaceChildren(new Option("未获取到窗口", ""));
    sourceState("读取窗口失败，请检查录屏权限后刷新。");
  } finally {
    if (ticket === refreshId) id("refresh").disabled = false;
  }
}
windows.onchange = () => sourceState();
id("refresh").onclick = refresh;
function wait(title, detail = "") {
  board.clear();
  id("empty-title").textContent = title;
  id("notice").textContent = detail;
}
function enter(next, name = "") {
  if (mode === "image") desk.stop().catch(() => notify("未能清除调试画面。"));
  deferred = null;
  mode = next;
  paused = false;
  id("pause").textContent = "暂停识别";
  id("pause").setAttribute("aria-pressed", "false");
  document.body.classList.toggle("in-map", next !== "home");
  id("home").hidden = next !== "home";
  id("workspace").hidden = next === "home";
  id("source-mode").textContent = { live: "实时识别", image: "本地截图", atlas: "地图图鉴" }[mode] || "";
  id("source-name").textContent = name;
  id("source-name").title = name;
  id("pause").hidden = mode !== "live";
  id("atlas-tools").hidden = mode !== "atlas";
  id("atlas").disabled = mode === "live";
  id("atlas").setAttribute("aria-pressed", mode === "atlas");
  id("replace").hidden = mode === "live";
  id("replace").lastElementChild.textContent = mode === "image" ? "重新导入" : "导入截图";
  id("stop").lastElementChild.textContent = mode === "live" ? "停止采集" : "返回";
  id("toast").hidden = true;
  wait("正在识别…", "请保持游戏地图完整可见");
}
function showReport(result) {
  if (mode === "live") {
    id("source-name").textContent = result?.holdReason || id("source-name").title;
    id("source-mode").textContent = "实时识别";
  }
  if (!result?.nodes?.length) {
    wait(
      mode === "live" ? "等待地图画面" : "暂未定位布局",
      result?.text || "请使用完整的第 1 至 4 层地图截图。",
    );
    return;
  }
  board.render(result);
}
const video = document.createElement("video");
const canvas = document.createElement("canvas");
const detailCanvas = document.createElement("canvas");
const canvasCtx = canvas.getContext("2d", { willReadFrequently: true });

video.muted = true;
video.setAttribute("playsinline", "");
video.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none";
document.body.appendChild(video);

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
  var payload =
    hash === frameHash
      ? { same: true, width: width, height: height }
      : { png: canvas.toDataURL("image/png"), width: width, height: height };
  // 同一帧保留一份高分辨率画面供标签和人物复核，网格继续走 960 宽的小图。
  if (!payload.same && scale < 1) {
    const ratio = Math.min(1, 2560 / w, 1600 / h);
    detailCanvas.width = Math.round(w * ratio);
    detailCanvas.height = Math.round(h * ratio);
    const ctx = detailCanvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, detailCanvas.width, detailCanvas.height);
    payload.detail = detailCanvas.toDataURL("image/jpeg", 0.96);
  }
  return { hash, payload };
}

const capture = createCapture({
  video,
  readFrame,
  open: () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }),
  send: (payload) => desk.frame(payload),
  onEnd(name, error) {
    home();
    notify(error ? "采集失败，请检查窗口与录屏权限。" : "采集已中断，请重新选择窗口。");
  },
});
function home() {
  session++;
  if (mode === "live") {
    capture.stop();
    desk.stop().catch(() => notify("停止采集失败，请关闭程序。"));
  }
  detailCanvas.width = detailCanvas.height = 0;
  enter("home");
  refresh();
}
id("start").onclick = () => {
  if (!windows.value || mode !== "home") return;
  const name = windows.selectedOptions[0].textContent;
  session++;
  enter("live", name);
  try {
    desk.arm(windows.value, name);
    capture.start(name);
  } catch {
    home();
    notify("启动失败，请刷新后重试。");
  }
};
id("stop").onclick = home;
id("pause").onclick = () => {
  paused = !paused;
  capture.setPaused(paused);
  if (!paused && deferred) {
    showReport(deferred);
    deferred = null;
  }
  id("pause").textContent = paused ? "继续识别" : "暂停识别";
  id("pause").setAttribute("aria-pressed", paused);
  id("source-mode").textContent = paused ? "画面已暂停" : "实时识别";
};
desk.onStatus((result) => {
  if (mode !== "live") return;
  if (paused) deferred = result;
  else showReport(result);
});
async function inspect(file) {
  if (!file) return;
  if (mode === "live") {
    notify("请先停止实时采集。");
    return;
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    notify("请使用 PNG、JPEG 或 WebP 图片。");
    return;
  }
  const ticket = ++session;
  enter("image", file.name || "剪贴板");
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (ticket !== session) return;
    const { payload } = readFrame("", bitmap);
    const result = await desk.inspectImage(payload.png, payload.detail);
    if (ticket === session) showReport(result);
  } catch {
    if (ticket === session) wait("截图读取失败", "请检查图片是否完整，或重新导入。");
  } finally {
    bitmap?.close();
  }
}
id("import").onclick = id("replace").onclick = () => picker.click();
picker.onchange = () => {
  const file = picker.files[0];
  picker.value = "";
  inspect(file);
};
const dialogOpen = () => !!document.querySelector("dialog[open]");
window.addEventListener("paste", (e) => {
  if (!dialogOpen() && e.clipboardData.files.length) {
    e.preventDefault();
    inspect(e.clipboardData.files[0]);
  }
});
window.addEventListener("dragover", (e) => {
  e.preventDefault();
  if (!dialogOpen() && mode !== "live" && e.dataTransfer.types.includes("Files")) id("drop").hidden = false;
});
window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) id("drop").hidden = true;
});
window.addEventListener("drop", (e) => {
  e.preventDefault();
  id("drop").hidden = true;
  if (!dialogOpen()) inspect(e.dataTransfer.files[0]);
});
window.addEventListener("keydown", (e) => {
  if (dialogOpen()) return;
  if (e.key === "Escape" && mode !== "home") board.deselect();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o" && mode !== "live") {
    e.preventDefault();
    picker.click();
  }
});
id("atlas").onclick = async () => {
  if (mode === "atlas") {
    home();
    return;
  }
  if (mode === "live") return;
  const ticket = ++session;
  enter("atlas");
  wait("载入图鉴…");
  try {
    const data = atlasData || (await desk.atlas());
    if (ticket !== session) return;
    if (!atlasData) {
      atlasData = data;
      for (const floor of new Set(data.map((item) => item.floor)))
        id("floor").add(new Option("第 " + floor + " 层", floor));
    }
    fillLayouts();
  } catch {
    if (ticket === session) wait("无法载入布局", "请检查布局文件是否完整。");
  }
};
function fillLayouts() {
  const last = id("layout").value;
  id("layout").replaceChildren();
  const list = atlasData.filter((item) => item.floor === Number(id("floor").value));
  for (const item of list) id("layout").add(new Option("布局 " + item.layoutId, item.layoutId));
  if (list.some((item) => item.layoutId === last)) id("layout").value = last;
  id("layout").onchange();
}
id("floor").onchange = fillLayouts;
id("layout").onchange = () => showReport(atlasData.find((item) => item.layoutId === id("layout").value));

id("debug-open").onclick = () => desk.openDebug().catch(() => notify("调试窗口打开失败。"));
id("pin").onclick = async () => {
  const pinned = id("pin").getAttribute("aria-pressed") === "true";
  try {
    const value = await desk.pin(!pinned);
    id("pin").setAttribute("aria-pressed", value);
    notify(value ? "窗口已置顶" : "已取消置顶");
  } catch {
    notify("无法设置窗口置顶。");
  }
};
for (const b of document.querySelectorAll(".close")) b.onclick = () => b.closest("dialog").close();
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.onclick = (e) => {
    const r = dialog.getBoundingClientRect();
    if (
      e.target === dialog &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      dialog.close();
  };
}
id("help").onclick = () => id("instructions").showModal();
const hiddenName = id("hidden-name"),
  hiddenList = id("hidden-list"),
  hiddenResult = id("hidden-result");
let searchId = 0;
id("hidden-open").onclick = () => {
  id("hidden-box").showModal();
  hiddenName.select();
  lookup();
};
async function lookup() {
  const ticket = ++searchId;
  const name = hiddenName.value.trim();
  hiddenList.replaceChildren();
  hiddenResult.textContent = name ? "查询中…" : "选择关卡，对照基础敌人数判断是否可能出现隐藏敌人。";
  try {
    const hits = name ? await desk.hiddenSearch(name) : ["猎犬病原", "遗忘时间", "无主地", "灌水贤者"];
    if (ticket !== searchId) return;
    if (name && hits.length <= 1) {
      const text = await desk.hidden(name);
      if (ticket === searchId) hiddenResult.textContent = text;
      return;
    }
    if (name) hiddenResult.textContent = "找到 " + hits.length + " 个关卡，请选择。";
    for (const title of hits) {
      const b = el("button", "stage", title);
      b.onclick = () => {
        hiddenName.value = title;
        lookup();
      };
      hiddenList.append(b);
    }
  } catch {
    if (ticket === searchId) hiddenResult.textContent = "关卡查询失败。";
  }
}
hiddenName.oninput = lookup;
hiddenName.onkeydown = (e) => {
  if (e.key === "Enter" && !e.isComposing) hiddenList.firstElementChild?.click();
};
refresh();
