// 机械轮系、柔彩光场和透视点阵。所有相位都能由播放时间直接重建。
const { sin, cos, PI } = Math,
  tau = PI * 2;
function soft(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function base(bg, light, grain) {
  return (c, w, random, palette) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, 900);
    if (light)
      soft(
        c,
        w * 0.09,
        432,
        w * 0.67,
        palette === "pine" ? "#33796f" : palette === "wine" ? "#6c4769" : light,
      );
    if (grain)
      for (let i = 0; i < 18000; i++) {
        c.fillStyle = i % 2 ? "#fffced11" : "#00000013";
        c.fillRect(random() * w, random() * 900, 1 + random() * 1.5, 1.6);
      }
  };
}
export const graphics = {
  kinetic: base("#030606", null, true),
  clockwork: base("#0e182d", "#425b66", true),
  noir: base("#050608", null, false),
  silk: base("#c6d3e3", "#9bbac6", true),
  mesh: base("#070b15", "#172342", true),
};
function gear(c, x, y, r, count, angle) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.strokeStyle = "#c1e6e6";
  c.lineWidth = 1.43;
  c.globalAlpha = 0.59;
  c.beginPath();
  for (let i = 0; i < count; i++)
    for (let j = 0; j < 4; j++) {
      const a = ((i + [0, 0.12, 0.54, 0.68][j]) / count) * tau;
      const radius = r + (j === 0 || j === 3 ? 0 : Math.min(14, r * 0.115));
      c.lineTo(cos(a) * radius, sin(a) * radius);
    }
  c.closePath();
  c.stroke();
  for (const m of [0.14, 0.22, 0.79, 0.91]) {
    c.beginPath();
    c.arc(0, 0, r * m, 0, tau);
    c.stroke();
  }
  for (let j = 0; j < 6; j++) {
    c.rotate(PI / 3);
    c.beginPath();
    c.moveTo(0.22 * r, 0);
    c.lineTo(r * 0.79, 0);
    c.stroke();
    c.beginPath();
    c.arc(0.62 * r, r * 0.17, r * 0.045, 0, tau);
    c.stroke();
  }
  c.restore();
}
function clockwork(c, w, t) {
  const x = w * 0.038,
    y = 423,
    r = Math.min(332, w * 0.274);
  c.save();
  c.translate(x, y);
  c.scale(0.94 + 0.055 * cos(t * 0.21), 1);
  soft(c, 0, 0, r * 1.45, "#a9dbcf60");
  gear(c, 0, 0, r, 66, t * 0.051);
  gear(c, r * 0.76, r * 0.784, r * 0.27, 24, -t * 0.14);
  gear(c, r * 0.235, -r * 0.441, r * 0.217, 18, -t * 0.19);
  gear(c, r * 0.629, -r * 0.189, r * 0.161, 15, t * 0.24);
  c.strokeStyle = "#d5f3f1a8";
  c.fillStyle = "#caefedc2";
  for (let j = 0; j < 3; j++) {
    c.beginPath();
    c.arc(0, 0, r + 38 + j * 24, 0, tau);
    c.stroke();
  }
  c.rotate(t * 0.07);
  for (let i = 0; i < 160; i++) {
    c.rotate(tau / 160);
    c.fillRect(r + 40, -0.75, i % 5 ? 8 : 20, 1.5);
  }
  c.rotate(-t * 0.27);
  c.fillStyle = "#f5ddaa";
  c.fillRect(-74, -1, r + 144, 2.3);
  c.beginPath();
  c.arc(r + 71, 0, 5, 0, tau);
  c.fill();
  c.restore();
}
function mesh(c, w, t) {
  c.save();
  for (let i = 0; i < 23; i++) {
    const life = (t * 0.049 + i * 0.618) % 1,
      yaw = i * 2.2 + t * 0.34,
      pitch = sin(t * 0.25 + i) * 1.1;
    const size = (18 + life * 90) * (i % 3 === 0 ? 1.21 : 0.72);
    const x = w * (0.5 + (0.18 + life * 0.55) * cos(i * 2.6 + t * 0.057)),
      y = 430 + sin(i * 3.47 + t * 0.093) * (165 + life * 422);
    if (x < -size * 2 || x > w + size * 2) continue;
    c.save();
    c.translate(x, y);
    c.rotate(i + 0.19 * t);
    c.globalAlpha = sin(life * PI) * (0.32 + life * 0.55);
    c.fillStyle = i % 3 ? "#dbf1ff" : "#91c3ff";
    c.strokeStyle = "#badaff99";
    c.lineWidth = 1.1;
    if (i % 4 === 1) {
      c.globalAlpha *= 0.23;
      c.fillRect(-size, -size * 0.21, size * 2, size * 0.42);
      c.fillRect(-size * 0.21, -size, size * 0.42, size * 2);
    } else {
      const cy = cos(yaw),
        sy = sin(yaw),
        cp = cos(pitch),
        sp = sin(pitch);
      const steps = life > 0.56 ? 12 : 7;
      for (let face = 0; face < 3; face++) {
        const side = [-sy * cp, sp, cy * cp][face] > 0 ? 1 : -1;
        for (let a = 0; a <= steps; a++)
          for (let b = 0; b <= steps; b++) {
            const u = (a * 2) / steps - 1,
              v = (b * 2) / steps - 1;
            const px = face === 0 ? side : u,
              py = face === 1 ? side : face === 0 ? u : v,
              pz = face === 2 ? side : v;
            const z = pz * cy - px * sy;
            const zoom = size / (2.45 - 0.29 * (py * sp + z * cp));
            const radius = 1.12 + life * 1.18;
            c.fillRect(
              (px * cy + pz * sy) * zoom,
              (py * cp - z * sp) * zoom,
              radius,
              radius,
            );
          }
      }
    }
    c.restore();
  }
  c.restore();
}
export function graphicMotion(c, w, shot, t) {
  if (shot.scene === "kinetic") {
    c.save();
    c.strokeStyle = "#d0d8df66";
    c.lineWidth = 1.2;
    c.fillStyle = "#fffbe4";
    for (let j = 0; j < 4; j++) {
      c.save();
      c.translate(j % 2 ? w - 72 : 72, j > 1 ? 828 : 72);
      c.scale(j % 2 ? -1 : 1, j > 1 ? -1 : 1);
      c.beginPath();
      c.moveTo(0, 92);
      c.lineTo(0, 0);
      c.lineTo(126, 0);
      c.stroke();
      c.fillRect(0, -1, 18, 2);
      c.restore();
    }
    for (let i = 0; i < 118; i++) {
      const f = (t * 0.048 + i * 0.619) % 1;
      const x = (w + 80) * f - 40,
        y = 45 + ((i * 123.03) % 806) + sin(t * 0.4 + i) * 27;
      c.globalAlpha = (0.32 + 0.3 * sin(t * 1.1 + i)) * sin(f * PI);
      c.fillStyle = i % 7 ? "#eeeaff" : "#ffd349";
      c.fillRect(x, y, 2.2, 2.2);
      if (i % 11 === 0) {
        c.fillRect(x - 6, y, 14, 1);
        c.fillRect(x, y - 7, 1, 15);
      }
    }
    c.restore();
  }
  if (shot.scene === "clockwork") clockwork(c, w, t);
  if (shot.scene === "mesh") mesh(c, w, t);
  if (shot.scene === "silk") {
    c.save();
    c.translate(w / 2, 450);
    for (let i = 0; i < 5; i++) {
      c.save();
      c.rotate(0.47 * sin(t * 0.29 + i) - 0.41);
      c.scale(1.5, 0.66 + 0.18 * cos(i + t * 0.29));
      soft(
        c,
        w * 0.28 * cos(t * 0.28 + 1.8 * i),
        490 * sin(i * 1.46 + t * 0.21),
        Math.min(w * 0.66, 720),
        ["#ffb4cc", "#9df1cf", "#8592c9", "#ffc2e0", "#fff5e1"][i] + "dd",
      );
      c.restore();
    }
    c.restore();
  }
  if (shot.scene === "noir") {
    soft(c, w * (0.5 + 0.18 * sin(t * 0.31)), 418, w * 0.43, "#29353757");
    c.fillStyle = "#adeae5";
    const p =
      shot.words && shot.span
        ? Math.min(1, Math.max(0, (t - shot.time) / shot.span))
        : 0;
    c.fillRect(w * 0.19, 481, w * 0.62, 0.6);
    c.fillRect(w * 0.19, 479, w * 0.62 * p, 2);
  }
}
// 环绕文字只取相邻歌词，间奏不生成或重复歌词。
export function typeSurround(c, w, shots, index, t, still) {
  const shot = shots[index],
    name = shot.scene;
  if (!graphics[name] || name === "kinetic" || shot.interlude) return;
  const age = still
    ? 1
    : Math.min(
        1,
        Math.max(0, (t - shot.time) / Math.min(0.58, shot.span * 0.36)),
      );
  const offset = (1 - age) ** 3;
  const drift = still ? 0 : t;
  c.save();
  c.textBaseline = "middle";
  c.textAlign = "center";
  for (let j = -3; j <= 3; j++) {
    if (j === 0) continue;
    const other = shots[index + j];
    if (!other?.words) continue;
    const text = other.words.map((g) => g.text).join("");
    const v = j + offset;
    c.save();
    c.globalAlpha = (1 - Math.min(1, Math.abs(v) / 4)) * 0.64 * (1 - offset);
    c.fillStyle = "#cfece9";
    c.font = '300 38px "Microsoft YaHei Light","Microsoft YaHei",sans-serif';
    if (name === "clockwork") {
      c.translate(w * 0.038, 423);
      c.rotate(v * 0.252 + 0.023 * sin(drift * 0.33));
      c.textAlign = "left";
      c.font = '300 30px "Microsoft YaHei Light",sans-serif';
      c.fillText(text, Math.min(w * 0.36, 435), 0, w * 0.43);
    } else if (name === "silk") {
      const x = w * (0.5 + 0.28 * sin(j * 4.3 + drift * 0.16)),
        y = 414 + v * 119 + cos(drift * 0.49 + j) * 27;
      const span = Math.min(w * 0.42, c.measureText(text).width + 64);
      c.fillStyle = j % 2 ? "#fff2f8dc" : "#d86eaa98";
      c.beginPath();
      c.roundRect(x - span / 2, y - 34, span, 68, 34);
      c.fill();
      c.fillStyle = "#452846";
      c.fillText(text, x, y, span - 41);
    } else if (name === "noir") {
      c.font =
        "300 " +
        Math.min(75, w * 0.061) +
        'px "Microsoft YaHei Light","Microsoft YaHei",sans-serif';
      c.globalAlpha *= 0.55;
      c.fillText(text, w * 0.5, 403 + v * 148, w * 0.76);
    } else {
      c.globalAlpha *= 0.31;
      c.font = '300 36px "Microsoft YaHei Light",sans-serif';
      c.fillText(text, w * (0.5 + 0.16 * cos(j * 2)), 420 + v * 145, w * 0.47);
    }
    c.restore();
  }
  c.restore();
}
