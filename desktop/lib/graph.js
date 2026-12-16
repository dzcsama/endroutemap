/* 沿通路算到起点的最短步数. 起点本身是 0. 走不到的格子没有步数. */
function distances(links, start) {
  var next = {};
  function add(a, b) {
    var key = a[0] + "," + a[1];
    if (!next[key]) next[key] = [];
    next[key].push(b);
  }
  links.forEach(function (link) {
    add(link[0], link[1]);
    add(link[1], link[0]);
  });
  var dist = {};
  var queue = [start];
  dist[start[0] + "," + start[1]] = 0;
  while (queue.length) {
    var cur = queue.shift();
    var key = cur[0] + "," + cur[1];
    var steps = dist[key];
    (next[key] || []).forEach(function (to) {
      var toKey = to[0] + "," + to[1];
      if (dist[toKey] != null) return;
      dist[toKey] = steps + 1;
      queue.push(to);
    });
  }
  return dist;
}

module.exports = { distances: distances };

// 统计表采用的距离口径将同一尽头的各入口视为相邻。绝不把这些边写进路线图。
function surveyDistances(layout, start) {
  const edges = layout.links.slice();
  layout.grid.forEach((row, r) => row.forEach((ch, c) => {
    if (ch !== "E") return;
    const entrances = [];
    for (const [a,b] of layout.links) {
      if (a[0] === c && a[1] === r) entrances.push(b);
      if (b[0] === c && b[1] === r) entrances.push(a);
    }
    entrances.forEach((a,i) => {
      for(let j=0;j<i;j++) edges.push([a,entrances[j]]);
    });
  }));
  return distances(edges,start);
}
module.exports.surveyDistances = surveyDistances;
