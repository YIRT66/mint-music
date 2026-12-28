// 近景、气流和水面各自按播放时钟取样，拖动时无须积累粒子状态。
const { cos, sin, pow, PI } = Math;
function light(c, x, y, r, hue, amount) {
  const brush = c.createRadialGradient(x, y, 0, x, y, r);
  brush.addColorStop(0, hue + amount);
  brush.addColorStop(0.28, hue + "25");
  brush.addColorStop(1, hue + "00");
  c.fillStyle = brush;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function aurora(c, w, t, shot) {
  const primary = shot.accent || "#7fffe0";
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let j = 0; j < 3; j++) {
    const col = [primary, "#8272ff", "#1ed0ff"][j];
    const grad = c.createLinearGradient(0, -280, 0, 36);
    grad.addColorStop(0, col + "00");
    grad.addColorStop(0.65, col + "32");
    grad.addColorStop(0.865, col + "6a");
    grad.addColorStop(1, col + "00");
    c.save();
    c.translate(0, 193 + 105 * j + sin(t * 0.49 - j) * 45);
    c.transform(1, -0.07, 0.44, 1, 0, 0);
    c.fillStyle = grad;
    // 一束束极细的光柱沿同一条曲线起伏。
    for (let i = -45; i < 172; i++) {
      const x = (i * w) / 135,
        u = x / w;
      const amp =
        0.52 +
        0.35 * sin(u * 6.1 + t * 0.42 + j) +
        0.08 * sin(i * 0.83 + j + t * 1.71);
      const y =
        104 * sin(u * 5.7 + 0.45 * t + j * 1.9) +
        36 * cos(u * 12.5 - t * 0.48 + j) +
        35 * sin(u * 3.7 + t * 0.6);
      c.globalAlpha = Math.max(0, amp) * 0.76;
      c.save();
      c.translate(x, y);
      c.scale(1, 0.85 + 0.26 * sin(u * 11 + t * 0.45));
      c.fillRect(0, -280, w / 135 + 0.9, 316);
      c.restore();
    }
    c.restore();
  }
  c.restore();
}
function comets(c, w, t) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 9; i++) {
    const progress = (t * (0.14 + i * 0.004) + i * 0.723) % 1;
    const x = w * (1.28 - 1.6 * progress) + cos(i * 72) * 180,
      y = -194 + progress * 747 + (i % 3) * 111;
    c.save();
    c.translate(x, y);
    c.rotate(-0.38);
    const len = 80 + 67 * (i % 4),
      streak = c.createLinearGradient(0, 0, len, 0);
    streak.addColorStop(0, "#fff9da");
    streak.addColorStop(0.2, "#8dfaffaa");
    streak.addColorStop(1, "#51baff00");
    c.fillStyle = streak;
    c.globalAlpha = sin(progress * PI) ** 2 * (i % 3 ? 0.58 : 0.92);
    c.beginPath();
    c.moveTo(-3, 0);
    c.lineTo(len, -1);
    c.lineTo(-2, 2.3);
    c.closePath();
    c.fill();
    light(c, 0, 0, 23, "#a8efff", "dc");
    c.restore();
  }
  c.restore();
}
function rain(c, w, t, seed) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 85; i++) {
    const dist = (i * 0.781 + seed * 0.003) % 1;
    const x =
      (((i * 0.7143 + sin(i) * 0.01 + t * 0.027 * dist) % 1.05) - 0.025) * w;
    const y = 711 + dist ** 1.62 * 184 + sin(i * 12 + t * 3.2) * 3;
    c.globalAlpha =
      (0.13 + 0.21 * (1 + cos(t * 3.55 + i))) * (0.85 - dist * 0.41);
    c.fillStyle = i % 3 ? "#90b6ff" : "#ffb46c";
    c.fillRect(x, y, 5 + 27 * dist, 1 + dist * 1.8);
  }
  // 飞驰的车灯及其水面投影。
  const x = ((t * 85) % (w + 780)) - 420;
  for (let i = 0; i < 6; i++) {
    const px = x - i * 75;
    if (px < -80 || px > w + 64) continue;
    c.globalAlpha = 0.89;
    c.fillStyle = "#fff1c4";
    c.fillRect(px, 661, 47, 3);
    light(c, px + 47, 662, 32, "#ffaf58", "b0");
    c.fillStyle = "#ffdfab";
    c.globalAlpha = 0.22;
    for (let j = 0; j < 14; j++)
      c.fillRect(px + sin(t * 5 + j) * j, 713 + j * 3, 30 - j * 1.4, 1.25);
  }
  c.restore();
}
function film(c, w, t, paper) {
  c.save();
  c.globalCompositeOperation = paper ? "source-over" : "lighter";
  for (let i = 1; i <= 13; i++) {
    const q = (i * 0.3817 + t * (0.013 + i * 0.0009)) % 1;
    const x = q * (w + 380) - 190,
      y = 675 + (i % 5) * 72 + sin(i + t * 0.63) * 54;
    const r = (18 + (i % 4) ** 2 * 8) * (1 + 0.22 * cos(t * 1.2 + i));
    c.globalAlpha = 0.21 + 0.17 * sin(i + t);
    light(c, x, y, r, paper ? "#ffe8bc" : i % 3 ? "#72b9ff" : "#ffba67", "90");
  }
  c.restore();
}
function giantRipples(c, w, t, shot) {
  const x = w * (0.766 + 0.018 * sin(t * 0.25)),
    y = 339;
  c.save();
  c.translate(x, y);
  c.lineWidth = 1.5;
  c.strokeStyle = "#a83d27";
  for (let i = 0; i < 4; i++) {
    const u = (t * 0.097 + i * 0.25) % 1;
    c.globalAlpha = (1 - u) * 0.43;
    c.beginPath();
    c.arc(0, 0, 191 + u * 320, -PI + 0.3 * sin(t * 0.21), 0.12 + PI * u);
    c.stroke();
  }
  c.restore();
  // 两层雾带在山脚穿过，前景墨线的速度比远山快。
  c.save();
  for (let j = 0; j < 3; j++) {
    const y = 582 + j * 114;
    const grad = c.createLinearGradient(0, y - 43, 0, y + 72);
    grad.addColorStop(0, "#ffe7cd00");
    grad.addColorStop(0.62, "#fff3d868");
    grad.addColorStop(1, "#fff3d800");
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(-8, y + 99);
    for (let i = -1; i <= 72; i++)
      c.lineTo(
        (w * i) / 72,
        y -
          22 +
          24 * sin(i * 0.17 + j + t * (0.27 + j * 0.08)) +
          9 * cos(i * 0.32 - t * 0.74),
      );
    c.lineTo(w + 8, y + 99);
    c.fill();
  }
  c.restore();
}
function press(c, w, t) {
  c.save();
  c.translate(w * 0.21, 366);
  c.rotate(-0.35 + t * 0.06);
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = i === 3 ? "#fff2d9" : "#251927";
    c.lineWidth = i === 3 ? 7 : 2;
    c.beginPath();
    c.arc(0, 0, 144 + i * 26, -i * 0.36, 3.9 - i * 0.4);
    c.stroke();
  }
  c.restore();
}
export function atmosphere(c, w, t, shot, particles) {
  const style = shot.scene;
  if (style === "lumen") {
    aurora(c, w, t, shot);
    if (particles) comets(c, w, t);
  }
  if (style === "festival") {
    rain(c, w, t, shot.seed);
    if (particles) film(c, w, t, false);
  }
  if (style === "letterpress") {
    giantRipples(c, w, t, shot);
    if (particles) film(c, w, t, true);
  }
  if (style === "cutout") press(c, w, t, shot);
}
