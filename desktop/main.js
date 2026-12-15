const { app, BrowserWindow, desktopCapturer, ipcMain, nativeImage, session } = require("electron");
const path = require("path");
const crypto = require("crypto");
const rules = require("./lib/rules");
const see = require("./lib/see");
const report = require("./lib/report");
const words = require("./lib/words");
const hidden = require("./lib/hidden");

let win;
let debugWin = null;
let timer = null;
let running = false;
let sourceId = "";
let sourceName = "";
let lastHash = "";
let lastShot = null;
let lockedReport = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 860,
    title: "树海路引",
    icon: path.join(__dirname, "build", "icon.ico"),
    backgroundColor: "#070b0c",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, "index.html"));
  win.on("closed", function () {
    running = false;
    if (timer) clearTimeout(timer);
  });
}

function send(status) {
  if (win && !win.isDestroyed()) win.webContents.send("status", status);
}

/* 调试窗口才接收截图. 主界面不带画面, 避免每秒传一张图. */
function sendDebug(status) {
  if (debugWin && !debugWin.isDestroyed()) debugWin.webContents.send("status", status);
}

function openDebug() {
  if (debugWin && !debugWin.isDestroyed()) {
    debugWin.focus();
    return true;
  }
  debugWin = new BrowserWindow({
    width: 1000,
    height: 760,
    title: "树海路引调试",
    icon: path.join(__dirname, "build", "icon.ico"),
    backgroundColor: "#070b0c",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  debugWin.loadFile(path.join(__dirname, "debug.html"));
  debugWin.on("closed", function () { debugWin = null; });
  return true;
}

/* 枚举窗口时的缩略图在 Windows 上经常不是目标程序的画面. 采集改走所选窗口. */
function installCapture() {
  session.defaultSession.setPermissionCheckHandler(function (_webContents, permission) {
    return permission === "display-capture" || permission === "media";
  });
  session.defaultSession.setPermissionRequestHandler(function (_webContents, permission, callback) {
    callback(permission === "display-capture" || permission === "media");
  });
  session.defaultSession.setDisplayMediaRequestHandler(function (_request, callback) {
    desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: { width: 0, height: 0 },
      fetchWindowIcons: false
    }).then(function (sources) {
      var source = null;
      sources.forEach(function (item) {
        if (item.id === sourceId) source = item;
      });
      if (!source && sourceName) {
        sources.forEach(function (item) {
          if (item.name === sourceName) source = item;
        });
      }
      if (!source) {
        callback({});
        return;
      }
      callback({ video: { id: source.id, name: source.name } });
    }).catch(function () {
      callback({});
    });
  });
}

function note(text) {
  var status = { text: "来源: " + (sourceName || "未选择") + ". " + text };
  send(status);
  sendDebug(status);
}

function acceptFrame(payload) {
  if (!running) return 1000;
  if (!payload || payload.same) {
    note("画面没有变化. 跳过识别. " + (payload && payload.width ? payload.width + "x" + payload.height : ""));
    return 1000;
  }
  var image = nativeImage.createFromDataURL(payload.png);
  if (!image || image.isEmpty()) {
    note("没有采到画面. 请确认窗口没有最小化.");
    return 2000;
  }
  var png = image.toPNG();
  var hash = crypto.createHash("sha1").update(png).digest("hex");
  var size = image.getSize();
  if (hash === lastHash) {
    note("画面没有变化. 跳过识别. " + size.width + "x" + size.height);
    return 1000;
  }
  lastHash = hash;
  var bgra = image.toBitmap();
  var scene = see.readScene(bgra, size.width, size.height);
  if (scene.map) {
    var titled = words.apply(bgra, size.width, size.height, scene.cells);
    /* 顶部区域名定层数. 读不到时仍用原来的罗马数字. */
    if (titled) {
      scene.floor = titled;
      scene.floorMark = titled;
    }
  }
  if (!scene.map) {
    lockedReport = null;
    var missed = "来源: " + (sourceName || "未选择") + ". " + (scene.text || "没有确认是黑流树海地图.");
    send({ map: false, text: missed, nodes: [] });
    lastShot = {
      text: missed,
      shot: "data:image/png;base64," + png.toString("base64"),
      shotWidth: size.width,
      shotHeight: size.height,
      scene: scene
    };
    sendDebug(lastShot);
    return 2000;
  }
  if (lockedReport && scene.floor === lockedReport.floor) scene.layoutId = lockedReport.layoutId;
  var result = report.buildReport(scene);
  if (lockedReport && result.layoutId && result.layoutId === lockedReport.layoutId) {
    report.keepKnown(lockedReport, result);
  }
  var clean = result.layoutId && result.nodes.every(function (node) {
    return node.label !== "类型未认出";
  });
  var sameFloor = lockedReport && result.floor === lockedReport.floor;
  var better = !lockedReport || !sameFloor || result.nodes.length >= lockedReport.nodes.length;
  if (clean && better) {
    result.text += " 布局已锁定.";
    result.text = "来源: " + (sourceName || "未选择") + ". " + result.text;
    lockedReport = result;
    send(result);
  } else if (lockedReport) {
    send(lockedReport);
    result = lockedReport;
  } else {
    result.text = "来源: " + (sourceName || "未选择") + ". " + (result.text || "");
    send(result);
  }
  lastShot = {
    text: result.text,
    shot: "data:image/png;base64," + png.toString("base64"),
    shotWidth: size.width,
    shotHeight: size.height,
    scene: {
      map: scene.map,
      text: scene.text,
      floor: scene.floor,
      cols: scene.cols,
      rows: scene.rows,
      cells: scene.cells,
      links: scene.links
    }
  };
  sendDebug(lastShot);
  return result.wait || 1000;
}

ipcMain.handle("list-windows", async function () {
  const sources = await desktopCapturer.getSources({
    types: ["window"],
    thumbnailSize: { width: 0, height: 0 },
    fetchWindowIcons: false
  });
  return sources.map(function (item) {
    return { id: item.id, name: item.name };
  });
});

ipcMain.on("arm-capture", function (event, payload) {
  sourceId = payload && payload.id ? payload.id : "";
  sourceName = payload && payload.name ? payload.name : "";
  lastHash = "";
  lockedReport = null;
  running = true;
  if (timer) clearTimeout(timer);
  note("开始采集.");
  event.returnValue = true;
});

ipcMain.handle("frame", function (_event, payload) {
  try {
    return acceptFrame(payload);
  } catch (err) {
    note("截图失败. " + err.message);
    return 2000;
  }
});

ipcMain.handle("stop", function () {
  running = false;
  lockedReport = null;
  if (timer) clearTimeout(timer);
  note("已停止.");
  return true;
});

ipcMain.handle("trial", function (_event, input) {
  return rules.candidates(input);
});

ipcMain.handle("odds", function (_event, input) {
  return rules.mysterySpread(input || {});
});

ipcMain.handle("open-debug", function () {
  return openDebug();
});

ipcMain.handle("hidden", function (_event, input) {
  var body = input || {};
  return hidden.show(body.name);
});

ipcMain.handle("hidden-search", function (_event, input) {
  var body = input || {};
  return hidden.search(body.name);
});

ipcMain.handle("last-shot", function () {
  return lastShot;
});

app.setName("树海路引");
app.whenReady().then(function () {
  installCapture();
  createWindow();
});
app.on("window-all-closed", function () { app.quit(); });
