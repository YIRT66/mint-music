const { sin, cos, PI } = Math,
  tau = PI * 2;
function disk(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
}
function crop(c, img, x, y, w, h, u = 0.5, v = 0.5, z = 1) {
  const iw = img.naturalWidth || img.width,
    ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, h / ih) * z;
  const sw = w / scale,
    sh = h / scale;
  c.drawImage(img, (iw - sw) * u, (ih - sh) * v, sw, sh, x, y, w, h);
}
function orrery(c, w, img, t, beat, hue, paper) {
  const x = w * (0.54 + 0.046 * sin(0.24 * t)),
    y = 404 + 32 * cos(0.35 * t);
  const r = Math.min(w * 0.36, 333) * (1 + 0.04 * beat);
  c.fillStyle = paper ? "#f8ecd0ae" : "#02081f93";
  c.fillRect(0, 0, w, 900);
  c.save();
  c.translate(x, y);
  c.save();
  disk(c, 0, 0, r);
  c.clip();
  c.rotate(0.065 * sin(t * 0.32));
  crop(c, img, -r, -r, r * 2, r * 2, 0.5 + 0.28 * cos(t * 0.17), 0.5, 1.08);
  const shade = c.createRadialGradient(-0.22 * r, -0.48 * r, 0, 0, 0, r);
  shade.addColorStop(0, paper ? "#fff3de9b" : "#08082724");
  shade.addColorStop(0.86, paper ? "#ffe8bcab" : "#03062086");
  shade.addColorStop(1, paper ? "#fff2cf" : "#02031aeb");
  c.fillStyle = shade;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
  c.strokeStyle = paper ? "#77522d" : "#f9df9d";
  c.fillStyle = c.strokeStyle;
  for (let j = 0; j < 4; j++) {
    c.save();
    c.rotate((j % 2 ? 1 : -1) * t * (0.045 + j * 0.024) + j * 1.724);
    const radius = r * (1.025 + j * 0.157) + j * beat * 4;
    c.lineWidth = j === 0 ? 2.65 : 1.35;
    c.globalAlpha = j ? 0.54 : 0.89;
    disk(c, 0, 0, radius);
    c.stroke();
    if (j === 1) {
      for (let i = 0; i < 120; i++) {
        c.rotate(tau / 120);
        c.fillRect(radius - 3, -0.86, i % 5 ? 5 : 17, 1.72);
      }
    }
    c.globalAlpha = 0.93;
    disk(c, radius, 0, 4 + j * 2.2);
    c.fill();
    disk(c, radius, 0, 10 + j * 3.4);
    c.stroke();
    c.beginPath();
    c.lineWidth = 3;
    c.arc(0, 0, radius, 0.12, 0.48 + j * 0.29);
    c.stroke();
    c.restore();
  }
  c.rotate(-0.32 + 0.09 * sin(t * 0.31));
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.ellipse(
      0,
      0,
      r * (2.35 + i * 0.1),
      r * (0.47 + i * 0.06),
      0,
      -0.28,
      PI + 0.23,
    );
    c.globalAlpha = 0.64 - i * 0.33;
    c.stroke();
  }
  c.restore();
}
function celluloid(c, w, img, cover, t, beat, hue, paper) {
  c.fillStyle = paper ? "#f6e4caba" : "#100b1aa0";
  c.fillRect(0, 0, w, 900);
  c.save();
  c.translate(w / 2, 441 + sin(t * 0.61) * 23);
  c.rotate(-0.125 + 0.04 * sin(t * 0.4));
  const h = 487 + beat * 14,
    pitch = Math.min(795, Math.max(470, w * 0.52));
  c.fillStyle = "#111119";
  c.fillRect(-w, -h / 2 - 39, w * 2, h + 78);
  const drift = (t * 89) % (pitch * 2);
  for (let i = -Math.ceil(w / pitch) - 1; i <= Math.ceil(w / pitch) + 2; i++) {
    const x = i * pitch + drift - pitch;
    if (x > w * 0.7 || x + pitch < -w * 0.7) continue;
    const alt = i % 2 === 0;
    crop(
      c,
      alt && cover ? cover : img,
      x + 8,
      -h / 2,
      pitch - 16,
      h,
      0.48 + 0.4 * sin(i * PI + 0.23 * t),
      0.46,
      alt ? 1 : 1.4,
    );
    c.fillStyle = paper ? "#fff5dfae" : "#0a102373";
    c.fillRect(x + 8, -h / 2, pitch - 16, h);
    c.fillStyle = "#f6dfbb";
    for (let j = 0; j < 16; j++)
      for (const sy of [-1, 1]) {
        const px = x + ((j + 0.5) * pitch) / 16;
        c.beginPath();
        c.roundRect(px - 10, sy * (h / 2 + 19) - 7, 20, 14, 3);
        c.fill();
      }
    c.fillStyle = hue;
    c.fillRect(x + 8, h / 2 - 3, pitch - 16, 3);
  }
  c.restore();
  const flare = c.createLinearGradient(0, 0, w, 0);
  flare.addColorStop(0, "#ff722b8c");
  flare.addColorStop(0.19, "#ff852600");
  flare.addColorStop(0.84, "#fa471000");
  flare.addColorStop(1, "#ff342244");
  c.fillStyle = flare;
  c.fillRect(0, 0, w, 900);
}
function garden(c, w, img, t, beat, hue, paper) {
  c.fillStyle = paper ? "#fbf0dadd" : "#091d32db";
  c.fillRect(0, 0, w, 900);
  const r = Math.min(318, w * 0.335),
    x = w * 0.752 + sin(t * 0.25) * 19,
    y = 388 + cos(t * 0.33) * 11;
  c.save();
  disk(c, x, y, r);
  c.clip();
  crop(
    c,
    img,
    x - r,
    y - r,
    r * 2,
    r * 2,
    0.5 + 0.4 * sin(t * 0.24),
    0.5,
    1.09 + beat * 0.045,
  );
  c.fillStyle = paper ? "#fcdeae40" : "#0a192b62";
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
  c.strokeStyle = paper ? "#9d713c" : "#ffdc9c";
  c.lineWidth = 2;
  disk(c, x, y, r + 11);
  c.stroke();
  c.beginPath();
  c.arc(x, y, r + 20, -1.94 + t * 0.07, 1.09 + t * 0.07);
  c.stroke();
  c.fillStyle = paper ? "#c64129" : "#fdd6a6";
  disk(c, x + r * 0.52, y - r * 0.56, r * 0.185);
  c.fill();
  // 层叠的山脊各自移动，近景比远景快，山形不随镜头切换重置。
  const inks = paper
    ? ["#74948669", "#40696291", "#1c4744bb", "#122e32"]
    : ["#50889866", "#37627f9e", "#193655cf", "#071831"];
  for (let j = 0; j < 4; j++) {
    c.fillStyle = inks[j];
    c.beginPath();
    c.moveTo(0, 900);
    for (let p = 0; p <= w + 5; p += 5) {
      const u = (p / w) * 7 + t * (0.029 + 0.027 * j) + j * 2.9;
      const ridge =
        67 * sin(u * 1.63) +
        23 * sin(u * 4.71) +
        10 * sin(u * 9.71) +
        4 * sin(u * 33) +
        1.64 * sin(u * 76);
      c.lineTo(
        p,
        614 + j * 72 + ridge - 127 * Math.pow(Math.abs(p / w - 0.5) * 2, 2),
      );
    }
    c.lineTo(w, 900);
    c.closePath();
    c.fill();
  }
  c.fillStyle = paper ? "#273a34" : "#f4dfba";
  for (let j = 0; j < 7; j++) {
    const bx = w * ((0.32 + t * 0.022 - j * 0.035) % 1.23) - 40,
      by = 157 + sin(j * 0.85 + t * 0.3) * 32 + j * 4;
    const tilt = sin(j + t * 4) * 5;
    c.beginPath();
    c.moveTo(bx - 17, by - 6 + tilt);
    c.quadraticCurveTo(bx - 6, by - 6, bx, by);
    c.quadraticCurveTo(bx + 6, by - 6, bx + 14, by - 9 + tilt);
    c.quadraticCurveTo(bx + 4, by - 3, bx, by + 4);
    c.closePath();
    c.fill();
  }
}
function facets(c, w, img, cover, t, beat, hue, paper) {
  const dx = Math.min(235, w * 0.18),
    points = [-0.36, 0.03, 0.23, 0.59, 0.83, 1.31];
  c.fillStyle = paper ? "#f9efd2" : "#0f0c1b";
  c.fillRect(0, 0, w, 900);
  for (let i = 0; i < 5; i++) {
    const edge = (j) =>
      points[j] * w + 26 * sin(t * 0.65 + j * 1.23) + beat * 12 * cos(j);
    const x = edge(i),
      right = edge(i + 1) - 8;
    c.save();
    c.beginPath();
    c.moveTo(x + dx, 0);
    c.lineTo(right + dx, 0);
    c.lineTo(right - dx, 900);
    c.lineTo(x - dx, 900);
    c.closePath();
    c.clip();
    crop(
      c,
      cover && i === 3 ? cover : img,
      x - dx,
      0,
      right - x + dx * 2,
      900,
      0.5 + 0.4 * sin(i + t * 0.24),
      0.5 + 0.33 * cos(i + t * 0.43),
      1.06 + i * 0.13,
    );
    c.fillStyle = paper ? "#fff3d5a7" : i % 2 ? "#0912275a" : "#17042332";
    c.fillRect(0, 0, w, 900);
    if (i === 1 || i === 4) {
      c.globalCompositeOperation = "source-atop";
      c.fillStyle = hue;
      c.globalAlpha = 0.46;
      c.fillRect(0, 0, w, 900);
      c.globalAlpha = 0.45;
      c.fillStyle = paper ? "#592518" : "#1b0b2c";
      for (let j = -800; j < w; j += 14) {
        c.beginPath();
        c.moveTo(j, 0);
        c.lineTo(j + 3, 0);
        c.lineTo(j + 803, 900);
        c.lineTo(j + 800, 900);
        c.fill();
      }
    }
    c.restore();
  }
  c.save();
  c.translate(w * 0.5, 450);
  c.rotate(-0.16);
  for (let j = 0; j < 7; j++) {
    const sign = j % 2 ? 1 : -1;
    const span = (0.13 + 0.34 * ((t * 0.43 + j * 0.28) % 1)) * w;
    c.fillStyle = j % 3 ? hue : "#fff5df";
    c.fillRect(
      sign * (w * 0.66 - span),
      sign * (253 + j * 19),
      sign * span,
      j % 3 ? 4 : 14,
    );
  }
  c.restore();
}
function lake(c, w, img, t, beat, hue, paper) {
  const horizon = 570 + sin(t * 0.55) * 11;
  const iw = img.naturalWidth || img.width,
    ih = img.naturalHeight || img.height;
  const scale = Math.max(w / iw, horizon / ih) * 1.14,
    sw = w / scale,
    sh = horizon / scale;
  const x = (iw - sw) * (0.5 + 0.3 * sin(t * 0.24)),
    y = (ih - sh) * 0.43;
  c.drawImage(img, x, y, sw, sh, 0, 0, w, horizon + 1);
  c.fillStyle = paper ? "#fdf0d984" : "#030c215f";
  c.fillRect(0, 0, w, horizon + 1);
  c.save();
  c.translate(0, horizon);
  c.scale(1, -1);
  for (let j = 0; j < 360; j += 6) {
    const shift =
      (sin(j * 0.124 + t * 2.5) + 0.48 * cos(j * 0.35 - t * 3.4)) *
      (0.8 + j * 0.056 + beat * 4);
    c.drawImage(
      img,
      x + shift / scale,
      y + sh - ((j + 6) * 0.92) / scale,
      sw,
      (6 * 0.92) / scale,
      0,
      -j - 6,
      w,
      6.7,
    );
  }
  c.restore();
  const tint = c.createLinearGradient(0, horizon, 0, 900);
  tint.addColorStop(0, paper ? "#eddca885" : "#0f335344");
  tint.addColorStop(1, paper ? "#264540d9" : "#020c22ef");
  c.fillStyle = tint;
  c.fillRect(0, horizon, w, 900 - horizon);
  c.fillStyle = hue;
  for (let i = 0; i < 94; i++) {
    const f = (i * 0.618 + t * 0.12) % 1;
    c.globalAlpha = (1 - f) * (0.6 + 0.3 * sin(i + t * 2));
    c.fillRect(
      w * 0.64 + sin(i * 32 + t * 0.22) * w * (0.041 + f * 0.24),
      horizon + f * f * 330,
      2 + f * 50,
      1 + f * 2.2,
    );
  }
}
const frames = { orbitarium: orrery, film: celluloid, garden, facets, lake };
export function paintFrame(c, w, shot, t, img, cover, still) {
  const draw = frames[shot.composition];
  if (!draw || !img) return;
  const onset = shot.words?.[shot.hero]?.start;
  const beat =
    still || onset == null
      ? 0
      : Math.exp(-Math.abs(t - onset) * 5) * shot.power;
  const paper = shot.scene === "letterpress";
  const hue = shot.accent || (paper ? "#a8472c" : "#ffe0a4");
  c.save();
  if (draw === celluloid || draw === facets)
    draw(c, w, img, cover?.naturalWidth ? cover : null, t, beat, hue, paper);
  else draw(c, w, img, t, beat, hue, paper);
  c.restore();
}
