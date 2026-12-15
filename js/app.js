/* 页面状态和绘制. 匹配规则在 match.js. */
(function () {
  var RANGE = {
    1: { c0: -4, c1: 4, r0: -2, r1: 2 },
    2: { c0: -4, c1: 4, r0: -3, r1: 3 },
    4: { c0: -7, c1: 7, r0: -4, r1: 4 },
  };

  var TOOLS = [
    { type: "E", label: "尽头", className: "tool-end" },
    { type: "C", label: "紫色作战", className: "tool-battle" },
    { type: "B", label: "行商", className: "tool-shop" },
    { type: ".", label: "空位", className: "tool-empty" },
    { type: "", label: "擦除", className: "tool-clear" },
  ];

  var model,
    state,
    previewId = "";

  var layerBar = document.querySelector(".layer-bar");
  var toolBar = document.querySelector(".tool-bar");
  var markBoard = document.querySelector(".mark-board");
  var resultList = document.querySelector(".result-list");
  var mapView = document.querySelector(".map-view");
  var markNote = document.querySelector(".mark-note");

  function renderLayers() {
    layerBar.innerHTML = "";
    [1, 2, 4].forEach(function (floor) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "layer-btn" + (floor === state.floor ? " is-on" : "");
      button.setAttribute("aria-pressed", floor === state.floor);
      button.textContent = "第" + floor + "层";
      button.addEventListener("click", function () {
        if (state.floor !== floor) {
          previewId = "";
          model.setFloor(floor);
          render();
        }
      });
      layerBar.appendChild(button);
    });
  }

  function renderTools() {
    toolBar.innerHTML = "";
    TOOLS.forEach(function (tool) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "tool-btn " + tool.className;
      if (state.tool === tool.type) button.classList.add("is-on");
      if (!model.canUse(tool.type)) {
        button.disabled = true;
        button.classList.add("is-off");
      }
      button.setAttribute("aria-pressed", state.tool === tool.type);
      button.textContent = tool.label;
      button.addEventListener("click", function () {
        model.setTool(tool.type);
        renderTools();
      });
      toolBar.appendChild(button);
    });
  }

  function svgEl(name) {
    return document.createElementNS("http://www.w3.org/2000/svg", name);
  }

  /* 小径画在格子间隙里, 两端落在格子中心, 格子盖住线头. */
  function drawLinks(svg, links, cell, gap, mapPoint) {
    var step = cell + gap;
    links.forEach(function (link) {
      var a = mapPoint(link[0][0], link[0][1]);
      var b = mapPoint(link[1][0], link[1][1]);
      if (!a || !b) return;
      var line = svgEl("line");
      line.setAttribute("x1", String(a.x * step + cell / 2));
      line.setAttribute("y1", String(a.y * step + cell / 2));
      line.setAttribute("x2", String(b.x * step + cell / 2));
      line.setAttribute("y2", String(b.y * step + cell / 2));
      svg.appendChild(line);
    });
  }

  function mountMap(parent, layout, opt) {
    var cell = opt.cell;
    var gap = opt.gap;
    var step = cell + gap;
    var w = layout.cols * cell + (layout.cols - 1) * gap;
    var h = layout.rows * cell + (layout.rows - 1) * gap;
    var wrap = document.createElement("div");
    wrap.className = "map-wrap";
    wrap.style.width = w + "px";
    wrap.style.height = h + "px";
    var svg = svgEl("svg");
    svg.setAttribute("class", "map-links");
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));
    drawLinks(svg, layout.links, cell, gap, function (c, r) {
      return { x: c, y: r };
    });
    wrap.appendChild(svg);
    var start = MapMatch.findStart(layout.grid);
    layout.grid.forEach(function (row, r) {
      row.forEach(function (type, c) {
        if (type === ".") return;
        var node = document.createElement("span");
        node.className = "map-node node-" + type;
        node.style.width = cell + "px";
        node.style.height = cell + "px";
        node.style.left = c * step + "px";
        node.style.top = r * step + "px";
        if (opt.marks && start && opt.marks[c - start.c + "," + (r - start.r)]) {
          node.classList.add("is-mark");
        }
        wrap.appendChild(node);
      });
    });
    parent.appendChild(wrap);
  }

  function renderBoard(layout, tip) {
    var range = RANGE[state.floor];
    var cell = state.floor === 4 ? 32 : 40;
    var gap = 8;
    var step = cell + gap;
    var cols = range.c1 - range.c0 + 1;
    var rows = range.r1 - range.r0 + 1;
    var w = cols * cell + (cols - 1) * gap;
    var h = rows * cell + (rows - 1) * gap;
    markBoard.innerHTML = "";
    var wrap = document.createElement("div");
    wrap.className = "board-wrap";
    wrap.style.width = w + "px";
    wrap.style.height = h + "px";
    var svg = svgEl("svg");
    svg.setAttribute("class", "map-links");
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));
    if (layout) {
      var start = MapMatch.findStart(layout.grid);
      drawLinks(svg, layout.links, cell, gap, function (c, r) {
        var dc = c - start.c;
        var dr = r - start.r;
        if (dc < range.c0 || dc > range.c1 || dr < range.r0 || dr > range.r1) return null;
        return { x: dc - range.c0, y: dr - range.r0 };
      });
    }
    wrap.appendChild(svg);
    for (var r = range.r0; r <= range.r1; r++) {
      for (var c = range.c0; c <= range.c1; c++) {
        var button = document.createElement("button");
        button.type = "button";
        var isStart = c === 0 && r === 0;
        var mark = state.marks[c + "," + r];
        button.className = "board-cell";
        button.style.width = cell + "px";
        button.style.height = cell + "px";
        button.style.left = (c - range.c0) * step + "px";
        button.style.top = (r - range.r0) * step + "px";
        if (isStart) {
          button.classList.add("cell-start");
          button.disabled = true;
          button.textContent = "起点";
        } else if (mark === "E") {
          button.classList.add("cell-end");
          button.textContent = "尽头";
        } else if (mark === "C") {
          button.classList.add("cell-battle");
          button.textContent = "作战";
        } else if (mark === "B") {
          button.classList.add("cell-shop");
          button.textContent = "行商";
        } else if (mark === ".") {
          button.classList.add("cell-empty");
          button.textContent = "空";
        }
        button.title = "相对起点 (" + c + ", " + r + ")";
        if (layout && !mark && !isStart) {
          const kind = MapMatch.cellAt(layout.grid, start.c + c, start.r + r);
          if (kind !== ".") {
            const dot = document.createElement("span");
            dot.className = "preview-dot node-" + kind;
            button.appendChild(dot);
            button.title += " · 布局 " + layout.id + " · " + MapMatch.seenAs(kind);
          }
        }
        if (tip && c === tip.dc && r === tip.dr) {
          button.classList.add("suggested");
          button.textContent = "?";
        }
        button.setAttribute("aria-label", button.title + " " + (button.textContent || "未标记"));
        button.dataset.dc = String(c);
        button.dataset.dr = String(r);
        button.addEventListener("click", function (event) {
          var target = event.currentTarget;
          previewId = "";
          model.paint(Number(target.dataset.dc), Number(target.dataset.dr));
          render();
        });
        wrap.appendChild(button);
      }
    }
    markBoard.appendChild(wrap);
  }

  const undo = document.getElementById("undo");
  const clear = document.getElementById("clear");
  undo.onclick = () => {
    previewId = "";
    model.undo();
    render();
  };
  clear.onclick = () => {
    previewId = "";
    model.clear();
    render();
  };

  function renderMaps(hits, selected) {
    mapView.replaceChildren();
    for (const layout of hits) {
      const card = document.createElement("button");
      card.className = "map-card result-item";
      const active = selected === layout;
      card.classList.toggle("is-focus", active);
      card.setAttribute("aria-pressed", active);
      card.setAttribute("aria-label", "预览布局 " + layout.id);
      const name = document.createElement("span");
      name.className = "map-name";
      name.textContent = layout.id + (active ? (hits.length === 1 ? "　已定位" : "　预览中") : "");
      card.appendChild(name);
      const cell = hits.length === 1 ? 24 : state.floor === 4 ? 13 : 17;
      mountMap(card, layout, { cell, gap: Math.round(cell * 0.55), marks: state.marks });
      card.onclick = () => {
        previewId = active ? "" : layout.id;
        state.focusId = previewId;
        render();
      };
      mapView.appendChild(card);
    }
    if (!hits.length) mapView.textContent = "没有布局满足全部条件。请撤销或擦除冲突标记。";
  }

  function render() {
    renderLayers();
    renderTools();
    const { hits, focus, marks, layouts, canUndo } = model.resolve();
    undo.disabled = !canUndo;
    clear.disabled = !marks.length;
    const selected = hits.length === 1 || previewId === focus?.id ? focus : null;
    const tip = MapMatch.suggestions(hits)[0];
    const left = markBoard.scrollLeft;
    const resetScroll = markBoard.dataset.floor !== String(state.floor);
    renderBoard(selected, tip);
    markBoard.dataset.floor = state.floor;
    markBoard.scrollLeft = resetScroll ? (markBoard.scrollWidth - markBoard.clientWidth) / 2 : left;
    renderMaps(hits, selected);
    document.querySelector(".result-head").textContent = hits.length + " / " + layouts.length;
    markNote.textContent = "以出生点为原点，向右、向下为正。空位指没有节点的位置。";
    const guide = document.querySelector(".guide");
    guide.textContent = !hits.length
      ? "标记冲突，请核对楼层和起点。"
      : hits.length === 1
        ? "已定位 " + focus.id + "，小径按该布局显示。"
        : selected
          ? "正在预览 " + selected.id + " 的小径，仍有 " + hits.length + " 个候选。"
          : "点击候选图预览小径，再次点击退出预览。";
    if (selected) guide.textContent += " 圆点为布局参考，文字为手动标记。";
    if (tip) {
      const hint = document.createElement("strong");
      const ids = tip.groups.find((group) => group.label === tip.check).ids;
      hint.textContent =
        "建议核对 (" +
        tip.dc +
        ", " +
        tip.dr +
        ")　若是" +
        tip.check +
        "，可缩小到 " +
        ids.length +
        " 张。";
      guide.prepend(hint);
    }
    resultList.textContent = marks.length ? "已标记 " + marks.length + " 格" : "尚未标记";
    for (const mark of marks) {
      const label = TOOLS.find((t) => t.type === mark.type).label;
      const tag = document.createElement("span");
      tag.textContent = label + " (" + mark.dc + ", " + mark.dr + ")";
      resultList.appendChild(tag);
    }
  }

  fetch("data/layouts.json")
    .then(function (res) {
      return res.json();
    })
    .then(function (data) {
      model = createMapModel(data, MapMatch);
      state = model.state;
      render();
    })
    .catch(function () {
      markNote.textContent = "布局数据没有读到. 请通过本地页面服务打开.";
    });
})();
