function createBoard(api) {
  const { el, icon, svg, id } = ui;
  const { key } = routes;
  const ICON = {
    作战: "icons/combat.png",
    紧急作战: "icons/emergency-combat.png",
    险路尽头: "icons/danger-end.png",
    险路恶敌: "icons/danger-enemy.png",
    险路小径: "icons/danger-path.png",
    应急助力: "icons/emergency-aid.png",
    不期而遇: "icons/encounter.png",
    命运所指: "icons/fate-choice.png",
    先行一步: "icons/first-step.png",
    失与得: "icons/gain-loss.png",
    狭路相逢: "icons/narrow-meet.png",
    羽瞰点: "icons/overlook.png",
    诡意行商: "icons/rogue-trader.png",
    安全的角落: "icons/safe-corner.png",
    秘境行商: "icons/secret-trader.png",
    "“居民”据点": "icons/settlement.png",
    曲折密道: "icons/winding-path.png",
    得偿所愿: "icons/wish.png",
    误入奇境: "icons/wrong-turn.png",
  };

  const view = id("viewport"),
    map = id("map"),
    info = id("map-detail"),
    events = id("events");
  const cells = new Map();
  let data = null,
    selected = "",
    lines = [],
    zoom = 1,
    active = "",
    query = 0,
    signature = "";
  const tones = {
    起点: "origin",
    险路尽头: "exit",
    林间空地: "clearing",
    人物: "player",
    类型未定: "neutral",
  };
  function nodeImage(n) {
    let image = ICON[n.label];
    if (n.label === "未知" && n.groups.length === 1)
      image = "icons/unknown-" + (n.groups[0].name === "诡秘" ? "mystery" : "ferocity") + ".png";
    if (!image) return icon(n.label === "起点" ? "start" : "help");
    const img = el("img");
    img.src = image;
    img.alt = "";
    img.draggable = false;
    return img;
  }
  function noun(n) {
    if (n.label !== "未知") return n.label;
    return n.groups.length === 1 ? "未知的" + n.groups[0].name : "未知节点";
  }
  function step(n) {
    return n.distance == null ? "距离未知" : n.distance + " 步";
  }
  function button(text, cls, click) {
    const b = el("button", cls, text);
    b.onclick = click;
    return b;
  }
  function select(target, reveal = false) {
    selected = target;
    const path = routes.shortest(data, target);
    lines.forEach((line, i) => line.classList.toggle("path", path.includes(i)));
    for (const [k, b] of cells) b.setAttribute("aria-pressed", k === target);
    detail(path);
    if (reveal) cells.get(target)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function detail(path) {
    const n = data.nodes.find((item) => key(item) === selected);
    const ends = data.nodes
      .filter((item) => item.label === "险路尽头")
      .sort((a, b) => a.distance - b.distance);
    const scroll = info.scrollTop;
    info.replaceChildren();
    if (n) {
      const header = el("div", "node-head");
      const badge = el("span", "emblem");
      badge.append(nodeImage(n));
      const title = el("div");
      title.append(
        el("small", "", n.source + (n.observed === false && n.source !== "未观测" ? " · 截图未读到" : "")),
        el("h2", "", noun(n)),
      );
      header.append(
        badge,
        title,
        button("取消", "text-action", () => select("")),
      );
      const stats = el("div", "stats");
      for (const [label, value] of [
        ["距起点", step(n)],
        ["相对坐标", n.dc + " , " + n.dr],
      ]) {
        const item = el("div");
        item.append(el("small", "", label), el("strong", "", value));
        stats.append(item);
      }
      info.append(header, stats);
      const inferred = path.filter((i) => !data.links[i].observed).length;
      if (!data.atlas && inferred)
        info.append(el("p", "muted", "这条路线有 " + inferred + " 段小径由布局补全。"));
      if (n.source === "规则推断")
        info.append(el("p", "muted", "根据距离和事件数量推断，仍需在游戏中确认。"));
      if (n.label === "类型未定") info.append(el("p", "muted", "此处有节点，具体事件随对局变化。"));
      for (const group of n.groups) {
        info.append(el("div", "section-title", group.name + "候选 · " + group.list.length));
        const list = el("div", "choices");
        for (const name of group.list) {
          const item = el("div", "candidate", name);
          item.prepend(nodeImage({ label: name }));
          list.append(item);
        }
        info.append(list);
      }
    } else {
      const summary = el("div", "overview");
      summary.append(
        el("small", "", "LAYOUT　/　" + data.layoutId),
        el("h2", "", "第" + data.floor + "层布局"),
      );
      const count = data.nodes.filter((item) => item.observed).length;
      const text = data.atlas
        ? data.nodes.length + " 个节点　·　" + data.links.length + " 条通路"
        : "已观测 " + count + " 格　·　补全 " + (data.nodes.length - count) + " 格";
      summary.append(el("p", "", text));
      info.append(summary, el("p", "muted", "选择地图上的节点，查看从出生点出发的最短路线。"));
    }
    info.append(el("div", "section-title", "险路尽头　/　" + ends.length));
    ends.forEach((node, i) => {
      const jump = button("", "jump", () => {
        info.scrollTop = 0;
        select(key(node), true);
      });
      jump.setAttribute("aria-pressed", selected === key(node));
      jump.append(
        nodeImage(node),
        el("span", "", "尽头 " + (i + 1)),
        el("small", "", "(" + node.dc + ", " + node.dr + ")"),
        el("b", "", step(node)),
        icon("arrow"),
      );
      info.append(jump);
    });
    info.scrollTop = scroll;
  }
  function resetMarks() {
    query++;
    active = "";
    for (const b of cells.values()) {
      b.classList.remove("has-odds");
      b.querySelector(".percent")?.remove();
    }
    id("odds-result").textContent = "";
    for (const b of id("odds-icons").children) b.setAttribute("aria-pressed", "false");
  }
  async function distribution(name, b) {
    const same = active === name;
    resetMarks();
    if (same) return;
    select("");
    active = name;
    b.setAttribute("aria-pressed", "true");
    const ticket = query;
    const message = id("odds-result");
    message.textContent = "计算中…";
    try {
      const out = await api.odds({
        floor: data.floor,
        seen: data.seen || {},
        slots: routes.slots(data),
        event: name,
      });
      if (ticket !== query) return;
      if (!out.ok) {
        message.textContent = out.reason;
        return;
      }
      const results = Object.entries(out.marks);
      for (const [k, pct] of results) {
        const cell = cells.get(k);
        if (cell) {
          cell.classList.add("has-odds");
          cell.append(el("b", "percent", pct));
        }
      }
      message.textContent =
        name + "　·　" + (results.length ? "符合条件的节点 " + results.length + " 个" : "没有可行分配");
    } catch {
      if (ticket === query) message.textContent = "无法计算分布，请重试。";
    }
  }
  function tab(odds) {
    if (!odds) resetMarks();
    else if (data) select("");
    events.hidden = !odds;
    info.hidden = odds;
    id("detail-tab").setAttribute("aria-pressed", !odds);
    id("odds-tab").setAttribute("aria-pressed", odds);
  }
  id("detail-tab").onclick = () => tab(false);
  id("odds-tab").onclick = () => tab(true);
  function size() {
    if (!data || !view.clientWidth) return;
    const { cols, rows } = data;
    const pitch = Math.min(155, (view.clientWidth - 12) / cols, (view.clientHeight - 12) / rows) * zoom;
    const width = Math.round(pitch * cols),
      height = Math.round(pitch * rows);
    map.style.width = width + "px";
    map.style.height = height + "px";
    map.style.setProperty("--node", Math.round(Math.max(24, Math.min(80, pitch * 0.51))) + "px");
    map.style.setProperty("--caption", Math.max(11, Math.min(15, pitch * 0.113)) + "px");
    map.classList.toggle("compact", pitch < 70);
    id("minus").disabled = zoom <= 0.8;
    id("plus").disabled = zoom >= 2;
  }
  new ResizeObserver(size).observe(view);
  function scale(value, x = view.clientWidth / 2, y = view.clientHeight / 2) {
    if (!data) return;
    const ratioX = (view.scrollLeft + x - map.offsetLeft) / map.offsetWidth;
    const ratioY = (view.scrollTop + y - map.offsetTop) / map.offsetHeight;
    zoom = Math.max(0.8, Math.min(2, Math.round(value * 10) / 10));
    size();
    view.scrollLeft = ratioX * map.offsetWidth + map.offsetLeft - x;
    view.scrollTop = ratioY * map.offsetHeight + map.offsetTop - y;
  }
  id("plus").onclick = () => scale(zoom + 0.2);
  id("minus").onclick = () => scale(zoom - 0.2);
  id("fit").onclick = () => {
    zoom = 1;
    size();
    view.scrollTo(0, 0);
  };
  id("labels").onclick = () => {
    const off = map.classList.toggle("no-labels");
    id("labels").setAttribute("aria-pressed", !off);
  };
  view.addEventListener(
    "wheel",
    (e) => {
      if (!data) return;
      e.preventDefault();
      const rect = view.getBoundingClientRect();
      scale(zoom - Math.sign(e.deltaY) * 0.1, e.clientX - rect.left, e.clientY - rect.top);
    },
    { passive: false },
  );
  let drag = null;
  view.onpointerdown = (e) => {
    if (!data || e.button !== 0 || e.target.closest("button")) return;
    view.setPointerCapture(e.pointerId);
    drag = { x: e.clientX + view.scrollLeft, y: e.clientY + view.scrollTop };
  };
  view.onpointermove = (e) => {
    if (drag) view.scrollTo(drag.x - e.clientX, drag.y - e.clientY);
  };
  view.onlostpointercapture = () => {
    drag = null;
  };
  function clear() {
    resetMarks();
    data = null;
    selected = "";
    signature = "";
    lines = [];
    cells.clear();
    map.replaceChildren();
    info.replaceChildren(el("p", "muted", "识别成功后可查看节点和最短路线。"));
    id("odds-icons").replaceChildren();
    tab(false);
    id("odds-tab").disabled = true;
    id("floor-title").textContent = "路线图";
    id("status").textContent = "";
    map.hidden = true;
    id("empty").hidden = false;
    document.querySelector(".plot").classList.add("idle");
  }
  function render(result) {
    const sig = JSON.stringify([result.layoutId, result.atlas, result.nodes, result.links, result.seen]);
    if (signature === sig) return;
    signature = sig;
    const same = data?.layoutId === result.layoutId && !!data?.atlas === !!result.atlas;
    const eventName = same ? active : "";
    const wasOdds = same && !events.hidden;
    if (!same) {
      selected = "";
      zoom = 1;
      info.scrollTop = 0;
      view.scrollTo(0, 0);
    }
    const focused = map.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    resetMarks();
    data = result;
    const { cols, rows, nodes, links } = data;
    id("empty").hidden = true;
    map.hidden = false;
    const plot = document.querySelector(".plot");
    plot.classList.remove("idle");
    plot.classList.toggle("atlas", !!data.atlas);
    id("floor-title").textContent = "第" + data.floor + "层　" + data.layoutId;
    id("status").textContent = data.atlas
      ? "布局参考"
      : "已观测 " + nodes.filter((n) => n.observed).length + " / " + nodes.length;
    const layer = svg("svg", {
      viewBox: "0 0 " + cols * 100 + " " + rows * 100,
      class: "map-links",
      preserveAspectRatio: "none",
    });
    lines = links.map((l) => {
      const [x, y] = l.a,
        [xx, yy] = l.b;
      const line = svg("line", {
        x1: x * 100 + 50,
        y1: y * 100 + 50,
        x2: xx * 100 + 50,
        y2: yy * 100 + 50,
        class: l.observed ? "observed" : "inferred",
      });
      layer.append(line);
      return line;
    });
    map.replaceChildren(layer);
    cells.clear();
    for (const n of nodes) {
      const k = key(n);
      const cell = button("", "map-cell " + (tones[n.label] || "event"), () => {
        tab(false);
        info.scrollTop = 0;
        select(selected === k ? "" : k);
      });
      cell.dataset.key = k;
      cell.classList.toggle("unseen", n.observed === false);
      cell.style.left = ((n.c + 0.5) / cols) * 100 + "%";
      cell.style.top = ((n.r + 0.5) / rows) * 100 + "%";
      const label = noun(n);
      cell.title = label + " · " + step(n) + " · " + n.source + " (" + n.dc + ", " + n.dr + ")";
      cell.setAttribute("aria-label", cell.title);
      const face = el("span", "face");
      if (!["林间空地", "类型未定", "人物"].includes(n.label)) face.append(nodeImage(n));
      cell.append(face, el("span", "caption", label));
      if (n.source === "规则推断") cell.append(el("span", "deduced", "推"));
      cell.onkeydown = (e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        for (let i = 1; i < Math.max(rows, cols); i++) {
          const next = cells.get([n.c + i * d[0], n.r + i * d[1]].join());
          if (next) {
            next.focus();
            break;
          }
        }
      };
      cells.set(k, cell);
      map.append(cell);
    }
    size();
    const names = new Set(routes.slots(data).flatMap((s) => s.list));
    const bar = id("odds-icons");
    bar.replaceChildren();
    id("odds-tab").disabled = !!data.atlas;
    tab(wasOdds);
    select(cells.has(selected) ? selected : "");
    if (!names.size) bar.append(el("p", "muted", "没有可计算的未知诡秘节点。"));
    for (const name of names) {
      const b = button(name, "event-option", () => distribution(name, b));
      b.prepend(nodeImage({ label: name }));
      b.setAttribute("aria-pressed", "false");
      bar.append(b);
      if (eventName === name) distribution(name, b);
    }
    if (focused) cells.get(focused)?.focus({ preventScroll: true });
  }
  return {
    clear,
    render,
    deselect() {
      tab(false);
      if (data) select("");
    },
  };
}
