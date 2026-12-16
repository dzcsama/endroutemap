const { buildReport } = require("./report");

// 一次实时采集只绑定一个布局。保留画面时不把旧节点当作新观测。
function createMapSession() {
  let current = null;
  function hold(text, reason = "暂离地图，保留上次识别") {
    if (!current) return { map: false, text, nodes: [], wait: 1500 };
    return { ...current, held: true, holdReason: reason, wait: 1200 };
  }
  function observe(scene) {
    if (!scene.map) return hold(scene.text);
    const other = "地图已变化，停止后可重新识别";
    if (
      (scene.titleFloor && scene.titleFloor !== scene.floor) ||
      (current && current.floor !== scene.floor)
    ) {
      return hold("顶部区域与地图不符，请露出完整地图。", other);
    }
    const next = buildReport(scene, current);
    if (!next.layoutId) return hold(next.text);
    if (current && next.layoutId !== current.layoutId) return hold(next.text, other);
    // 裁掉标题的截图需要完整网格和多个独立可读标签。
    if (!scene.titleFloor && !(scene.gridStep && scene.cells.filter((c) => c.text).length >= 3)) {
      return hold("请露出顶部区域名或更多节点文字。");
    }
    current = { ...next, locked: true, titleFloor: scene.titleFloor || 0 };
    return current;
  }
  return {
    observe,
    hold,
    reset() {
      current = null;
    },
  };
}
module.exports = { createMapSession };
