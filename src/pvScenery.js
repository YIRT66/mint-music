import { depths, depthMotion } from "./pvDepth.js";
import { landscapes, landscapeMotion } from "./pvLandscapes.js";
import { graphics, graphicMotion } from "./pvGraphics.js";
import { atmosphere } from "./pvAtmosphere.js";
// 用 900 高的舞台坐标绘制。静态画层只在尺寸、配色或歌曲变化时重建。
const tau = Math.PI * 2,
  { sin, cos, exp, pow } = Math;
export const sat = (x) => Math.max(0, Math.min(1, x));
export const ease = (x) => {
  const p = sat(x);
  return p * p * (3 - 2 * p);
};
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
function dot(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}
function glow(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function gradient(c, h, stops) {
  const g = c.createLinearGradient(0, 0, 0, h);
  stops.forEach(([offset, col]) => g.addColorStop(offset, col));
  return g;
}
function city(c, w, r, palette) {
  const pine = palette === "pine",
    wine = palette === "wine";
  const mid = pine ? "#09666a" : wine ? "#762c6a" : "#233679";
  const air = pine ? "#69daa8" : wine ? "#ff9a88" : "#aa81c5";
  const horizon = 685;
  c.fillStyle = gradient(c, 900, [
    [0, "#030721"],
    [0.36, pine ? "#05283e" : wine ? "#321432" : "#0b1d54"],
    [0.65, mid],
    [0.765, air],
    [0.875, mid],
    [1, "#030923"],
  ]);
  c.fillRect(0, 0, w, 900);
  glow(c, w * 0.65, 645, 530, pine ? "#66eaa64a" : "#ff897359");
  glow(c, w * 0.17, 480, 540, "#218bf242");
  for (let j = 0; j < 1250; j++) {
    const x = r() * w,
      y = r() * 640,
      s = r();
    c.globalAlpha = (0.18 + r() * 0.73) * (1 - y / 830);
    dot(c, x, y, 0.29 + s ** 6 * 1.5, s > 0.72 ? "#fff3ce" : "#d2f5ff");
    if (s > 0.986) {
      glow(c, x, y, 10, "#9fe4ff77");
      c.fillStyle = "#ffffff";
      c.fillRect(x - 0.35, y - 4, 0.7, 8);
      c.fillRect(x - 3, y - 0.3, 6, 0.6);
    }
  }
  c.globalAlpha = 1;
  // 多层远岸、楼宇和水面灯光。
  for (let layer = 0; layer < 3; layer++) {
    const floor = 667 + layer * 13;
    for (let x = 0; x < w;) {
      const width = 5 + r() * 22,
        high =
          5 + r() * 26 + r() ** 6 * 90 * (0.55 + 0.45 * cos((x / w) * tau));
      const y = Math.floor(floor - high);
      c.fillStyle = ["#352d62", "#19254b", "#0c1634"][layer];
      c.fillRect(x, y, width, 710 - y);
      if (high > 53) {
        c.fillRect(x + 2, y - 5, width * 0.51, 7);
        c.fillRect(x + width / 3, y - 20, 1, 22);
        dot(c, x + width / 3, y - 20, 1.45, "#ff8469");
      }
      for (let fy = y + 5; fy < floor; fy += 6)
        for (let j = 3; j < width - 1; j += 5) {
          if (r() > 0.4) continue;
          c.fillStyle = r() > 0.52 ? "#ffc58f9c" : "#71dfff99";
          c.fillRect(x + j, fy, 2.35, 1.8);
        }
      x += width - 0.1;
    }
  }
  c.fillStyle = gradient(c, 900, [
    [0, "#324381"],
    [0.78, "#192755"],
    [0.84, "#0a183f"],
    [1, "#050b23"],
  ]);
  c.fillRect(0, 703, w, 200);
  for (let n = 0; n < 85; n++) {
    const x = r() * w,
      col = ["#fdb86c", "#67d5ff", "#f47796", "#fffce1"][n % 4];
    dot(c, x, 693 - r() * 5, 1 + r() * 2, col);
    glow(c, x, 691, 18, col + "62");
    for (let i = 0; i < 29; i++) {
      const d = r() ** 2;
      c.globalAlpha = (1 - d) * r() * 0.45;
      c.fillStyle = col;
      c.fillRect(
        x + (r() - 0.5) * d * 57,
        705 + d * 193,
        2 + r() * d * 22,
        0.55 + r() * 1.6,
      );
    }
    c.globalAlpha = 1;
  }
  // 沿河高架和两座桥塔。
  c.strokeStyle = "#08132f";
  c.lineWidth = 3;
  const bridge = w * 0.23;
  glow(c, w * 0.8, 176, 108, "#ffe1b766");
  dot(c, w * 0.8, 176, 35, "#ffefcb");
  for (const x of [bridge - 173, bridge + 173]) {
    c.fillStyle = "#08132f";
    c.fillRect(x - 3, 580, 6, 128);
    c.fillRect(x - 7, 573, 14, 9);
    dot(c, x, 571, 2, "#ff5a65");
    glow(c, x, 571, 12, "#ff666689");
  }
  for (let off = -1; off < 2; off++) {
    const a = bridge + off * 346;
    c.beginPath();
    c.moveTo(a - 173, 582);
    c.quadraticCurveTo(a, 737, a + 173, 582);
    c.stroke();
    for (let i = -163; i <= 163; i += 13) {
      const y = 659.5 - 77.5 * (i / 173) ** 2;
      c.fillStyle = "#0c1938";
      c.fillRect(a + i, y, 1.4, 669 - y);
      dot(c, a + i, 666, 1.5, "#ffc887");
    }
  }
  c.fillStyle = "#07132b";
  c.fillRect(0, 668, Math.min(w, bridge + 519), 6);
}
function landscape(c, w, r, palette) {
  const moss = palette === "pine",
    rose = palette === "wine";
  const paper = rose ? "#f8dcd3" : moss ? "#edeed6" : "#f9edd5";
  c.fillStyle = gradient(c, 900, [
    [0, rose ? "#d9938b" : moss ? "#a2c3a3" : "#e4b697"],
    [0.46, paper],
    [0.69, paper],
    [1, "#859e99"],
  ]);
  c.fillRect(0, 0, w, 900);
  const x = w * 0.766;
  glow(c, x, 329, 342, "#ffb772bd");
  dot(c, x, 339, Math.min(w * 0.18, 207), rose ? "#c73944" : "#e24c2c");
  c.strokeStyle = "#b9432c99";
  c.lineWidth = 0.95;
  for (const rad of [227, 235]) {
    c.beginPath();
    c.arc(x, 339, rad, 0, tau);
    c.stroke();
  }
  for (let j = 0; j < 80; j++) {
    const y = 270 + r() * 318;
    c.fillStyle = paper + "30";
    c.fillRect(r() * w, y, w * r() * 0.56, 0.8 + r() * 3);
  }
  const tones = rose
    ? ["#d49a8d", "#ac6869", "#683c53", "#362638", "#251828"]
    : moss
      ? ["#9fb798", "#608e76", "#346458", "#1b493f", "#102f2e"]
      : ["#c1b69f", "#95a69a", "#547c79", "#284c50", "#12323a"];
  for (let j = 0; j < 5; j++) {
    const base = 512 + j * 81;
    c.fillStyle = tones[j];
    c.beginPath();
    c.moveTo(0, 920);
    let jitter = 0;
    for (let a = 0; a < w + 4; a += 2) {
      jitter = jitter * 0.94 + (r() - 0.5) * (j < 2 ? 3.2 : 6);
      const height =
        base +
        sin(a * 0.009 + j * 4) * 47 +
        sin(a * 0.026 + j) * 13 +
        sin(a * 0.0026 + j * 1.7) * 49 +
        jitter -
        80 * Math.pow(Math.abs(a / w - 0.5) * 2, 2);
      c.lineTo(a, height);
    }
    c.lineTo(w, 920);
    c.closePath();
    c.fill();
    if (j < 4) {
      c.fillStyle = gradient(c, 900, [
        [0, paper + "00"],
        [sat((base - 50) / 900), paper + "00"],
        [Math.min(1, (base + 98) / 900), paper + "a8"],
      ]);
      c.fillRect(0, 0, w, 900);
    }
  }
  // 细纤维与远处飞鸟使用独立的层次。
  for (let i = 0; i < 30000; i++) {
    c.fillStyle = i % 2 ? "#170d0312" : "#fff8de32";
    c.fillRect(r() * w, r() * 900, r() * 2 + 0.35, 1);
  }
}
function photo(c, img, x, y, w, h, zoom = 1) {
  if (!img?.naturalWidth) return;
  const ratio = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
  const dw = img.naturalWidth * ratio,
    dh = img.naturalHeight * ratio;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  c.restore();
}
function screenprint(c, w, r, palette, img) {
  const base =
    palette === "pine" ? "#57b698" : palette === "wine" ? "#d85a7c" : "#f26945";
  c.fillStyle = "#f6e6c5";
  c.fillRect(0, 0, w, 900);
  dot(c, w * 0.28, 356, Math.min(w * 0.23, 289), base);
  c.save();
  c.translate(w * 0.78, 425);
  c.rotate(0.17);
  c.fillStyle = "#222";
  c.fillRect(-w * 0.27, -679, w * 0.63, 1350);
  c.filter = "grayscale(.55) contrast(1.13)";
  photo(c, img, -w * 0.27, -630, w * 0.63, 1220);
  c.filter = "none";
  c.globalCompositeOperation = "multiply";
  c.globalAlpha = 0.48;
  c.fillStyle = base;
  c.fillRect(-w * 0.27, -679, w * 0.63, 1350);
  c.restore();
  c.save();
  c.fillStyle = "#15142477";
  c.beginPath();
  for (let x = 0; x < w * 0.47; x += 8)
    for (let y = 0; y < 900; y += 8) {
      const s = 1.8 + 1.5 * cos(x * 0.013 + y * 0.006);
      c.moveTo(x + s, y);
      c.arc(x, y, s, 0, tau);
    }
  c.fill();
  c.restore();
  for (let i = 0; i < 13000; i++) {
    c.fillStyle = "#1813201a";
    c.fillRect(r() * w, r() * 900, 0.9, 1.3);
  }
}
// 把细小的星点和雾气烘焙到背景，只在前景绘制光束和星轨。
function deepSky(c, w, r, palette) {
  const tint =
    palette === "wine" ? "#ae447b" : palette === "pine" ? "#0c8c87" : "#1959a4";
  c.fillStyle = gradient(c, 900, [
    [0, "#030611"],
    [0.62, "#07122b"],
    [1, "#020510"],
  ]);
  c.fillRect(0, 0, w, 900);
  glow(c, w * 0.63, 236, 655, tint + "75");
  glow(c, w * 0.18, 690, 570, palette === "wine" ? "#68153655" : "#392d9355");
  for (let i = 0; i < 2200; i++) {
    const x = r() * w,
      y = r() * 900,
      s = r();
    c.globalAlpha = 0.15 + 0.78 * r();
    dot(c, x, y, 0.25 + 1.2 * s ** 9, s > 0.85 ? "#ffe2b1" : "#b6ddff");
    if (s > 0.992) glow(c, x, y, 12, "#6bcaff91");
  }
  c.globalAlpha = 1;
}
function lightWell(c, w, t, shot, particles) {
  const color = "#83ddff",
    x = w * (0.55 + 0.19 * sin(t * 0.37)),
    y = 65 + 52 * cos(t * 0.47);
  const punch = shot.words
    ? exp(-Math.abs(t - shot.words[shot.hero].start) * 4)
    : 0;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.translate(x, y);
  c.rotate(0.31 + 0.28 * sin(t * 0.54));
  const g = c.createLinearGradient(0, 0, 0, 1130);
  g.addColorStop(0, color + "6d");
  g.addColorStop(0.46, color + "1d");
  g.addColorStop(1, color + "00");
  c.fillStyle = g;
  for (let i = 0; i < 15; i++) {
    const dx = sin(i * 42.51 + t * 0.15) * 830;
    c.globalAlpha = 0.13 + 0.33 * (1 + sin(t * 1.07 + i * 3.3)) * 0.5;
    c.beginPath();
    c.moveTo(-6, 0);
    c.lineTo(dx - 14 - (i % 3) * 57, 1130);
    c.lineTo(dx + 24, 1130);
    c.lineTo(6, 0);
    c.fill();
  }
  c.globalAlpha = 1;
  glow(c, 0, 0, 247 + punch * 140, color + "75");
  glow(c, 0, 0, 68, "#dcfaffba");
  c.fillStyle = "#eefaff";
  c.fillRect(-119, -0.8, 238, 1.6);
  c.restore();
  c.save();
  c.translate(w * 0.5, 418);
  c.rotate(-0.26 + 0.11 * sin(t * 0.43));
  for (let i = 0; i < 4; i++) {
    const rx = Math.min(780, w * 0.47) * (1 + i * 0.069),
      ry = 195 + 27 * i;
    c.beginPath();
    c.ellipse(0, 0, rx, ry, 0, 0, tau);
    c.lineWidth = i === 1 ? 1.7 : 0.8;
    c.strokeStyle = color + (i === 1 ? "65" : "30");
    c.stroke();
    const phase = t * (0.2 + i * 0.071) + i * 3.4,
      px = rx * cos(phase),
      py = ry * sin(phase);
    glow(c, px, py, 38, color + "9a");
    dot(c, px, py, 3.1, "#fff9dc");
    c.fillStyle = "#e0ffff";
    c.fillRect(px - 14, py - 0.6, 28, 1.2);
    c.fillRect(px - 0.6, py - 10, 1.2, 20);
  }
  c.restore();
  if (!particles) return;
  c.save();
  for (let i = 1; i < 92; i++) {
    const f = (t * (0.031 + (i % 7) * 0.009) + i * 0.619) % 1;
    const px = w * ((i * 0.711) % 1) + sin(i + t * 0.44) * 67,
      py = 928 - 978 * f;
    c.globalAlpha =
      (0.26 + 0.72 * sin(f * Math.PI)) * (0.6 + 0.4 * sin(i * 3 + t * 2));
    c.fillStyle = i % 3 ? color : "#fff2c6";
    const length = 1 + (i % 6) ** 2 * 0.28;
    c.beginPath();
    c.moveTo(px, py - length * 1.6);
    c.lineTo(px + length * 0.46, py);
    c.lineTo(px, py + length * 1.6);
    c.lineTo(px - length * 0.46, py);
    c.fill();
  }
  c.restore();
}
export function createScenery(w, scale, palette, image, seed) {
  const layers = new Map();
  return function layer(name) {
    if (layers.has(name)) return layers.get(name);
    const bitmap = document.createElement("canvas");
    const s = Math.min(scale, 1.35);
    bitmap.width = Math.ceil(w * s);
    bitmap.height = Math.ceil(900 * s);
    const c = bitmap.getContext("2d");
    c.scale(s, s);
    const draw = {
      ...landscapes,
      ...depths,
      ...graphics,
      lumen: deepSky,
      festival: city,
      letterpress: landscape,
      cutout: screenprint,
    }[name];
    draw(c, w, random(seed), palette, image);
    bitmap.stagePalette = palette;
    bitmap.artwork = image;
    if (layers.size >= 4) layers.delete(layers.keys().next().value);
    layers.set(name, bitmap);
    return bitmap;
  };
}
const fireworks = [
  ["#fff4b5", "#f19c42", "#ff876b"],
  ["#c1ffff", "#59daff", "#7088ff"],
  ["#ffe0f0", "#fa719f", "#ff9764"],
  ["#fffac5", "#d1b7ff", "#c977ff"],
];
function bloom(c, x, y, r, age, seed) {
  if (age < -0.83 || age > 2.82) return;
  const rand = random(seed),
    colors = fireworks[seed % 4];
  c.save();
  c.translate(x, y);
  c.globalCompositeOperation = "lighter";
  if (age < 0) {
    const y0 = pow(-age / 0.83, 1.65) * (708 - y);
    glow(c, 0, y0, 22, "#ffba5570");
    dot(c, 0, y0, 2.35, "#ffffbd");
    for (let j = 0; j < 36; j++) {
      const p = j / 36;
      c.globalAlpha = (1 - p) * 0.8;
      dot(
        c,
        (rand() - 0.5) * p * 12,
        y0 + p * (100 + y0 * 0.24),
        0.3 + rand() * 1.4,
        colors[0],
      );
    }
  } else {
    const fade = 1 - ease((age - 1.03) / 1.79);
    const travel = 1 - exp(-age * 2.25);
    glow(
      c,
      0,
      0,
      Math.max(1, r * travel * 1.22),
      colors[1] + (age < 0.2 ? "46" : "20"),
    );
    if (age < 0.38) {
      c.globalAlpha = 1 - age / 0.38;
      glow(c, 0, 0, r * 0.65, "#ffedcbb0");
    }
    for (let n = 0; n < 148; n++) {
      const theta = (n * 0.618034 + rand() * 0.006) * tau;
      const spread = r * (n % 4 === 0 ? 0.5 : 1) * (0.73 + rand() * 0.27);
      const ax = cos(theta) * spread,
        ay = sin(theta) * spread;
      const speed = 0.77 + rand() * 0.46;
      const t = age * speed;
      const end = 1 - exp(-t * 2.25);
      const start = 1 - exp(-Math.max(0, t - 0.15 - 0.12 * rand()) * 2.25);
      const drop = t * t * 17;
      const px = ax * end,
        py = ay * end + drop;
      const k = rand(),
        col = colors[n % 3];
      c.globalAlpha = fade * (0.51 + 0.49 * sin(4 + t * 12 + k * 8) ** 2);
      c.lineWidth = 0.58 + 1.4 * k;
      c.strokeStyle = col;
      c.beginPath();
      c.moveTo(ax * start, ay * start + Math.max(0, t - 0.24) ** 2 * 17);
      c.quadraticCurveTo(
        (px + ax * start) / 2,
        (py + ay * start + drop) / 2 - t * 4,
        px,
        py,
      );
      c.stroke();
      dot(c, px, py, 1.65 * k + 0.46, colors[0]);
      if (n % 4 === 0 && age > 0.3) {
        for (let j = 1; j < 7; j++) {
          c.globalAlpha = fade * (1 - j / 7) * 0.84;
          const f = 1 - exp(-Math.max(0.01, t - j * 0.068) * 2.25);
          dot(
            c,
            ax * f + rand() * 4,
            ay * f + drop * (1 - j * 0.085) + rand() * 4,
            0.45 + rand(),
            colors[1],
          );
        }
      }
    }
  }
  c.restore();
}
export function fireworksAt(c, w, time, seed, shot) {
  const index = Math.floor(time / 1.46);
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 92; i++) {
    const k = (i * 0.7621) % 1,
      amplitude = 0.5 + 0.5 * sin(i * 9.44 + time * 2.16);
    c.globalAlpha = amplitude * 0.48;
    c.fillStyle = i % 2 ? "#fcb269" : "#6dcdff";
    c.fillRect(
      w * k + sin(i + time * 0.5) * 14,
      709 + ((i * 37.23) % 115),
      2 + amplitude * 17,
      1.2,
    );
  }
  c.restore();
  for (let n = index - 2; n <= index + 1; n++) {
    const id = (seed + n * 157 + 17000) >>> 0,
      rand = random(id);
    bloom(
      c,
      w * ((n % 2 === 0 ? 0.12 : 0.66) + rand() * 0.21),
      149 + rand() * 165,
      141 + rand() * 137,
      time - n * 1.46 - 0.4,
      id,
    );
  }
  if (shot.words) {
    const key = shot.words[shot.hero] || shot.words[0];
    bloom(
      c,
      w * (shot.flip ? 0.23 : 0.77),
      371,
      115,
      time - key.start,
      seed + shot.id + 3,
    );
  }
  for (let i = 0; i < 85; i++) {
    const drift = (time * 0.023 * (0.56 + (i % 5) * 0.23) + i * 0.317) % 1;
    c.globalAlpha = (1 - Math.abs(drift - 0.5) * 2) * 0.82;
    dot(
      c,
      ((i * 0.7548) % 1) * w + sin(time * 0.63 + i) * 25,
      850 - drift * 720,
      i % 4 === 1 ? 1.9 : 0.95,
      i % 3 ? "#ffdfae" : "#aff4ff",
    );
  }
  c.globalAlpha = 1;
}
function birds(c, w, time) {
  for (let i = 0; i < 10; i++) {
    const x = w * (((i * 0.033 + time * 0.022 + 1.54) % 1.43) - 0.19);
    const y = 245 + sin(i * 1.6) * 42 + i * 7 - sin(time * 0.32 + i) * 15;
    c.save();
    c.translate(x, y);
    c.rotate(-0.1);
    c.scale(1 + i * 0.057, 1 + i * 0.057);
    const lift = sin(i + time * 4.7) * 6 - 2;
    c.fillStyle = "#1f353a";
    c.beginPath();
    c.moveTo(-12, lift - 2);
    c.quadraticCurveTo(-5, lift, 0, 1);
    c.quadraticCurveTo(4, lift - 3, 11, lift);
    c.quadraticCurveTo(4, lift - 1, 0, 3.4);
    c.closePath();
    c.fill();
    c.restore();
  }
  for (let i = 0; i < 32; i++) {
    const f = (i * 0.617 + time * 0.051 * (0.75 + (i % 4) * 0.19)) % 1;
    c.save();
    c.translate(
      (((i * 0.38 + time * 0.028) % 1.12) - 0.06) * w + sin(i + f * 4) * 62,
      f * 940,
    );
    c.rotate(f * 11 + i);
    c.scale(0.33 + (i % 6) * 0.18, 0.68);
    c.fillStyle = i % 2 ? "#ae3e28ad" : "#ffe4d4e0";
    c.beginPath();
    c.moveTo(-11, 0);
    c.quadraticCurveTo(0, -11, 11, 0);
    c.quadraticCurveTo(0, 6, -11, 0);
    c.fill();
    c.restore();
  }
}
function cutout(c, w, t) {
  c.save();
  c.translate(w * 0.72, 401);
  c.rotate(t * 0.093);
  const radius = Math.min(w * 0.265, 332);
  for (let i = 0; i < 42; i++) {
    c.rotate(tau / 42);
    c.fillStyle = i % 7 ? "#fff5da" : "#181528";
    c.fillRect(radius, -2, i % 7 ? 18 : 52, 4);
  }
  c.restore();
  c.save();
  c.translate(w * 0.5, 450);
  c.rotate(-0.11 + 0.035 * sin(t * 0.82));
  for (const sign of [-1, 1]) {
    c.fillStyle = "#171724";
    c.fillRect(-w, sign * 326, w * 2, 10);
    c.fillStyle = "#f13c28";
    c.fillRect(-w, sign * 326 + 21, w * 2, 5);
  }
  c.restore();
}
export function paintScene(c, w, layer, shot, time, seed, particles, custom) {
  const name = shot.scene;
  c.save();
  const image = layer(name);
  const locked =
    shot.take?.lens === "lock" ||
    shot.scene === "kinetic" ||
    shot.scene === "noir";
  const z = locked
    ? 1
    : 1.093 +
      0.043 * sin(0.67 * time) +
      (name === "cutout" ? 0.034 * (1 + sin(0.61 * time)) : 0);
  c.translate(w * 0.5, 450);
  c.scale(z, z);
  c.translate(
    -w * 0.5 + (locked ? 0 : sin(time * 0.39) * w * 0.018),
    -450 + (locked ? 0 : cos(time * 0.4) * 6),
  );
  c.globalAlpha = custom ? 0.63 : 1;
  c.drawImage(image, 0, 0, w, 900);
  c.globalAlpha = 1;
  depthMotion(c, w, name, time, image.artwork);
  landscapeMotion(c, w, name, time, particles, image.stagePalette);
  graphicMotion(c, w, shot, time);
  atmosphere(c, w, time, shot, particles);
  if (name === "lumen") lightWell(c, w, time, shot, particles);
  if (name === "festival" && particles) fireworksAt(c, w, time, seed, shot);
  if (name === "letterpress" && particles) birds(c, w, time);
  if (name === "cutout") cutout(c, w, time, shot);
  c.restore();
}
