const icons = require("./icons");

// 以小圆环和图标下方的短文字为锚点，避免把背景亮块直接当成节点。
function anchors(buf, w, h) {
  const gray = new Uint8Array(w * h);
  const mask = new Uint8Array(w * h);
  const points = [];
  for (let i = 0; i < gray.length; i++) {
    const b = buf[4 * i],
      g = buf[4 * i + 1],
      r = buf[4 * i + 2];
    gray[i] = (r + g + b) / 3;
    if (gray[i] > 70 && Math.max(r, g, b) - Math.min(r, g, b) < 26) mask[i] = 1;
  }
  const radii = [];
  for (let r = 3; r <= Math.min(w / 44, h / 22); r++) {
    const offsets = (scale) =>
      Array.from({ length: 16 }, (_, i) => {
        const theta = (i * Math.PI) / 8;
        return Math.round(Math.sin(theta) * r * scale) * w + Math.round(Math.cos(theta) * r * scale);
      });
    radii.push({ r, inner: offsets(0.65), rim: offsets(1) });
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (gray[i] < 52 || Math.abs(buf[4 * i] - buf[4 * i + 2]) > 35) continue;
      for (const { r, inner, rim } of radii) {
        if (x < r || x + r >= w || y < r || y + r >= h) break;
        let good = 0,
          score = 0;
        for (let j = 0; j < 16; j++) {
          const dark = gray[i + inner[j]];
          const delta = gray[i + rim[j]] - dark;
          if (dark < 58 && delta > 12) good++;
          else if (j - good >= 4) break;
          score += delta;
        }
        if (good >= 12 && score > 320) points.push({ x, y, r, score });
      }
    }
  }
  const rings = [];
  for (const p of points.sort((a, b) => b.score - a.score)) {
    if (!rings.some((q) => Math.abs(p.x - q.x) < q.r && Math.abs(p.y - q.y) < q.r)) rings.push(p);
    if (rings.length > 90) break;
  }
  // 横向合并紧邻笔画，保留扁平且有足够明暗变化的标签。
  const labels = [];
  const reach = Math.max(4, Math.round(w / 250));
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    mask[i] = 0;
    const stack = [i];
    let left = w,
      right = 0,
      top = h,
      bottom = 0,
      count = 0,
      edges = 0;
    while (stack.length) {
      const j = stack.pop(),
        x = j % w,
        y = (j - x) / w;
      count++;
      if (Math.abs(gray[j] - gray[j - 1]) > 25) edges++;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const k = j + dy * w + dx;
          if (mask[k] && x + dx >= 0 && x + dx < w) {
            mask[k] = 0;
            stack.push(k);
          }
        }
      }
    }
    const width = right - left + 1,
      height = bottom - top + 1;
    if (
      width < w * 0.012 ||
      width > w * 0.13 ||
      height < 4 ||
      height > h * 0.06 ||
      width < height * 1.35 ||
      width > height * 11 ||
      edges < count * 0.18 ||
      count < width * height * 0.19
    )
      continue;
    labels.push({ x: (left + right) / 2, y: (top + bottom) / 2, height, width });
  }
  return { rings, labels };
}

// 横纵等距。环与文字的垂直偏移不同，文字基线随地图缩放变化。
function fit({ rings, labels }, w, h) {
  if (labels.length > 120) return null;
  let best = null;
  for (let gap = Math.ceil(w / 18); gap <= Math.min(w / 4, h / 2); gap++) {
    const circles = rings.filter((p) => p.r >= gap * 0.052 && p.r <= gap * 0.096);
    for (const offset of [0.21, 0.32]) {
      const points = circles.concat(
        labels
          .filter((p) => p.height > gap * 0.06 && p.height < gap * 0.15)
          .map((p) => ({ x: p.x, y: p.y - offset * gap })),
      );
      if (points.length < 6) continue;
      for (const seed of points) {
        const used = new Set();
        let score = 0;
        for (const p of points) {
          const dx = (p.x - seed.x) / gap,
            dy = (p.y - seed.y) / gap;
          const c = Math.round(dx),
            r = Math.round(dy);
          const err = (dx - c) ** 2 + (dy - r) ** 2;
          if (err > 0.004 || used.has(c * 32 + r)) continue;
          used.add(c * 32 + r);
          score += 1 - err * 120;
        }
        // 高密度网格中，两条文字基线相差不足半票时优先采用紧凑布局。
        const rank = score + (offset === 0.21 && gap < w * 0.1 ? 0.5 : 0);
        if (score >= 5.7 && (!best || rank > best.rank)) best = { x: seed.x, y: seed.y, gap, rank, offset };
      }
    }
  }
  return best;
}

