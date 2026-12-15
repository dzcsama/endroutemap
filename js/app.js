/* 页面状态和绘制. 匹配规则在 match.js. */
(function () {
  var RANGE = {
    1: { c0: -4, c1: 4, r0: -2, r1: 2 },
    2: { c0: -4, c1: 4, r0: -3, r1: 3 },
    4: { c0: -7, c1: 7, r0: -4, r1: 4 }
  };

  var TOOLS = [
    { type: "E", label: "尽头", className: "tool-end" },
    { type: "C", label: "紫色作战", className: "tool-battle" },
    { type: "B", label: "行商", className: "tool-shop" },
    { type: ".", label: "空位", className: "tool-empty" },
    { type: "", label: "擦除", className: "tool-clear" }
  ];

  var state = {
    data: null,
    floor: 1,
    tool: "E",
    marks: {},
    focusId: ""
  };

  var layerBar = document.querySelector(".layer-bar");
  var toolBar = document.querySelector(".tool-bar");
  var markBoard = document.querySelector(".mark-board");
  var resultList = document.querySelector(".result-list");
  var mapView = document.querySelector(".map-view");
  var markNote = document.querySelector(".mark-note");

  function floorData() {
    var floors = state.data.floors;
    for (var i = 0; i < floors.length; i++) {
      if (floors[i].floor === state.floor) return floors[i];
    }
    return floors[0];
  }

  function markList() {
    return Object.keys(state.marks).map(function (key) {
      var parts = key.split(",");
      return { dc: Number(parts[0]), dr: Number(parts[1]), type: state.marks[key] };
    });
  }

  function hits() {
    return MapMatch.matchFloor(floorData().layouts, markList());
  }

  function setFloor(floor) {
    state.floor = floor;
    state.marks = {};
    state.focusId = "";
    render();
  }

  function setTool(type) {
    if (type === "B" && state.floor !== 1) return;
    state.tool = type;
    renderTools();
  }

  function paint(dc, dr) {
    if (dc === 0 && dr === 0) return;
    var key = dc + "," + dr;
    if (!state.tool) {
      delete state.marks[key];
    } else {
      state.marks[key] = state.tool;
    }
    render();
  }

  function renderLayers() {
    layerBar.innerHTML = "";
    [1, 2, 4].forEach(function (floor) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "layer-btn" + (floor === state.floor ? " is-on" : "");
      button.textContent = "第" + floor + "层";
      button.addEventListener("click", function () { setFloor(floor); });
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
      if (tool.type === "B" && state.floor !== 1) {
        button.disabled = true;
        button.classList.add("is-off");
      }
      button.textContent = tool.label;
      button.addEventListener("click", function () { setTool(tool.type); });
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
        node.style.left = (c * step) + "px";
        node.style.top = (r * step) + "px";
        if (opt.marks && start && opt.marks[(c - start.c) + "," + (r - start.r)]) {
          node.classList.add("is-mark");
        }
        wrap.appendChild(node);
      });
    });
    parent.appendChild(wrap);
  }

  function renderBoard(layout) {
    var range = RANGE[state.floor];
    var cell = 22;
    var gap = 7;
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
        button.style.left = ((c - range.c0) * step) + "px";
        button.style.top = ((r - range.r0) * step) + "px";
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
        button.dataset.dc = String(c);
        button.dataset.dr = String(r);
        button.addEventListener("click", function (event) {
          var target = event.currentTarget;
          paint(Number(target.dataset.dc), Number(target.dataset.dr));
        });
        wrap.appendChild(button);
      }
    }
    markBoard.appendChild(wrap);
  }

  function renderNote(list, layout) {
    if (!list.length) {
      markNote.textContent = "先选右侧工具, 再点起点周围的格子. 紫色作战只表示作战, 普通或紧急都算.";
      return;
    }
    var text = list.map(function (mark) {
      var name = mark.type === "E" ? "尽头" : mark.type === "C" ? "紫色" : mark.type === "B" ? "行商" : "空位";
      return name + " (" + mark.dc + ", " + mark.dr + ")";
    }).join("  ");
    var path = layout ? " 路径来自 " + layout.id + "." : "";
    markNote.textContent = "已标: " + text + "." + path;
  }

  function renderMaps(list, hitIds) {
    mapView.innerHTML = "";
    floorData().layouts.forEach(function (layout) {
      var missed = !hitIds[layout.id];
      var card = document.createElement("button");
      card.type = "button";
      card.className = "map-card";
      if (layout.id === state.focusId) card.classList.add("is-focus");
      if (missed) card.classList.add("is-miss");
      var name = document.createElement("span");
      name.className = "map-name";
      name.textContent = layout.id;
      card.appendChild(name);
      mountMap(card, layout, { cell: 16, gap: 8, marks: state.marks });
      card.addEventListener("click", function () {
        state.focusId = layout.id;
        render();
      });
      mapView.appendChild(card);
    });
  }

  function renderResults(list) {
    resultList.innerHTML = "";
    var head = document.createElement("p");
    head.className = "result-head";
    if (!markList().length) head.textContent = "还没标记. 这一层 " + floorData().layouts.length + " 张都可能.";
    else if (!list.length) head.textContent = "没有对上的地图. 请检查层或标记.";
    else head.textContent = "对上 " + list.length + " 张.";
    resultList.appendChild(head);

    list.forEach(function (layout) {
      var item = document.createElement("button");
      item.type = "button";
      item.className = "result-item" + (layout.id === state.focusId ? " is-on" : "");
      var name = document.createElement("span");
      name.className = "result-name";
      name.textContent = layout.id;
      item.appendChild(name);
      mountMap(item, layout, { cell: 8, gap: 4, marks: state.marks });
      item.addEventListener("click", function () {
        state.focusId = layout.id;
        render();
      });
      resultList.appendChild(item);
    });

    var tips = MapMatch.suggestions(list);
    tips.forEach(function (tip) {
      var line = document.createElement("p");
      line.className = "result-tip";
      var detail = tip.groups.map(function (group) {
        return group.ids.join(" ") + " 是" + group.label;
      }).join(", ");
      line.textContent = "再看相对起点 (" + tip.dc + ", " + tip.dr + "): " + detail;
      resultList.appendChild(line);
    });
  }

  function render() {
    renderLayers();
    renderTools();
    var list = hits();
    var hitIds = {};
    list.forEach(function (layout) { hitIds[layout.id] = true; });
    var focus = state.focusId && hitIds[state.focusId] ? state.focusId : (list[0] ? list[0].id : "");
    state.focusId = focus;
    var layout = null;
    floorData().layouts.forEach(function (item) {
      if (item.id === focus) layout = item;
    });
    renderBoard(layout);
    renderNote(markList(), layout);
    renderMaps(list, hitIds);
    renderResults(list);
  }

  fetch("data/layouts.json")
    .then(function (res) { return res.json(); })
    .then(function (data) {
      state.data = data;
      render();
    })
    .catch(function () {
      markNote.textContent = "布局数据没有读到. 请通过本地页面服务打开.";
    });
})();
