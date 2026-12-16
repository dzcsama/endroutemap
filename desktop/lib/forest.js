// 首页环境层独立于识别画布，按背景图的 left center / cover 投影。
(() => {
  const home = document.getElementById("home");
  const canvas = document.getElementById("forest");
  const toggle = document.getElementById("motion");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const storageKey = "home.motion";
  let preference = null;
  try {
    preference = localStorage.getItem(storageKey);
  } catch {
    // 存储不可用时仅保留本次选择。
  }
  const enabled = () => (preference === null ? !reduced.matches : preference === "on");
  const tau = 2 * Math.PI;
  const { sin, cos } = Math;
  const artWidth = 1000,
    artHeight = (artWidth * 941) / 1672;
  let frame = null,
    last = null,
    time = 0,
    scene;
  let title, panel;

  // 渐变与雾纹只生成一次，绘制时复用。各层使用不同的运动幅度和速度。
  function glow(color) {
    const surface = new OffscreenCanvas(128, 128);
    const brush = surface.getContext("2d");
    const gradient = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.28, color + "92");
    gradient.addColorStop(1, color + "00");
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 128, 128);
    return surface;
  }

  function createScene() {
    const gold = glow("#ffd173"),
      jade = glow("#aeffdb");
    const mist = new OffscreenCanvas(720, 128);
    const brush = mist.getContext("2d");
    const vapor = glow("#b8e6cf");
    for (let i = 0; i < 230; i++) {
      const x = 90 + Math.random() * 540;
      const y = 55 + 10 * sin(x * 0.027) + Math.random() * 22;
      const width = 40 + Math.random() * 140;
      const height = 8 + Math.random() * 54;
      brush.globalAlpha = 0.12 * sin((Math.PI * (x - 90)) / 540);
      brush.drawImage(vapor, x - width / 2, y - height / 2, width, height);
    }
    const motes = Array.from({ length: 90 }, (_, i) => ({
      x: Math.random() * artWidth,
      y: 90 + Math.random() * 350,
      phase: Math.random() * tau,
      speed: 0.4 + Math.random() * 0.65,
      depth: 0.28 + Math.random() ** 2,
      warm: i % 4 !== 0,
    }));
    return { gold, jade, mist, motes };
  }

  function resize() {
    if (frame === null) return;
    const density = Math.min(devicePixelRatio, 1800 / innerWidth, 1200 / innerHeight);
    canvas.width = Math.round(innerWidth * density);
    canvas.height = Math.round(innerHeight * density);
    const scale = Math.max(innerWidth / artWidth, innerHeight / artHeight);
    const top = (innerHeight - artHeight * scale) / 2;
    ctx.setTransform(
      (canvas.width / innerWidth) * scale,
      0,
      0,
      (canvas.height / innerHeight) * scale,
      0,
      (canvas.height / innerHeight) * top,
    );
    const box = (selector) => {
      const rect = home.querySelector(selector).getBoundingClientRect();
      return {
        left: rect.left / scale,
        right: rect.right / scale,
        top: (rect.top - top) / scale,
        bottom: (rect.bottom - top) / scale,
      };
    };
    title = box(".hero");
    panel = box(".entry");
  }

  function light(image, x, y, width, height, alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
  }

  function clearing(t) {
    // 树皮上的铭纹与林隙透光。
    const pulse = 0.5 + 0.5 * sin(t * 1.25);
    light(scene.gold, 161.5, 182.5, 58, 99, 0.09 + 0.26 * pulse);
    light(scene.gold, 161.5, 182.5, 12, 30, 0.36 + 0.62 * pulse);
    ctx.globalAlpha = 0.18 + 0.65 * pulse;
    ctx.strokeStyle = "#ffdd8b";
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(161.5, 155);
    ctx.lineTo(174, 182);
    ctx.lineTo(161.5, 211);
    ctx.lineTo(149, 182);
    ctx.closePath();
    ctx.stroke();
    ctx.save();
    ctx.translate(286, 272);
    ctx.rotate(-0.49 + 0.045 * sin(t * 0.39));
    light(scene.jade, 0, 0, 105, 257, 0.1 + 0.07 * sin(t * 0.85));
    light(scene.gold, 39, -9, 22, 213, 0.13 + 0.075 * sin(t * 0.8));
    light(scene.jade, 63, 42, 50, 265, 0.14 + 0.075 * cos(t * 0.68));
    ctx.restore();
    light(scene.mist, 450 + sin(0.17 * t) * 84, 350 + sin(0.41 * t) * 6, 500, 90, 0.23);
    light(scene.mist, 643 + sin(0.24 * t) * 65, 398 + sin(0.37 * t) * 3, 640, 66, 0.45);
    light(scene.mist, 454 + cos(0.29 * t) * 60, 421, 390, 38, 0.26);
  }

  function ripple(x, y, r, age) {
    if (age >= 1) return;
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const size = r * age * (1 - i * 0.25);
      ctx.globalAlpha = sin(Math.PI * age) * (0.44 - i * 0.17);
      ctx.strokeStyle = i ? "#e3c490" : "#b4e6ce";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(x, y, size, size * 0.095, 0, 0.26, Math.PI - 0.14);
      ctx.moveTo(x + size * cos(3.4), y + size * 0.095 * sin(3.4));
      ctx.ellipse(x, y, size, size * 0.095, 0, 3.4, 6.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 先随风飘落，再从同一落点扩散出两层涟漪。
  function leaf(t, x, y, dx, dy) {
    const age = t % 13;
    if (age >= 8) {
      ripple(x, y, 55, (age - 8) / 5);
      return;
    }
    const remaining = 1 - age / 8;
    const px = x - dx * remaining + 32 * sin(age * 1.65) * sin(Math.PI * remaining);
    const py = y - dy * remaining + 5 * sin(age * 3) * sin(Math.PI * remaining);
    const fade = Math.min(1, age, distance(px, py, title) / 25, distance(px, py, panel) / 20);
    if (!fade) return;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(0.65 + sin(age * 1.65) * 1.28);
    ctx.scale(1, cos(age * 2.4));
    ctx.globalAlpha = 0.9 * fade;
    ctx.fillStyle = "#d2a762";
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(0, -5, 6, 0);
    ctx.quadraticCurveTo(1, 4, -6, 0);
    ctx.fill();
    ctx.strokeStyle = "#ffde9b";
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    ctx.restore();
  }

  function water(t) {
    leaf(t + 1.5, 509, 451, 98, 292);
    leaf(t + 8, 649, 462, 69, 358);
    ripple(429, 496, 57, (t * 0.17 + 0.3) % 1);
    ripple(588, 515, 81, (t * 0.15 + 0.65) % 1);
    for (let i = 0; i < 34; i++) {
      const x = 375 + sin(i * 17) * 105 + 7 * sin(t + i);
      const y = 458 + ((i * 37) % 70);
      light(i % 3 ? scene.gold : scene.jade, x, y, 7 + (i % 9) * 2, 1.5, 0.21 + 0.21 * sin(t * 2 + i * 9));
    }
  }

  function distance(x, y, rect) {
    return Math.max(0, rect.left - x, x - rect.right, rect.top - y, y - rect.bottom);
  }
  function fireflies(t) {
    for (const { x, y, phase, speed, depth, warm } of scene.motes) {
      const a = t * speed + phase;
      const px = x + depth * (21 * sin(a * 0.81) + 6 * cos(a * 1.8));
      const py = y + depth * (18 * cos(a * 0.68) + 5 * sin(a * 1.3));
      const fade = Math.min(1, distance(px, py, title) / 23, distance(px, py, panel) / 18);
      if (!fade) continue;
      const intensity = (0.18 + 0.82 * (0.5 + 0.5 * sin(2.1 * a + phase)) ** 2) * fade;
      const radius = depth * (0.95 + 0.54 * intensity);
      const color = warm ? scene.gold : scene.jade;
      light(color, px, py, 19 * radius, 19 * radius, intensity * 0.44);
      ctx.globalAlpha = Math.sqrt(intensity);
      ctx.fillStyle = warm ? "#fff2ab" : "#cefff6";
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, tau);
      ctx.fill();
      if (py > 385 && px > 400) light(color, px, 900 - py, 6, 16, intensity * 0.3);
    }
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (last !== null && now - last < 32) return;
    if (last !== null) time += Math.min(100, now - last) / 1000;
    last = now;
    ctx.clearRect(0, 0, artWidth, artHeight);
    clearing(time);
    water(time);
    fireflies(time);
  }

  function sync() {
    const on = enabled();
    toggle.setAttribute("aria-checked", String(on));
    toggle.title = on ? "关闭环境动效" : "开启环境动效";
    const active = on && !home.hidden && !document.hidden;
    canvas.hidden = !active;
    if (active && frame === null) {
      scene ??= createScene();
      frame = requestAnimationFrame(draw);
      resize();
    } else if (!active && frame !== null) {
      cancelAnimationFrame(frame);
      frame = last = null;
      canvas.width = canvas.height = 0;
    }
  }
  toggle.hidden = false;
  toggle.onclick = () => {
    preference = enabled() ? "off" : "on";
    sync();
    try {
      localStorage.setItem(storageKey, preference);
    } catch {
      /* 仅本次生效 */
    }
  };
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  new MutationObserver(sync).observe(home, { attributes: true, attributeFilter: ["hidden"] });
  document.fonts.ready.then(resize);
  sync();
})();
