"use strict";
const { id, el, svg } = ui;
const names = {
  start: "亮色标记",
  end: "尽头色",
  clearing: "林间空地",
  "purple-ferocity": "紫色凶戾",
  "unknown-mystery": "未知的诡秘",
};
let frozen = false,
  current = null,
  selected = "",
  received = false;
function toggle(control, pressed) {
  id(control).setAttribute("aria-pressed", pressed);
}
for (const [control, group] of [
  ["lines", "links"],
  ["points", "centers"],
]) {
  id(control).onclick = () => {
    toggle(control, id(group).classList.toggle("off") === false);
  };
}
function showLog(active) {
  toggle("cell-tab", !active);
  toggle("log-tab", active);
  id("cells").hidden = active;
  id("debug-log").hidden = !active;
}
id("cell-tab").onclick = () => showLog(false);
id("log-tab").onclick = () => showLog(true);
function freeze(value) {
  frozen = value;
  toggle("freeze", value);
  id("freeze").textContent = value ? "恢复更新" : "冻结画面";
  if (!value) draw(current);
}
id("freeze").onclick = () => freeze(!frozen);
function draw(status) {
  const scene = status?.scene || {},
    cells = scene.cells || [],
    links = scene.links || [];
  const nodes = id("cells"),
    centers = id("centers"),
    paths = id("links");
  const exists = !!status?.shot;
  const scroll = nodes.scrollTop;
  const width = status?.shotWidth,
    height = status?.shotHeight;
  nodes.replaceChildren();
  centers.replaceChildren();
  paths.replaceChildren();
  id("placeholder").hidden = exists;
  id("freeze").disabled = !exists;
  id("state").textContent = [status?.source, status?.text].filter(Boolean).join("　·　") || "等待画面";
  id("state").title = id("state").textContent;
  id("resolution").textContent = exists ? width + " × " + height : "";
  const log = [status?.source, status?.text, id("resolution").textContent, scene.text].filter(Boolean);
  if (!exists) {
    id("shot").removeAttribute("href");
    selected = "";
  } else {
    id("preview").setAttribute("viewBox", "0 0 " + width + " " + height);
    const image = id("shot");
    image.setAttribute("width", width);
    image.setAttribute("height", height);
    image.setAttribute("href", status.shot);
    if (scene.cols) log.push("网格 " + scene.cols + " × " + scene.rows + "　层 " + (scene.floor || "未知"));
  }
  const byKey = new Map(cells.map((c) => [[c.c, c.r].join(), c]));
  if (!byKey.has(selected)) selected = "";
  if (!cells.length) nodes.append(el("p", "muted", "暂无节点"));
  for (const [key, c] of byKey) {
    const name = (c.player ? "人物 · " : "") + (c.text || c.icon || names[c.appearance] || "未分色") + (c.readBy ? " · " + c.readBy : "");
    const pos = Math.round(c.x) + ", " + Math.round(c.y);
    log.push("(" + key + ") " + name + "　" + pos);
    const group = svg("g", { "data-key": key });
    const label = svg("text", { x: c.x + 10, y: c.y - 9 });
    label.textContent = (c.player ? "◆ " : "") + key;
    group.append(svg("circle", { cx: c.x, cy: c.y, r: 8 }), label);
    centers.append(group);
    const row = el("button", "cell-row");
    row.append(el("small", "", key), el("span", "", name), el("small", "", pos));
    const mark = () => {
      group.classList.toggle("focused", key === selected);
      row.setAttribute("aria-pressed", key === selected);
    };
    mark();
    group.onclick = row.onclick = () => {
      if (id("centers").classList.contains("off")) id("points").click();
      selected = selected === key ? "" : key;
      nodes.querySelector("[aria-pressed=true]")?.setAttribute("aria-pressed", "false");
      centers.querySelector(".focused")?.classList.remove("focused");
      mark();
      showLog(false);
      row.scrollIntoView({ block: "nearest" });
    };
    nodes.append(row);
  }
  for (const link of links) {
    const a = byKey.get(link.a.join()),
      b = byKey.get(link.b.join());
    log.push("(" + link.a.join() + ") → (" + link.b.join() + ") " + (link.sure ? "检出" : "待确认"));
    if (a && b)
      paths.append(
        svg("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: link.sure ? "sure" : "unsure" }),
      );
  }
  nodes.scrollTop = scroll;
  id("debug-log").textContent = log.join("\n") || "暂无记录";
}
function update(status) {
  current = status;
  if (!status?.shot || status.reset) freeze(false);
  else if (!frozen) draw(status);
}
draw(null);
desk.onStatus((status) => {
  received = true;
  update(status);
});
desk
  .lastShot()
  .then((status) => {
    if (!received) update(status);
  })
  .catch(() => {
    if (!received) update({ text: "读取最近画面失败" });
  });
