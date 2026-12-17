function createBoard() {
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
    guesses = true,
    signature = "";
  const tones = {
    起点: "origin",
    险路尽头: "exit",
    险路恶敌: "boss",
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
    const terminal = data.floor === 3 ? "险路恶敌" : "险路尽头";
    const ends = data.nodes
      .filter((item) => item.label === terminal)
      .sort((a, b) => a.distance - b.distance);
    const scroll = info.scrollTop;
    info.replaceChildren();
    if (data.floor === 3 && data.forecast) {
      const toggle = button("逐格推测", "guess-toggle", () => {
        guesses = !guesses;
        toggle.setAttribute("aria-pressed", guesses);
        toggle.lastElementChild.textContent = guesses ? "已开启" : "已关闭";
        previewGuesses();
      });
      toggle.setAttribute("aria-pressed", guesses);
      toggle.append(el("span", "", guesses ? "已开启" : "已关闭"));
      info.append(toggle);
      if (data.forecast.reason) info.append(el("p", "muted", data.forecast.reason));
    }
    if (n) {
      const header = el("div", "node-head");
      const badge = el("span", "emblem");
      badge.append(nodeImage(n));
      const title = el("div");
      title.append(
        el(
          "small",
          "",
          (n.player ? "人物所在格 · " : "") +
            (n.source === "文字" ? n.readBy || n.source : n.source) +
            (n.observed === false && n.source !== "未观测" ? " · 截图未读到" : ""),
        ),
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
      if (n.history)
        info.append(el("p", "muted", "此处曾识别为「" + n.history + "」，已计入本层事件数量。"));
      const inferred = path.filter((i) => !data.links[i].observed).length;
      if (!data.atlas && inferred)
        info.append(el("p", "muted", "这条路线有 " + inferred + " 段小径由布局补全。"));
      if (n.source === "规则推断")
        info.append(el("p", "muted", "根据距离和事件数量推断，仍需在游戏中确认。"));
      if (n.label === "类型未定") info.append(el("p", "muted", "此处有节点，具体事件随对局变化。"));
      const estimate = data.forecast?.rows[key(n)];
      if (estimate) {
        const basis =
          data.floor === 3
            ? "出生点沿路 " +
              n.distance +
              " 步 · 同距" +
              estimate.group +
              " " +
              estimate.samples +
              " 条记录。已结合本层数量上限，百分比为估计值。"
            : "统计距离 " + n.surveyDistance + " 步 · 下方为样本加权估计";
        info.append(el("p", "muted", basis));
      } else if (data.floor === 3 && n.observed === false && !n.memory && n.source !== "布局") {
        info.append(el("p", "muted", "仅按布局补全，无法确认类别，暂不推测。"));
      }
      for (const group of n.groups) {
        info.append(el("div", "section-title", group.name + "候选 · " + group.list.length));
        const list = el("div", "choices");
        const names =
          estimate && data.floor === 3
            ? [...group.list].sort((a, b) => (estimate.probs[b] || 0) - (estimate.probs[a] || 0))
            : group.list;
        for (const name of names) {
          const item = el("div", "candidate", name);
          if (estimate) {
            const p = estimate.probs[name];
            item.classList.add("with-estimate");
            item.append(el("b", "", p ? percent(p) : "排除"));
          }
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
      info.append(
        summary,
        el(
          "p",
          "muted",
          data.floor === 3 && data.forecast
            ? "「推」标出每格最可能的事件。同名首选可能互斥。点击格子比较候选，或到「重点节点」比较位置。"
            : "选择地图上的节点，查看从出生点出发的最短路线。",
        ),
      );
    }
    info.append(el("div", "section-title", terminal + "　/　" + ends.length));
    ends.forEach((node, i) => {
      const jump = button("", "jump", () => {
        info.scrollTop = 0;
        select(key(node), true);
      });
      jump.setAttribute("aria-pressed", selected === key(node));
      jump.append(
        nodeImage(node),
        el("span", "", data.floor === 3 ? terminal : "尽头 " + (i + 1)),
        el("small", "", "(" + node.dc + ", " + node.dr + ")"),
        el("b", "", step(node)),
        icon("arrow"),
      );
      info.append(jump);
    });
    info.scrollTop = scroll;
  }
  function percent(p) {
    if (p > 0 && p < 0.001) return "<0.1%";
    if (p > 0.999 && p < 1 - 1e-9) return ">99.9%";
    return Math.min(100, Math.round(p * 1000) / 10) + "%";
  }
  function previewGuesses() {
    resetMarks();
    if (!guesses || data.floor !== 3 || !data.forecast) return;
    for (const [k, row] of Object.entries(data.forecast.rows)) {
      const ranked = Object.entries(row.probs).sort((a, b) => b[1] - a[1]);
      if (!ranked.length || (ranked[1] && percent(ranked[0][1]) === percent(ranked[1][1]))) continue;
      const [name, p] = ranked[0];
      const b = cells.get(k);
      b.classList.add("guess");
      b.append(
        el("span", "caption guess-text", name),
        el(
          "span",
          "deduced guess-tag",
          "推 " + (p < 0.01 ? "<1" : p > 0.99 && p < 1 - 1e-9 ? ">99" : Math.round(100 * p)) + "%",
        ),
      );
      b.title += " · 推测" + name + " " + percent(p);
      b.setAttribute("aria-label", b.title);
    }
    id("map-target").hidden = !map.querySelector(".guess");
    id("map-target").textContent = "逐格推测";
  }
  function resetMarks() {
    for (const b of cells.values()) {
      b.querySelectorAll(".guess-text,.guess-tag").forEach((n) => n.remove());
      b.classList.remove("guess", "has-odds", "best", "located", "alternative");
      b.querySelector(".percent")?.remove();
      b.title = b.dataset.baseTitle;
      b.setAttribute("aria-label", b.title);
    }
    id("map-target").hidden = true;
  }

  function mark(node, text, style) {
    const b = cells.get(key(node));
    b.classList.add(style);
    if (style !== "located") {
      b.classList.add("has-odds");
      b.append(el("b", "percent", text));
    }
    b.title += " · " + active + " " + text;
    b.setAttribute("aria-label", b.title);
  }
  function choose(name) {
    active = name;
    events.scrollTop = 0;
    select("");
    distribution();
  }
  function locate(node) {
    select(selected === key(node) ? "" : key(node), true);
    showEvidence();
  }
  function showEvidence() {
    const { candidates, known, limit } = routes.rank(data, active);
    const current = candidates.find((x) => key(x.node) === selected);
    const box = id("odds-result");
    for (const b of events.querySelectorAll(".location"))
      b.setAttribute("aria-pressed", b.dataset.key === selected);
    const match = known.find((n) => key(n) === selected);
    const candidate = current || candidates[0];
    if (match) {
      box.textContent = match.label + " · " + match.source + " · 距起点 " + step(match);
    } else if (candidate) {
      const { node, hits, samples } = candidate;
      const stat = samples ? "同距记录 " + hits + " / " + samples : "该距离无样本，按规则估算";
      box.textContent = (current ? "所选" : "首选") + " · 统计 " + node.surveyDistance + " 步 · " + stat;
    } else {
      box.textContent = data.forecast.reason
        ? ""
        : known.length >= limit
          ? "已达到当前规则上限。"
          : "已观测的未知格中没有该目标的候选。";
    }
  }
  function location(node, value, rank) {
    const b = button("", "location", () => locate(node));
    b.dataset.key = key(node);
    const coords = "(" + node.dc + ", " + node.dr + ")";
    b.append(
      rank ? el("span", "ordinal", rank) : nodeImage(node),
      el("span", "", coords),
      el("small", "", step(node)),
      el("b", "", value),
    );
    b.title = "从起点查看路线 · " + coords + " · " + node.label + " · " + value;
    return b;
  }
  function distribution() {
    resetMarks();
    const forecast = data.forecast;
    const primary = routes.priority(data.floor);
    const bar = id("odds-icons");
    bar.replaceChildren();
    for (const name of primary) {
      const b = button(name, "event-option", () => choose(name));
      b.prepend(nodeImage({ label: name === "任一行商" ? "诡意行商" : name }));
      b.setAttribute("aria-pressed", name === active);
      const matches = routes.rank(data, name);
      b.title = name + " · 已定位 " + matches.known.length + " · 候选 " + matches.candidates.length;
      bar.append(b);
    }
    const more = id("other-events");
    more.replaceChildren(new Option("其他事件…", ""));
    for (const name of forecast.events) if (!primary.includes(name)) more.add(new Option(name, name));
    more.value = primary.includes(active) ? "" : active;
    const { known, candidates } = routes.rank(data, active);
    const target = id("map-target");
    target.textContent = active + (candidates.length ? " · 估算" : "");
    target.hidden = false;
    const list = id("locations");
    list.replaceChildren();
    id("target-title").textContent = active + " · " + candidates.length + " 格候选";
    id("distance-note").textContent =
      data.floor === 3
        ? "按出生点沿通路的最短步数查表。诡秘和凶戾分开估算，同距记录只比较同一类别。"
        : "只估算可见的未知诡秘。统计步数将同一尽头的入口互连，路线步数仍按实际小径。同距记录为该目标观测次数 / 该距离全部诡秘观测次数。";
    id("sample-note").textContent =
      "路标档案馆 · 本层 " + forecast.maps.toLocaleString("zh-CN") + " 张地图";
    id("constraint-note").textContent = forecast.reason;
    id("constraint-note").hidden = !forecast.reason;
    if (known.length) {
      list.append(el("div", "group-label", "已定位 · " + known.length));
      for (const node of known) {
        const status = node.source === "规则推断" ? "推断" : node.source === "布局" ? "固定" : "已识别";
        mark(node, status, "located");
        list.append(location(node, status));
      }
    }
    if (candidates.length) list.append(el("div", "group-label", "候选格 · 按估计值排序"));
    let rank = 0;
    for (const [i, item] of candidates.entries()) {
      const { node, probability } = item;
      const value = percent(probability);
      if (!i || value !== percent(candidates[i - 1].probability)) rank = i + 1;
      mark(node, value, rank === 1 ? "best" : "alternative");
      const row = location(node, value, rank);
      row.classList.toggle("top-rank", rank === 1);
      list.append(row);
    }
    if (selected && !cells.get(selected)?.matches(".located,.has-odds")) select("");
    showEvidence();
  }
  function tab(odds) {
    const on = odds && !!data?.forecast;
    events.hidden = !on;
    info.hidden = on;
    id("detail-tab").setAttribute("aria-pressed", !on);
    id("odds-tab").setAttribute("aria-pressed", on);
    if (on) distribution();
    else if (data) previewGuesses();
    else resetMarks();
  }
  id("detail-tab").onclick = () => tab(false);
  id("odds-tab").onclick = () => tab(true);
  id("other-events").onchange = (e) => choose(e.target.value || routes.priority(data.floor)[0]);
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
    id("status").title = "";
    id("status").classList.remove("held");
    id("position").hidden = true;
    map.hidden = true;
    id("empty").hidden = false;
    document.querySelector(".plot").classList.add("idle");
  }
  id("position").onclick = () => {
    const actor = data?.nodes.find((n) => n.player);
    if (!actor) return;
    tab(false);
    select(key(actor), true);
    info.scrollTop = 0;
  };
  function render(result) {
    const actor = result.nodes.find((n) => n.player);
    id("position").hidden = !actor;
    if (actor)
      id("position-label").textContent =
        (result.held ? "上次位置" : "当前位置") + " (" + actor.dc + ", " + actor.dr + ")";
    const count = result.nodes.filter((n) => n.observed).length + " / " + result.nodes.length;
    id("status").textContent = result.atlas
      ? "布局参考"
      : result.held
        ? "保留上次地图"
        : (result.locked ? "已锁定 · " : "已观测 ") + count;
    id("status").title = result.holdReason || result.text || "";
    id("status").classList.toggle("held", !!result.held);
    const sig = JSON.stringify([result.layoutId, result.atlas, result.nodes, result.links, result.seen]);
    if (signature === sig) return;
    signature = sig;
    const same = data?.layoutId === result.layoutId && !!data?.atlas === !!result.atlas;
    const eventName = same ? active : "";
    const wasOdds = same ? !events.hidden : !!result.forecast && result.floor !== 3;
    if (!same) guesses = true;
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
        if (!events.hidden && cell.matches(".has-odds,.located")) return locate(n);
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
      if (n.readBy) cell.title += " · " + n.readBy;
      if (n.history) cell.title += " · 曾为" + n.history;
      if (n.player) {
        cell.title = "人物所在格 · " + cell.title;
        const marker = el("span", "actor-pin");
        marker.append(icon("actor"));
        cell.append(marker);
      }
      cell.dataset.baseTitle = cell.title;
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
    id("odds-tab").disabled = !data.forecast;
    if (data.forecast) {
      const primary = routes.priority(data.floor);
      active =
        eventName ||
        primary.find((name) => routes.rank(data, name).candidates.length) ||
        primary.find((name) => routes.rank(data, name).known.length) ||
        primary[0];
      if (!same) events.scrollTop = 0;
    }
    select(cells.has(selected) ? selected : "");
    tab(wasOdds);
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
