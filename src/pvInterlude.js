import { ease } from "./pvScenery.js";
const { sin, cos, PI } = Math,
  tau = 2 * PI;
function orbit(c, r, t, hue) {
  c.strokeStyle = hue;
  c.fillStyle = hue;
  for (let j = 0; j < 6; j++) {
    c.save();
    c.rotate(0.19 * t + j * 0.31);
    c.globalAlpha *= 0.38 + 0.075 * j;
    c.lineWidth = 1.6;
    const b = r * (0.34 + 0.24 * cos(t * 0.76 + j * 0.29));
    c.beginPath();
    c.ellipse(0, 0, r * (1 + j * 0.048), b, 0, 0, tau);
    c.stroke();
    const a = t * 0.74 + j * 1.67;
    c.beginPath();
    c.arc(r * (1 + j * 0.048) * cos(a), b * sin(a), 3 + j * 0.87, 0, tau);
    c.fill();
    c.restore();
  }
}
function record(c, r, t, art, hue) {
  c.save();
  c.rotate(t * 0.47);
  const g = c.createConicGradient(0, 0, 0);
  for (let i = 0; i <= 8; i++)
    g.addColorStop(i / 8, ["#090f1c", "#313b48", "#151726", "#11121e"][i % 4]);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.fill();
  c.strokeStyle = "#fff8ed26";
  for (let j = 0; j < 25; j++) {
    c.beginPath();
    c.arc(0, 0, r * (0.55 + 0.017 * j), 0, tau);
    c.stroke();
  }
  const rad = r * 0.51;
  c.save();
  c.beginPath();
  c.arc(0, 0, rad, 0, tau);
  c.clip();
  if (art?.naturalWidth) {
    const size = Math.min(art.naturalWidth, art.naturalHeight);
    c.drawImage(
      art,
      (art.naturalWidth - size) / 2,
      (art.naturalHeight - size) / 2,
      size,
      size,
      -rad,
      -rad,
      rad * 2,
      rad * 2,
    );
  } else {
    c.fillStyle = hue;
    c.fill();
  }
  c.restore();
  c.fillStyle = "#070913";
  c.beginPath();
  c.arc(0, 0, r * 0.068, 0, tau);
  c.fill();
  c.restore();
}
function sculpture(c, r, t, hue) {
  c.save();
  c.rotate(t * 0.12);
  c.lineWidth = 1.5;
  for (let i = 0; i < 28; i++) {
    c.save();
    c.rotate(0.045 * i + 0.44 * cos(t * 0.5 + i * 0.09));
    c.strokeStyle = i % 3 ? hue : "#f2a559";
    c.globalAlpha *= 0.26 + 0.64 * (i / 28);
    const width = r * (1 - i * 0.018),
      height = r * (0.17 + 0.55 * (0.5 + 0.5 * sin(t * 1.21 + i * 0.161)));
    c.beginPath();
    c.roundRect(-width, -height, width * 2, height * 2, Math.min(29, height));
    c.stroke();
    c.restore();
  }
  c.restore();
}
function ribbons(c, w, t, hue) {
  for (let j = 0; j < 22; j++) {
    c.save();
    c.beginPath();
    c.strokeStyle = j % 4 ? hue : "#f7bd81";
    c.globalAlpha *= 0.25 + (0.57 * j) / 22;
    c.lineWidth = j % 5 ? 1.45 : 2.7;
    for (let i = 0; i <= 96; i++) {
      const u = i / 96;
      const y =
        sin(u * PI) ** 1.8 *
        (sin(u * 11 + 0.083 * j + t * 1.74) * 129 +
          cos(5 * u - 0.145 * j - t * 0.84) * 92);
      c.lineTo(w * (u - 0.5), y);
    }
    c.stroke();
    c.restore();
  }
}
export function interlude(c, w, shot, track, art, now, still, out) {
  const t = still ? 2 : now;
  const r = Math.min(w * 0.2, 206);
  const paper = ["letterpress", "silk"].includes(shot.scene);
  const hue = paper ? "#713a34" : "#fff5d1";
  const u = still
    ? 0.5
    : Math.max(0, Math.min(1, (now - shot.time) / shot.span));
  const lead = shot.intro || shot.span < 2;
  const style = lead
    ? 0
    : shot.scene === "kinetic"
      ? shot.id % 2
        ? 2
        : 1
      : (shot.id + shot.seed) % 3;
  c.save();
  c.globalAlpha *=
    (still ? 1 : ease((now - shot.time + 0.18) / 0.64)) * (1 - ease(out));
  c.translate(w * 0.5, lead ? 355 : 393);
  const z = 0.94 + 0.09 * u + 0.026 * sin(t * 1.71);
  c.scale(z, z);
  if (style === 0) {
    orbit(c, r * 1.12, t, hue);
    record(c, r * 0.88, t, art, hue);
  } else if (style === 1) {
    ribbons(c, w * 0.93, t, hue);
    orbit(c, r * 0.68, t, hue);
  } else {
    sculpture(c, r * 1.29, t, hue);
    c.save();
    c.rotate(t * 0.68);
    c.fillStyle = hue;
    c.shadowBlur = 23;
    c.shadowColor = hue;
    c.beginPath();
    c.arc(r * 1.31, 0, 22, 0, tau);
    c.fill();
    c.restore();
  }
  c.restore();
  if (lead || style === 0) {
    c.save();
    c.textAlign = "center";
    c.fillStyle = paper ? "#392639" : "#fff8e9";
    c.shadowColor = paper ? "#fff8d6" : "#030617";
    c.shadowBlur = 10;
    c.font = '600 52px "Microsoft YaHei",sans-serif';
    c.fillText(track.title || "", w * 0.5, 641, w * 0.68);
    c.font = '400 26px "Microsoft YaHei",sans-serif';
    c.globalAlpha *= 0.84;
    c.fillText(track.artist || "", w * 0.5, 690, w * 0.65);
    c.restore();
  }
}
