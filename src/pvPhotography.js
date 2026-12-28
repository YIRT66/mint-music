// 由真实照片中的局部亮点产生微弱闪烁，采样只在解码后执行一次。
const highlights = new WeakMap();
function brightSpots(img) {
  if (highlights.has(img)) return highlights.get(img);
  const c = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  const w = 160,
    h = 96;
  c.canvas.width = w;
  c.canvas.height = h;
  c.drawImage(img, 0, 0, w, h);
  const points = [];
  try {
    const data = c.getImageData(0, 0, w, h).data;
    const light = (i) =>
      data[i] * 0.26 + data[i + 1] * 0.63 + data[i + 2] * 0.11;
    for (let y = 2; y < h - 2; y++)
      for (let x = 2; x < w - 2; x++) {
        const i = (y * w + x) * 4,
          l = light(i);
        if (l < 95 || [4, -4, w * 4, -w * 4].some((d) => l < light(i + d)))
          continue;
        const contrast =
          l -
          (light(i + 8) + light(i - 8) + light(i + 8 * w) + light(i - 8 * w)) *
            0.25;
        if (contrast < 13) continue;
        points.push({
          x: (x + 0.5) / w,
          y: (y + 0.5) / h,
          contrast,
          color: "rgb(" + data[i] + "," + data[i + 1] + "," + data[i + 2] + ")",
        });
      }
  } catch {
    /* 远端封面不可读时，仅保留镜头运动。 */
  }
  const chosen = points.sort((a, b) => b.contrast - a.contrast).slice(0, 64);
  highlights.set(img, chosen);
  return chosen;
}
export function photoLight(c, img, id, x, y, w, h, t, energy) {
  c.save();
  c.globalCompositeOperation = "screen";
  const base = c.globalAlpha;
  if (["tokyo", "metropolis", "polar", "starscape", "flare"].includes(id)) {
    const spots = brightSpots(img);
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i],
        px = x + spot.x * w,
        py = y + spot.y * h;
      const phase = 0.5 + 0.5 * Math.sin(t * (0.74 + 0.17 * (i % 5)) + i * 2.4);
      const radius = (6 + (i % 9)) * (1 + phase * 0.56 + energy * 0.6);
      c.globalAlpha = base * (0.08 + phase ** 3 * 0.26 + energy * 0.17);
      const glow = c.createRadialGradient(px, py, 0, px, py, radius);
      glow.addColorStop(0, spot.color);
      glow.addColorStop(1, "#00000000");
      c.fillStyle = glow;
      c.fillRect(px - radius, py - radius, 2 * radius, 2 * radius);
    }
  } else {
    const mist = id === "mist" || id === "glacier";
    c.globalAlpha = base * (mist ? 0.13 : 0.086);
    const hue = id === "valley" ? "#ffd294" : "#d9f0ff";
    for (let i = 0; i < 4; i++) {
      c.save();
      const u = (t * 0.012 + i * 0.29) % 1;
      c.translate(
        x + w * (1.8 * u - 0.4),
        y + h * (0.36 + i * 0.09 + 0.046 * Math.sin(t * 0.32 + i)),
      );
      c.scale(w * 0.39, h * (mist ? 0.124 : 0.075));
      c.globalAlpha *= Math.sin(Math.PI * u) ** 2;
      const grad = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      grad.addColorStop(0, hue);
      grad.addColorStop(1, hue + "00");
      c.fillStyle = grad;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
  }
  c.restore();
}
