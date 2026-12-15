function createMapModel(data, match) {
  const floors = new Map(data.floors.map(item => [item.floor, item.layouts]));
  const state = { floor: 1, tool: "E", marks: {}, focusId: "" };

  function canUse(type) {
    return type !== "B" || state.floor === 1;
  }

  function setFloor(floor) {
    if (!floors.has(floor)) return;
    state.floor = floor;
    state.marks = {};
    state.focusId = "";
    if (!canUse(state.tool)) state.tool = "E";
  }

  function setTool(type) {
    if (canUse(type)) state.tool = type;
  }

  function paint(dc, dr) {
    if (dc === 0 && dr === 0) return;
    const key = dc + "," + dr;
    if (state.tool) state.marks[key] = state.tool;
    else delete state.marks[key];
  }

  function resolve() {
    const layouts = floors.get(state.floor);
    const marks = Object.entries(state.marks).map(([key, type]) => {
      const [dc, dr] = key.split(",").map(Number);
      return { dc, dr, type };
    });
    const hits = match.matchFloor(layouts, marks);
    const focus = hits.find(item => item.id === state.focusId) || hits[0] || null;
    state.focusId = focus ? focus.id : "";
    return { layouts, marks, hits, focus, hitIds: new Set(hits.map(item => item.id)) };
  }

  return { state, canUse, setFloor, setTool, paint, resolve };
}

if (typeof module !== "undefined") module.exports = createMapModel;