function inspect(buf, w, h, x, y, gap) {
  let gold = 0,
    green = 0,
    bright = 0,
    edges = 0,
    purple = 0,
    teal = 0;
  const d = Math.round(gap * 0.16);
  for (let j = -d; j <= gap * 0.4; j++)
    for (let i = -2 * d; i <= d; i++) {
      const p = ((y + j) * w + x + i) * 4;
      if (x + i < 1 || x + i >= w || y + j >= h || y + j < 0) continue;
      const b = buf[p],
        g = buf[p + 1],
        r = buf[p + 2];
      if (j >= d) {
        if (Math.abs(i) <= d && Math.min(r, g, b) > 64 && Math.abs(g - buf[p - 3]) > 26) edges++;
      } else {
        if (i < -gap * 0.09 && r > 160 && g > 150 && b < 150) gold++;
        if (i < -gap * 0.09 && Math.min(r, g, b) > 224) bright++;
        if (Math.abs(i) > d) continue;
        if (g > 48 && g > b + 18 && g > r + 5 && r > b + 6) green++;
        if (r > g + 10 && b > g + 10 && r > 40) purple++;
        if (g > r + 12 && b > r + 12 && g > 45) teal++;
      }
    }
  const area = gap * gap;
  if (bright > area * 0.003 && gold > area * 0.0002) return "start";
  if (edges > area * 0.002 && green > area * 0.004 && green > teal) return "end";
  if (edges > area * 0.0015) {
    if (purple > area * 0.006) return "purple-ferocity";
    if (teal > area * 0.006) return "unknown-mystery";
    return "label";
  }
  return "";
}

function project(buf, w, h, a, f) {
  const cells = [];
  const { gap: g } = f;
  for (let y = f.y % g; y < h; y += g)
    for (let x = f.x % g; x < w; x += g) {
      if (f.offset === 0.21 && (y > h * 0.86 || x < w * 0.12 || x > w * 0.88)) continue;
      if (y < h * 0.07 || y > h * 0.93 || x < w * 0.045 || x > w * 0.955) continue;
      const ring = a.rings.some(
        (p) => p.r > g * 0.05 && p.r < g * 0.099 && Math.hypot(x - p.x, y - p.y) < g * 0.055,
      );
      const label = a.labels.some(
        (p) =>
          Math.abs(p.x - x) < g * 0.065 && Math.abs((p.y - y) / g - 0.27) < 0.105 && p.height < g * 0.15,
      );
      const type = inspect(buf, w, h, Math.round(x), Math.round(y), g);
      const faint = !ring && !label && !type && faintRing(buf, w, h, Math.round(x), Math.round(y), g);
      if (!ring && !type && !label && !faint) continue;
      cells.push({
        centeredLabel: label,
        x: Math.round(x),
        y: Math.round(y),
        c: Math.round((x - f.x) / g),
        r: Math.round((y - f.y) / g),
        appearance: ring || faint ? "clearing" : type || "label",
      });
    }
  return cells;
}

// 暗处的小环在全图搜索中容易漏掉。仅在已拟合的格心邻域复核。
function faintRing(buf, w, h, x, y, g) {
  const reach = Math.ceil(g * 0.07);
  const radius = g * 0.065;
  const value = (x, y) => buf[(Math.round(y) * w + Math.round(x)) * 4 + 1];
  for (let j = y - reach; j <= y + reach; j++)
    for (let i = x - reach; i <= x + reach; i++) {
      if (value(i, j) < (g < 60 ? 48 : 58) || Math.abs(value(i, j) - buf[(j * w + i) * 4 + 2]) > 22)
        continue;
      let votes = 0;
      for (let n = 0; n < 16; n++) {
        const dx = radius * Math.cos((n * Math.PI) / 8),
          dy = radius * Math.sin((n * Math.PI) / 8);
        const outer = Math.max(value(i + dx, j + dy), value(i + dx * 1.15, j + dy * 1.15));
        const inner = Math.min(value(i + dx * 0.61, j + dy * 0.61), value(i + dx * 0.79, j + dy * 0.79));
        if (inner < 45 && Math.min(outer, value(i, j)) - inner > (g < 60 ? 13 : 20)) votes++;
      }
      if (votes >= (g < 60 ? 9 : 12)) return true;
    }
  return false;
}

