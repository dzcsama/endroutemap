// 用固定词表识别节点下方的印刷白字。每个完整标签有一份独立的字形特征。
const features = Object.entries(require("./labels.json")).map(([name, raw]) => {
  const pixels = Buffer.from(raw, "base64");
  const sum = pixels.reduce((a, b) => a + b, 0);
  const norm = Math.sqrt(pixels.reduce((a, b) => a + b * b, 0) - (sum * sum) / pixels.length);
  return { name, values: Float32Array.from(pixels, (p) => (p - sum / pixels.length) / norm) };
});

function region(frame, cx, cy, gap, heading = false, threshold = 53) {
  const { pixels, width, height } = frame;
  const x0 = Math.max(0, Math.round(cx - gap * (heading ? 0.64 : 0.42)));
  const x1 = Math.min(width, Math.round(cx + gap * (heading ? 0.64 : 0.42)));
  const y0 = Math.max(0, Math.round(cy + gap * (heading ? 0 : 0.108)));
  const y1 = Math.min(height, Math.round(cy + gap * (heading ? 0.34 : 0.453)));
  const w = x1 - x0,
    h = y1 - y0;
  if (w < 10 || h < 5) return null;
  const ink = new Uint8Array(w * h);
  const rows = new Uint16Array(h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = ((y + y0) * width + x + x0) * 4;
      const b = pixels[i],
        g = pixels[i + 1],
        r = pixels[i + 2];
      const light = Math.min(r, g, b);
      const v = light - (Math.max(r, g, b) - light) * 0.9;
      if (v > threshold) {
        ink[y * w + x] = v;
        rows[y]++;
      }
    }
  // 连续有笔画的行给出行高，再取居中的字串。只收一行，避免读到相邻格和 HUD。
  let best = null;
  for (let top = 0; top < h; top++) {
    const minInk = Math.max(2, gap * 0.018);
    if (rows[top] < minInk) continue;
    let bottom = top;
    while (bottom + 1 < h && rows[bottom + 1] >= minInk) bottom++;
    const bh = bottom - top + 1;
    if (bh >= Math.max(6, gap * 0.062) && bh <= gap * (heading ? 0.225 : 0.159)) {
      const cols = new Uint16Array(w);
      for (let y = top; y <= bottom; y++) for (let x = 0; x < w; x++) if (ink[y * w + x]) cols[x]++;
      for (let left = 0; left < w; left++) {
        if (!cols[left]) continue;
        let right = left;
        for (let i = left + 1; i < w && i - right <= bh * 0.69 + 1; i++) if (cols[i]) right = i;
        const bw = right - left + 1;
        const offset = Math.abs((right + left) * 0.5 + x0 - cx);
        if (
          offset < gap * (heading ? 0.39 : 0.094) &&
          bw >= bh * 1.5 &&
          bw <= bh * 7.5 &&
          (!best || bw > best.bw)
        ) {
          best = { ink, w, left, top, bw, bh };
        }
        left = right;
      }
    }
    top = bottom;
  }
  return best;
}

function score(crop, names) {
  if (!crop) return [];
  const { ink, w, left, top, bw, bh } = crop;
  const scores = [];
  const patches = new Map();
  for (const { name, values } of features) {
    if (!names.includes(name)) continue;
    const len = name.length;
    if (bw / bh < len * 0.78 || bw / bh > len * 1.34) continue;
    const width = len * 12;
    if (!patches.has(len)) {
      const a = new Float32Array(values.length);
      // 面积采样以保留细笔画。
      for (let y = 0; y < bh; y++)
        for (let x = 0; x < bw; x++) {
          const v = ink[(top + y) * w + left + x];
          if (!v) continue;
          const x0 = (x * width) / bw,
            x1 = ((x + 1) * width) / bw,
            y0 = (y * 12) / bh,
            y1 = ((y + 1) * 12) / bh;
          for (let j = Math.floor(y0); j < y1; j++)
            for (let i = Math.floor(x0); i < x1; i++) {
              a[j * width + i] +=
                v * (Math.min(x1, i + 1) - Math.max(x0, i)) * (Math.min(y1, j + 1) - Math.max(y0, j));
            }
        }
      const sum = a.reduce((s, v) => s + v, 0);
      const norm = Math.sqrt(a.reduce((s, v) => s + v * v, 0) - (sum * sum) / a.length);
      if (norm > 0)
        patches.set(
          len,
          a.map((v) => (v - sum / a.length) / norm),
        );
    }
    const patch = patches.get(len);
    if (!patch) continue;
    let value = 0;
    for (let i = 0; i < patch.length; i++) value += patch[i] * values[i];
    scores.push({ name, value });
  }
  return scores.sort((a, b) => b.value - a.value);
}

function recognize(frame, x, y, step, names, heading = false) {
  let best = null,
    crop = null;
  for (const threshold of heading ? [140, 200] : [66, 135, 194, 49]) {
    const area = region(frame, x, y, step, heading, threshold);
    if (!area) continue;
    if (!crop) crop = area;
    const [hit, other] = score(area, names);
    if (!hit) continue;
    const margin = hit.value - (other?.value || 0);
    if (!best || hit.value > best.value) best = { ...hit, margin };
    if (hit.value > 0.8 && margin > 0.12) break;
  }
  const accepted = best && best.value >= (heading ? 0.65 : 0.62) && best.margin > 0.08;
  return { text: accepted ? best.name : "", crop };
}
function heading(frame, names) {
  const { width: w, height: h } = frame;
  // 带窗口边框的截图会把楼层名往下挤，额外查找标题栏下方的区域。
  for (const [ratio, top] of [
    [0.5, 0],
    [0.545, 0],
    [0.525, 0.04],
  ]) {
    const result = recognize(frame, w * ratio, h * top, h * 0.2, names, true);
    if (result.text) return result.text;
  }
  return "";
}
module.exports = { recognize, heading, region };
