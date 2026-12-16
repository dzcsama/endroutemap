// 主进程和渲染进程共用坐标约定。图鉴只展示布局里已标明的固定节点。
const routes = (() => {
  const key = (p) => p.c + "," + p.r;
  function atlas(data, distances) {
    const names = { S: "起点", E: "险路尽头", B: "诡意行商", P: "作战", o: "类型未定" };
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
  return { atlas, key, shortest, slots, chooseWindow };
})();
if (typeof module !== "undefined") module.exports = routes;
