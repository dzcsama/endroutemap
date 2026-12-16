// 内置线稿，离线打开时无需图标字体。
const ui = (() => {
  const shapes = {
    actor: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 8 0 0 1 16 0Z",
    crest: "M12 1 21 12 12 23 3 12Z M12 1v22 M6 8l6 5 6-5 M1 6l11 11L23 6 M8 6l4-4 4 4 M2 18l5-2m15 2-5-2",
    map: "M2 5l6-2 8 3 6-2v15l-6 2-8-3-6 2z M8 3v15m8-12v15 M4 13l3-3 5 2 7-4",
    eye: "M1.5 12Q12-3 22.5 12Q12 27 1.5 12Z M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 4V2M6 6 4 4m14 2 2-2",
    scan: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M6 12h12m-6-5v10",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 5 2.3Q12 13 12 14m0 3v.1",
    image: "M2.5 4h19v16h-19Z M3 17l5-5 4 4 4-5 5 6 M10 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0",
    refresh: "M20 10a8.2 8.2 0 0 0-14-4L3 9m0-6v6h6m-5 5a8.2 8.2 0 0 0 14 4l3-3m0 6v-6h-6",
    window: "M2 4h20v14H2z M9 21h6m-3-3v3M2 8h20",
    arrow: "M4 12h16m-6-6 6 6-6 6",
    back: "M20 12H4m7-7-7 7 7 7",
    down: "m6 9 6 6 6-6",
    close: "M5 5l14 14M19 5 5 19",
    plus: "M4 12h16M12 4v16",
    minus: "M4 12h16",
    fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M9 9h6v6H9z",
    route:
      "M5 16a3 3 0 1 1 0 6 3 3 0 1 1 0-6Zm14-14a3 3 0 1 1 0 6 3 3 0 1 1 0-6ZM8 19h9a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h9",
    pin: "m14 3 7 7-3 1-4 4-1 5-9-9 5-1 4-4ZM8 16l-6 6",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",
    lock: "M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3m-4 4v3",
    flag: "M5 22V3c5-4 10 4 15 0v11c-5 4-10-4-15 0",
    start: "m12 2 9 10-9 10-9-10zM12 8v8m-4-4h8",
    stop: "M5 5h14v14H5z",
    labels: "M3 4h18v5m-9-5v16m-4 0h8M3 4v5",
  };
  function el(tag, cls, text) {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (text != null) element.textContent = text;
    return element;
  }
  function svg(tag, attrs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  function icon(name) {
    const node = svg("svg", { viewBox: "0 0 24 24", class: "glyph", "aria-hidden": true });
    node.append(svg("path", { d: shapes[name] }));
    return node;
  }
  for (const node of document.querySelectorAll("[data-icon]")) node.prepend(icon(node.dataset.icon));
  return { el, svg, icon, id: (name) => document.getElementById(name) };
})();
