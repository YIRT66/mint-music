const { sin, cos, PI } = Math;
const tau = PI * 2;
function meteor(c, w, t, paper) {
  for (let i = 0; i < 13; i++) {
    const cycle = t * (0.155 + (i % 4) * 0.043) + i * 0.618,
      f = cycle % 1;
    if (f > 0.53) continue;
    const u = f / 0.53;
    const x =
      w * (((0.73 * i + 0.137 * Math.floor(cycle)) % 1) + 0.28) - u * w * 0.65;
    const y = 28 + ((i * 139) % 551) + u * 370;
    const length = 118 + (i % 4) * 64;
    c.save();
    c.translate(x, y);
    c.rotate(-0.51);
    c.globalAlpha = 0.82 * sin(u * PI);
    const streak = c.createLinearGradient(0, 0, length, 0);
    streak.addColorStop(0, paper ? "#914826" : "#fff8d8");
    streak.addColorStop(1, paper ? "#bb743800" : "#73aeff00");
    c.fillStyle = streak;
    c.beginPath();
    c.moveTo(-4, 0);
    c.lineTo(0, -2.1);
    c.lineTo(length, 0);
    c.lineTo(0, 2.1);
    c.fill();
    c.fillRect(-2, -5, 3, 10);
    c.restore();
  }
}
function shower(c, w, t, paper) {
  c.strokeStyle = paper ? "#3c696b" : "#c4e6fc";
  for (let j = 0; j < 3; j++) {
    c.globalAlpha = 0.18 + j * 0.08;
    c.lineWidth = 0.9 + j * 0.62;
    c.beginPath();
    for (let i = 0; i < 55; i++) {
      const f = (t * (0.61 + j * 0.22) + i * 0.371 + j * 0.863) % 1;
      const x = (w + 312) * ((i * 0.618 + j * 0.071) % 1) - f * 266;
      const y = f * 1020 - 106,
        len = 23 + j * 17;
      c.moveTo(x, y);
      c.lineTo(x - len * 0.26, y + len);
    }
    c.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const u = (t * 0.69 + i * 0.42) % 1;
    c.globalAlpha = 0.5 * (1 - u);
    c.lineWidth = 1.66;
    c.beginPath();
    c.ellipse(
      w * ((i * 0.618 + 0.32) % 1),
      612 + i * 15,
      64 * u,
      9 * u,
      0,
      0,
      tau,
    );
    c.stroke();
  }
}
function cranes(c, w, t, paper) {
  const colors = paper
    ? ["#ac382b", "#d86247", "#f3916f", "#7a302d"]
    : ["#e6ad6e", "#ffe8ba", "#fff9e1", "#a98486"];
  function fold(n, ...a) {
    c.fillStyle = colors[n];
    c.beginPath();
    c.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    c.closePath();
    c.fill();
  }
  for (let i = 0; i < 9; i++) {
    const f = (i * 0.38197 + t * (0.026 + i * 0.002)) % 1;
    const s = 0.29 + (i % 4) * 0.258;
    c.save();
    c.translate(
      f * (w + 290) - 145,
      (i % 2 ? 645 : 153) + sin(i * 2.13 + t * 0.57) * 79,
    );
    c.scale(s, s);
    c.rotate(-0.17 + 0.16 * sin(t * 1.22 + i));
    c.globalAlpha = 0.74 + 0.17 * sin(i + t * 0.56);
    const wing = sin(t * (2.2 + 0.09 * i) + i) * 31;
    fold(0, -27, 1, -68, -24, -11, 18, 18, 9);
    fold(1, -17, 6, 48, -44 + wing, 16, 12);
    fold(3, 12, 11, 37, -31, 34, -12);
    fold(2, 37, -31, 53, -21, 34, -24);
    fold(0, 14, 10, -43, -51 + wing, -19, 8, -9, 19);
    fold(2, -43, -51 + wing, -8, 1, 14, 10);
    fold(1, -9, 19, -8, 1, 14, 10);
    c.restore();
  }
}
function lanterns(c, w, t, paper) {
  for (let i = 0; i < 26; i++) {
    const f = (i * 0.713 + t * (0.023 + (i % 6) * 0.005)) % 1;
    const x = ((i * 0.618 + 0.33) % 1) * w + cos(t * 0.47 + i) * 45,
      y = 1005 - f * 1110;
    const r = 6 + (i % 6) * 3.4;
    c.save();
    c.translate(x, y);
    c.rotate(cos(t + i) * 0.145);
    c.globalAlpha = (0.36 + 0.46 * (r / 22)) * (0.92 + 0.08 * sin(t * 3 + i));
    const glow = c.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 3.8);
    glow.addColorStop(0, "#ffaf47a3");
    glow.addColorStop(1, "#ff4d1b00");
    c.fillStyle = glow;
    c.fillRect(-r * 4, -r * 4, r * 8, r * 8);
    const silk = c.createLinearGradient(0, -r * 1.36, 0, r * 1.36);
    silk.addColorStop(0, paper ? "#be2e10" : "#ed4f22");
    silk.addColorStop(0.72, "#ffa73d");
    silk.addColorStop(1, "#fff5b5");
    c.fillStyle = silk;
    c.beginPath();
    c.moveTo(-r * 0.69, r * 1.26);
    c.lineTo(-r, -r * 0.96);
    c.quadraticCurveTo(0, -r * 1.78, r, -r * 0.96);
    c.lineTo(r * 0.69, r * 1.26);
    c.closePath();
    c.fill();
    c.fillStyle = "#fff7bc";
    c.beginPath();
    c.ellipse(0, r * 1.26, r * 0.69, r * 0.18, 0, 0, tau);
    c.fill();
    c.restore();
  }
}
function leaks(c, w, t) {
  for (let i = 0; i < 3; i++) {
    const x = w * (i === 0 ? 0.04 : 0.97) + 0.13 * w * cos(t * 0.56 + i * 3);
    const y = 450 + 380 * sin(t * 0.65 + i * 2.37);
    const r = Math.min(w * 0.53, 620);
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, i === 1 ? "#ffd18caa" : "#ff6844b5");
    glow.addColorStop(0.46, i === 1 ? "#f84b3757" : "#ff982950");
    glow.addColorStop(1, "#b3331600");
    c.fillStyle = glow;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}
const overlays = { meteor, shower, cranes, lanterns, leaks };
export function paintForeground(c, w, shot, t) {
  const draw = overlays[shot.foreground];
  if (!draw) return;
  c.save();
  draw(c, w, t, shot.scene === "letterpress");
  c.restore();
}
