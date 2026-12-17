// 主进程和渲染进程共用坐标约定。图鉴只展示布局里已标明的固定节点。
const routes = (() => {
  const key = (p) => p.c + "," + p.r;
  function atlas(data, distances) {
    const names = { S: "起点", X: "险路恶敌", E: "险路尽头", B: "诡意行商", P: "作战", o: "类型未定" };
    return data.floors.flatMap(({ floor, layouts }) =>
      layouts.map((layout) => {
        const nodes = [];
        layout.grid.forEach((row, r) =>
          row.forEach((ch, c) => {
            if (ch !== ".")
              nodes.push({ c, r, label: names[ch], source: "布局", groups: [], candidates: [] });
          }),
        );
        const start = nodes.find((n) => n.label === "起点");
        const steps = distances(layout.links, [start.c, start.r]);
        for (const node of nodes)
          Object.assign(node, { dc: node.c - start.c, dr: node.r - start.r, distance: steps[key(node)] });
        return {
          map: true,
          atlas: true,
          floor,
          layoutId: layout.id,
          cols: layout.cols,
          rows: layout.rows,
          links: layout.links.map(([a, b]) => ({ a, b })),
          nodes,
        };
      }),
    );
  }
  // 只走已有通路。等长时优先选择截图已检测到的小径更多的路线。
  function shortest(data, target) {
    const start = data.nodes.find((n) => n.label === "起点");
    if (!start || !target) return [];
    const paths = new Map([[key(start), { edges: [], seen: 0 }]]);
    let layer = [key(start)];
    while (layer.length && !paths.has(target)) {
      const next = new Set();
      for (const a of layer) {
        const path = paths.get(a);
        data.links.forEach((edge, index) => {
          const from = edge.a.join(),
            to = edge.b.join();
          const b = from === a ? to : to === a ? from : null;
          if (b === null) return;
          const old = paths.get(b),
            seen = path.seen + Number(!!edge.observed);
          if (old && (old.edges.length <= path.edges.length || old.seen >= seen)) return;
          paths.set(b, { seen, edges: [...path.edges, index] });
          next.add(b);
        });
      }
      layer = [...next];
    }
    return paths.get(target)?.edges || [];
  }
  function slots(data) {
    return data.nodes
      .filter((n) => n.label === "未知" && n.groups.length === 1 && n.groups[0].name === "诡秘")
      .map((n) => ({ key: key(n), list: [...new Set(n.groups[0].list)] }));
  }
  function chooseWindow(list, preferred) {
    const names = ["明日方舟", "Arknights"];
    return (
      list.find((w) => w.id === preferred) ||
      list.find((w) => names.includes(w.name)) ||
      list.find(
        (w) => names.some((n) => w.name.includes(n)) && !/Chrome|Edge|Firefox|Cursor|浏览器/.test(w.name),
      )
    );
  }
  const traders = ["诡意行商", "秘境行商"];
  function priority(floor) {
    if (floor === 3 || floor === 4) return ["误入奇境", "任一行商", "先行一步", "不期而遇"];
    return floor === 2 ? ["任一行商", "先行一步", "不期而遇"] : ["任一行商", "不期而遇"];
  }
  function rank(data, target) {
    const names = target === "任一行商" ? traders : [target];
    const known = [],
      candidates = [];
    for (const node of data.nodes) {
      if (names.includes(node.label)) {
        known.push(node);
        continue;
      }
      const row = data.forecast.rows[key(node)];
      if (!row) continue;
      const probability = names.reduce((sum, name) => sum + (row.probs[name] || 0), 0);
      if (probability > 0) {
        const hits = names.reduce((sum, name) => sum + (row.counts[name] || 0), 0);
        candidates.push({ node, probability, hits, samples: row.samples });
      }
    }
    // 按展示精度处理并列。在并列的节点中优先显示实际路线短的。
    candidates.sort(
      (a, b) =>
        Math.round(b.probability * 1000) - Math.round(a.probability * 1000) ||
        a.node.distance - b.node.distance,
    );
    known.sort((a, b) => a.distance - b.distance);
    return { known, candidates, limit: names.reduce((sum, name) => sum + data.forecast.limits[name], 0) };
  }
  return { atlas, key, shortest, slots, chooseWindow, priority, rank };
})();
if (typeof module !== "undefined") module.exports = routes;
