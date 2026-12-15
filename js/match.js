/* 按起点对齐后的布局匹配. 玩家看到的紫色是 C, 不是统计图上的 P. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MapMatch = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  function findStart(grid) {
    for (var r = 0; r < grid.length; r++) {
      for (var c = 0; c < grid[r].length; c++) {
        if (grid[r][c] === "S") return { c: c, r: r };
      }
    }
    return null;
  }

  function cellAt(grid, c, r) {
    if (!grid.length || r < 0 || c < 0 || r >= grid.length || c >= grid[0].length) return ".";
    return grid[r][c];
  }

  /* C 能落在已确定的普通作战上, 也能落在灰格上. */
  function accepts(layoutCell, markType) {
    if (markType === "C") return layoutCell === "P" || layoutCell === "o";
    if (markType === "E" || markType === "B" || markType === ".") return layoutCell === markType;
    return false;
  }

  function matchFloor(layouts, marks) {
    var hits = [];
    for (var i = 0; i < layouts.length; i++) {
      var layout = layouts[i];
      var start = findStart(layout.grid);
      if (!start) continue;
      var ok = true;
      for (var j = 0; j < marks.length; j++) {
        var mark = marks[j];
        var got = cellAt(layout.grid, start.c + mark.dc, start.r + mark.dr);
        if (!accepts(got, mark.type)) {
          ok = false;
          break;
        }
      }
      if (ok) hits.push(layout);
    }
    return hits;
  }

  /* 玩家眼里同一类外观. P 和 o 看到紫色时分不开. */
  function seenAs(type) {
    if (type === "P" || type === "o") return "紫色";
    if (type === "E") return "尽头";
    if (type === "B") return "行商";
    if (type === ".") return "空位";
    if (type === "S") return "起点";
    return type;
  }

  function suggestions(layouts) {
    if (layouts.length < 2) return [];
    var packed = [];
    var keys = {};
    for (var i = 0; i < layouts.length; i++) {
      var start = findStart(layouts[i].grid);
      packed.push({ layout: layouts[i], start: start });
      var grid = layouts[i].grid;
      for (var r = 0; r < grid.length; r++) {
        for (var c = 0; c < grid[r].length; c++) {
          keys[(c - start.c) + "," + (r - start.r)] = true;
        }
      }
    }
    var list = [];
    var keyList = Object.keys(keys);
    for (var k = 0; k < keyList.length; k++) {
      var parts = keyList[k].split(",");
      var dc = Number(parts[0]);
      var dr = Number(parts[1]);
      var groups = {};
      for (var n = 0; n < packed.length; n++) {
        var item = packed[n];
        var type = cellAt(item.layout.grid, item.start.c + dc, item.start.r + dr);
        var label = seenAs(type);
        if (!groups[label]) groups[label] = [];
        groups[label].push(item.layout.id);
      }
      var labels = Object.keys(groups);
      if (labels.length < 2) continue;
      var score = 0;
      if (groups["尽头"]) score += 3;
      if (groups["空位"]) score += 2;
      if (groups["行商"]) score += 2;
      list.push({
        dc: dc,
        dr: dr,
        score: score,
        distance: Math.abs(dc) + Math.abs(dr),
        groups: labels.map(function (label) {
          return { label: label, ids: groups[label] };
        })
      });
    }
    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.distance - b.distance;
    });
    return list.slice(0, 3);
  }

  return {
    findStart: findStart,
    cellAt: cellAt,
    matchFloor: matchFloor,
    suggestions: suggestions,
    seenAs: seenAs
  };
});
