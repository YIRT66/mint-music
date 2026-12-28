// 远景就绪后留在位图中。灯塔、雪、列车和日冕按歌曲时钟绘制。
const { sin, cos, PI } = Math,
  tau = PI * 2;
function rect(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
function disc(c, color, x, y, r) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}
function polygon(c, color, ...xy) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
  c.closePath();
  c.fill();
}
function halo(c, x, y, r, color) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + "00");
  rect(c, gradient, x - r, y - r, r * 2, r * 2);
}
function sky(c, w, stops, r) {
  const g = c.createLinearGradient(0, 0, 0, 900);
  stops.forEach(([p, color]) => g.addColorStop(p, color));
  rect(c, g, 0, 0, w, 900);
  for (let i = 0; i < 620; i++)
    disc(c, "#fff8dba0", w * r(), r() * 516, 0.3 + r() ** 6 * 1.33);
}
function ridge(c, w, color, y, amp, phase) {
  c.beginPath();
  c.moveTo(0, 910);
  for (let x = 0; x <= w + 4; x += 4) {
    const u = (x / w) * 9 + phase;
    c.lineTo(
      x,
      y +
        amp *
          (sin(u) * 0.74 +
            cos(2.73 * u) * 0.32 +
            0.12 * cos(9 * u) +
            0.045 * sin(21 * u) +
            0.035 * sin(102 * u)),
    );
  }
  c.lineTo(w, 910);
  c.fillStyle = color;
  c.fill();
}
function lighthouse(c, w, r, palette) {
  const dusk = palette === "wine",
    green = palette === "pine";
  sky(
    c,
    w,
    [
      [0, "#081733"],
      [0.35, dusk ? "#8a4d7f" : green ? "#1d6b78" : "#2f5f92"],
      [0.61, dusk ? "#fc7378" : green ? "#ffbf79" : "#ff907d"],
      [0.69, "#ffd69b"],
      [0.7, "#e38d79"],
      [0.79, "#475979"],
      [1, "#091936"],
    ],
    r,
  );
  const x = w * 0.266;
  halo(c, x, 568, 273, "#ff9b5dad");
  disc(c, "#fff2c2", x, 568, 69);
  for (let i = 0; i < 36; i++)
    rect(
      c,
      "#ffdbbb38",
      r() * w,
      437 + r() * 164,
      40 + r() * w * 0.28,
      r() * 4 + 0.5,
    );
  for (let i = 0; i < 400; i++)
    rect(
      c,
      i % 2 ? "#e8918f5a" : "#1a2e5966",
      w * r(),
      632 + r() * 268,
      7 + r() * 131,
      0.5 + r() * 3,
    );
  c.save();
  c.translate(w * 0.802, 630);
  polygon(
    c,
    "#1e2543",
    -w * 0.175,
    100,
    -95,
    -5,
    -22,
    -36,
    37,
    -39,
    146,
    -128,
    w * 0.33,
    -133,
    w * 0.33,
    344,
    -w * 0.18,
    344,
  );
  polygon(c, "#ffdaac", -30, -29, -15, -213, 17, -213, 34, -30);
  polygon(c, "#703044", -7, -29, 4, -213, 17, -213, 34, -30);
  polygon(c, "#d94d3d", -23, -117, -20, -150, 22, -150, 26, -117);
  for (let j = 0; j < 3; j++) rect(c, "#26223b", -5, -190 + j * 61, 7, 14);
  rect(c, "#16213c", -27, -217, 54, 8);
  rect(c, "#ffec9c", -17, -240, 34, 23);
  for (let i = -1; i <= 1; i++) rect(c, "#18253b", i * 17 - 1, -241, 2, 24);
  polygon(c, "#282840", -26, -240, 0, -261, 26, -240);
  rect(c, "#18223d", -1, -272, 2, 17);
  c.restore();
}
function coastMotion(c, w, t) {
  const x = w * 0.802,
    y = 401;
  c.save();
  c.translate(x, y);
  c.rotate(0.13 * sin(t * 0.65));
  const light = c.createLinearGradient(0, 0, -w * 0.75, 0);
  light.addColorStop(0, "#fff2adbb");
  light.addColorStop(1, "#fff1ae00");
  polygon(c, light, 0, 0, -w * 0.82, -135, -w * 0.82, 78);
  halo(c, 0, 0, 46, "#fff9bbdf");
  c.restore();
  for (let j = 0; j < 130; j++) {
    const u = (j * 0.618 + t * 0.064) % 1;
    c.globalAlpha = (1 - u) * (0.46 + 0.44 * cos(t * 2.11 + j));
    rect(
      c,
      "#fff4b1",
      w * 0.266 + sin(j * 5.63 + t * 0.35) * (25 + u * w * 0.18),
      631 + u * 259,
      5 + u * 60,
      1.2 + u * 3,
    );
  }
  c.globalAlpha = 1;
  const boat = ((t * 13) % (w * 0.66 + 120)) - 60;
  polygon(
    c,
    "#1b2a45",
    boat - 34,
    661,
    boat + 39,
    661,
    boat + 23,
    672,
    boat - 21,
    672,
  );
  polygon(c, "#ffe4be", boat - 2, 655, boat - 2, 590, boat - 30, 655);
  polygon(c, "#cb674c", boat + 2, 655, boat + 2, 611, boat + 28, 655);
}
function snow(c, w, r, palette) {
  sky(
    c,
    w,
    [
      [0, "#070f29"],
      [0.44, palette === "wine" ? "#582f6f" : "#114163"],
      [0.75, palette === "pine" ? "#86ecb8" : "#87c5cb"],
      [1, "#24436d"],
    ],
    r,
  );
  const x = w * 0.72;
  halo(c, x, 201, 190, "#a2ecffd1");
  disc(c, "#fff9e6", x, 201, 48);
  for (let j = 0; j < 3; j++)
    ridge(
      c,
      w,
      ["#547c9a", "#2c536d", "#15304b"][j],
      544 + j * 77,
      108 - j * 24,
      j * 2,
    );
  ridge(c, w, "#98bccc", 751, 24, 5);
  for (let j = 0; j < 170; j++) {
    const x = r() * w,
      base = 733 + 141 * r(),
      h = (0.17 + Math.abs(x / w - 0.5) * 2) * (32 + r() ** 3 * 212);
    for (let i = 0; i < 4; i++) {
      const y = base - h + i * 0.19 * h,
        half = (0.104 + i * 0.024) * h;
      polygon(
        c,
        base > 802 ? "#091e34" : "#1f4359",
        x,
        y,
        x - half,
        y + 0.38 * h,
        x + half,
        y + 0.38 * h,
      );
      polygon(
        c,
        "#c4ebf56b",
        x,
        y,
        x - half,
        y + 0.38 * h,
        x - half * 0.25,
        y + 0.24 * h,
      );
    }
  }
  const hx = w * 0.33;
  rect(c, "#302940", hx - 45, 688, 90, 53);
  polygon(c, "#15283e", hx - 62, 691, hx, 649, hx + 60, 691);
  polygon(c, "#d8e9f0", hx - 64, 691, hx, 645, hx + 64, 691, hx, 656);
  for (let i = -1; i <= 1; i++) {
    rect(c, "#ffcb77", hx + i * 24 - 7, 701, 14, 19);
    halo(c, hx + i * 24, 712, 44, "#ffb44b90");
  }
}
function snowMotion(c, w, t, particles, palette) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let j = 0; j < 2; j++) {
    const color = palette === "wine" ? "#fb6eac" : j ? "#64a3fe" : "#56ffc4";
    const g = c.createLinearGradient(0, -264, 0, 5);
    g.addColorStop(0, color + "00");
    g.addColorStop(0.89, color + "70");
    g.addColorStop(1, color + "00");
    for (let i = 0; i < 152; i++) {
      const u = i / 151,
        y =
          230 +
          92 * sin(6.1 * u + t * 0.36 + j) +
          42 * cos(u * 12 - t * 0.61) +
          j * 68;
      c.save();
      c.translate(u * w, y);
      c.transform(1, 0, -0.31, 1, 0, 0);
      c.globalAlpha =
        (0.37 + 0.19 * sin(i * 1.86 + t * 0.59)) * (0.5 + 0.5 * sin(PI * u));
      rect(c, g, -2, -264, w / 151 + 4, 270);
      c.restore();
    }
  }
  c.restore();
  if (particles)
    for (let i = 0; i < 165; i++) {
      const u = (i * 0.763 + t * (0.045 + 0.009 * (i % 6))) % 1;
      disc(
        c,
        "#f2faffad",
        w * ((i * 0.618 + t * 0.011) % 1) + 24 * cos(t + i),
        u * 952 - 26,
        0.76 + (i % 5) * 0.6,
      );
    }
}
function rail(c, w, r, palette) {
  sky(
    c,
    w,
    [
      [0, "#191936"],
      [0.34, palette === "pine" ? "#22768a" : "#654380"],
      [0.58, palette === "wine" ? "#ff6e73" : "#f08375"],
      [0.72, "#ffc37e"],
      [1, "#3e3653"],
    ],
    r,
  );
  halo(c, w * 0.69, 502, 364, "#ff7f42c5");
  disc(c, "#ffe894", w * 0.69, 502, 139);
  for (let i = 0; i < 64; i++)
    rect(
      c,
      i % 2 ? "#ffe7bc34" : "#803c5d23",
      w * r(),
      360 + r() * 220,
      w * r() * 0.43,
      1 + r() * 6,
    );
  ridge(c, w, "#743b59", 600, 58, 5);
  for (let x = 0; x < w;) {
    const b = 9 + r() * 53,
      y = 538 + r() * 106;
    rect(c, "#382441", x, y, b, 900 - y);
    if (r() > 0.7) rect(c, "#382441", x + 3, y - 26, 2, 30);
    for (let i = 0; i < 9; i++)
      if (r() > 0.48)
        rect(c, "#ffbd6ecf", x + 3 + r() * (b - 6), y + 6 + r() * 106, 3, 4);
    x += b;
  }
  rect(c, "#19182c", 0, 741, w, 160);
}
function railMotion(c, w, t) {
  const gap = 529;
  for (let i = -1; i < w / gap + 2; i++) {
    const x = i * gap - ((t * 88) % gap);
    rect(c, "#201a33", x, 155, 12, 588);
    rect(c, "#201a33", x - 44, 191, 100, 8);
    rect(c, "#201a33", x - 14, 242, 66, 6);
    for (let j = 0; j < 3; j++) {
      const y = 174 + j * 28;
      rect(c, "#211c32", x + 6, y, 9, 21);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + gap / 2, y + 84 - j * 13, x + gap, y);
      c.lineWidth = j === 1 ? 3 : 1.7;
      c.strokeStyle = "#191b32";
      c.stroke();
    }
  }
  for (let i = -1; i < w / 322 + 2; i++) {
    const x = i * 322 + ((t * 184) % 322);
    rect(c, "#171830", x, 633, 318, 115);
    rect(c, "#89353d", x, 645, 318, 5);
    rect(c, "#332943", x + 60, 621, 110, 14);
    for (let j = 0; j < 7; j++) {
      const wx = x + 13 + j * 43;
      rect(c, "#ffca83", wx, 659, 34, 39);
      rect(c, "#533949", wx + 14, 659, 2, 39);
      if (j % 3 !== 1) {
        disc(c, "#41283e", wx + 17, 685, 7);
        rect(c, "#41283e", wx + 9, 690, 17, 9);
      }
    }
    rect(c, "#ee715c", x, 707, 318, 7);
  }
  rect(c, "#0b1027", 0, 753, w, 12);
  for (let x = -(t * 290) % 172; x < w; x += 172)
    rect(c, "#090d22", x, 760, 15, 140);
}
function eclipse(c, w, r, palette) {
  const tint =
    palette === "pine" ? "#039587" : palette === "wine" ? "#b32e69" : "#dc4f17";
  sky(
    c,
    w,
    [
      [0, "#090719"],
      [0.48, "#291830"],
      [0.76, tint],
      [1, "#120d25"],
    ],
    r,
  );
  halo(c, w * 0.5, 390, 528, tint + "ca");
  for (let j = 0; j < 3; j++)
    ridge(
      c,
      w,
      ["#3f1d38", "#23132c", "#0a0a1b"][j],
      677 + j * 71,
      52 + j * 13,
      1 + j * 2,
    );
}
function corona(c, w, t) {
  const x = w * 0.5,
    y = 377,
    r = Math.min(w * 0.29, 252);
  c.save();
  c.translate(x, y);
  halo(c, 0, 0, r * 1.52, "#ffb443f5");
  c.rotate(0.17 * sin(t * 0.32));
  for (let i = 0; i < 95; i++) {
    c.rotate(tau / 95);
    const m = 8 + 31 * (0.5 + 0.5 * cos(i * 2.34 + t * 0.71)) ** 3;
    rect(c, "#ffe4ad69", r + 9, -0.9, m, 1.8);
  }
  disc(c, "#ffe3a0", 0, 0, r + 4);
  disc(c, "#120e22", sin(t * 0.29) * r * 0.074, -r * 0.024, r - 1);
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.ellipse(
      0,
      0,
      r * (1.9 + i * 0.2),
      r * (0.49 + 0.09 * i),
      -0.26,
      t * 0.29 + i,
      t * 0.29 + i + 3.65,
    );
    c.strokeStyle = "#ffd4b787";
    c.lineWidth = 1.6;
    c.stroke();
  }
  const a = t * 0.43;
  halo(c, cos(a) * r, sin(a) * r, 97, "#ffcc73f4");
  disc(c, "#fff5db", cos(a) * r, sin(a) * r, 8);
  c.restore();
}
export const landscapes = { coast: lighthouse, snow, rail, eclipse };
export function landscapeMotion(c, w, scene, t, particles, palette) {
  if (scene === "coast") coastMotion(c, w, t);
  if (scene === "snow") snowMotion(c, w, t, particles, palette);
  if (scene === "rail") railMotion(c, w, t);
  if (scene === "eclipse") corona(c, w, t);
}
