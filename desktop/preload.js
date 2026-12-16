const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desk", {
  atlas: () => ipcRenderer.invoke("atlas"),
  pin: enabled => ipcRenderer.invoke("pin", enabled),
  listWindows: function () { return ipcRenderer.invoke("list-windows"); },
  arm: function (id, name) { return ipcRenderer.sendSync("arm-capture", { id: id, name: name }); },
  inspectImage: (png, detail) => ipcRenderer.invoke("inspect-image", png, detail),
  frame: function (payload) { return ipcRenderer.invoke("frame", payload); },
  stop: function () { return ipcRenderer.invoke("stop"); },
  trial: function (input) { return ipcRenderer.invoke("trial", input); },
  odds: function (input) { return ipcRenderer.invoke("odds", input); },
  openDebug: function () { return ipcRenderer.invoke("open-debug"); },
  hidden: function (name) { return ipcRenderer.invoke("hidden", { name: name }); },
  hiddenSearch: function (name) { return ipcRenderer.invoke("hidden-search", { name: name }); },
  lastShot: function () { return ipcRenderer.invoke("last-shot"); },
  onStatus: function (callback) {
    ipcRenderer.on("status", function (_event, status) { callback(status); });
  }
});