const sizes = new Map([
  ["5x3", 1],
  ["5x4", 2],
  ["7x5", 3],
  ["8x5", 4],
  ["10x5", 5],
]);

function detect(buf, w, h) {
  const a = anchors(buf, w, h);
  const f = fit(a, w, h);
  if (!f) return null;
  const cells = project(buf, w, h, a, f);
  // 文字碎片可能落在网格外侧。只剔除没有环或事件色佐证的孤立边列。
  const strong = cells.filter((p) => p.appearance !== "label");
  if (strong.length < 6) return null;
  const min = Math.min(...strong.map((p) => p.c)),
    max = Math.max(...strong.map((p) => p.c));
  const kept = cells.filter((p) => p.c >= min && p.c <= max);
  const top = Math.min(...kept.map((p) => p.r)),
    bottom = Math.max(...kept.map((p) => p.r));
  let cols = max - min + 1;
  const rows = bottom - top + 1;
  // 第三层边列可能全是暗环。只补居中网格缺失的坐标轴，复核标题和布局后才使用。
  let shift = 0;
  if (cols === 6 && rows === 5) {
    const middle = (Math.min(...kept.map((p) => p.x)) + Math.max(...kept.map((p) => p.x))) / 2;
    const offset = (middle - w / 2) / f.gap;
    if (Math.abs(Math.abs(offset) - 0.5) < 0.14) {
      cols = 7;
      shift = offset > 0 ? 1 : 0;
    }
  }
  const floor = sizes.get(cols + "x" + rows);
  if (!floor || kept.length < cols * rows * 0.48)
    return { map: false, text: "网格不完整，请展开地图并收起遮挡。", cells: [], links: [] };
  for (const cell of kept) {
    cell.c -= min - shift;
    cell.r -= top;
    if (cell.appearance === "label") cell.appearance = "";
    if ([1, 2, 3, 4].includes(floor) && !["clearing", "end"].includes(cell.appearance)) {
      const hit = icons.atCenter(buf, w, h, cell, f.gap);
      if (hit && hit.appearance !== "end") Object.assign(cell, hit);
    }
  }
  const observed = kept.filter((c) => c.centeredLabel || c.appearance);
  return {
    map: true,
    floor,
    cols,
    rows,
    cells: observed,
    links: corridors(buf, w, observed, f.gap),
    gridStep: f.gap,
    padded: max - min + 1 < cols,
    text: "",
  };
}

// 通路横截面有一条亮脊和两侧暗边，沿线连续出现才用于消歧。
function corridors(buf, w, cells, gap) {
  const links = [];
  for (const a of cells)
    for (const b of cells) {
      const dx = b.c - a.c,
        dy = b.r - a.r;
      if (dx < 0 || dy < 0 || dx + dy !== 1) continue;
      let votes = 0;
      for (let i = 0; i < 11; i++) {
        const t = 0.34 + 0.032 * i;
        const x = a.x + t * (b.x - a.x),
          y = a.y + t * (b.y - a.y);
        const sample = (d) => buf[4 * (Math.round(y + dx * d) * w + Math.round(x + dy * d)) + 1];
        let peak = 0,
          left = 255,
          right = 255;
        for (let d = 0; d <= gap * 0.06; d++) {
          if (d <= gap * 0.018) peak = Math.max(peak, sample(-d), sample(d));
          else {
            left = Math.min(left, sample(-d));
            right = Math.min(right, sample(d));
          }
        }
        if (peak > Math.max(left, right) + 14) votes++;
      }
      if (votes >= 9) links.push({ a: [a.c, a.r], b: [b.c, b.r], sure: true });
    }
  return links;
}

module.exports = { detect };
