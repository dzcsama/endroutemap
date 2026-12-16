// 人物动画在格心左侧，白色躯干细长且带金色描边。出生点、空环和事件类型均不作为位置依据。
function evidence({ pixels, width, height }, x, y, gap) {
  let white = 0,
    gold = 0,
    rows = 0,
    body = 0;
  const left = Math.max(0, Math.round(x - 0.38 * gap)),
    right = Math.min(width, Math.round(x - 0.09 * gap));
  const top = Math.max(0, Math.round(y - 0.2 * gap)),
    bottom = Math.min(height, Math.round(y + 0.23 * gap));
  for (let j = top; j < bottom; j++) {
    let count = 0;
    for (let i = left; i < right; i++) {
      const p = 4 * (j * width + i),
        b = pixels[p],
        g = pixels[p + 1],
        r = pixels[p + 2];
      if (Math.min(r, g, b) > 211) {
        count++;
        if (i > x - 0.31 * gap && i < x - 0.16 * gap) body++;
      }
      if (r > 135 && g > 112 && Math.min(r, g) - b > 47 && Math.abs(r - g) < 65) gold++;
    }
    white += count;
    if (count >= gap * 0.023) rows++;
  }
  return { white: white / gap ** 2, gold: gold / gap ** 2, body: body / gap ** 2, span: rows / gap };
}
function locate(frame, positions, gap) {
  if (!Number.isFinite(gap) || gap < 32) return null;
  const matches = positions.filter(({ x, y }) => {
    const { body, white, span, gold } = evidence(frame, x, y, gap);
    return body > 0.011 && white < 0.054 && span > 0.23 && body > white * 0.58 && gold > 0.0005;
  });
  return matches.length === 1 ? matches[0] : null;
}
module.exports = { locate };
