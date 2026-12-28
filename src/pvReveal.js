import { sat } from "./pvScenery.js";
// 按目标场景揭幕。遮罩在同一坐标系下绘制，无需对全屏做像素读回。
export function transitionOf(shot) {
  return shot.transition && shot.transition !== "auto"
    ? shot.transition
    : { festival: "iris", letterpress: "blind", cutout: "shutter" }[
        shot.scene
      ] || "sweep";
}
export function reveal(c, w, shot, p) {
  const cut = transitionOf(shot);
  c.beginPath();
  if (cut === "tiles") {
    const cols = Math.max(4, Math.ceil(w / 165)),
      tw = w / cols;
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < cols; i++) {
        const q = sat(
          p * 1.72 - (0.48 * i) / (cols - 1) - 0.24 * ((i + j) % 2),
        );
        if (q > 0)
          c.rect(
            (i + 0.5 - 0.5 * q) * tw,
            (j + 0.5 - 0.5 * q) * 150,
            tw * q + 1,
            150 * q + 1,
          );
      }
  } else if (cut === "tide") {
    c.moveTo(-1, 901);
    for (let i = 0; i <= 72; i++) {
      const phase = i / 72;
      c.lineTo(
        phase * w,
        (1 - p) * 900 +
          Math.sin(p * Math.PI) *
            (85 * Math.sin(phase * 9 + p * 5) +
              27 * Math.sin(phase * 22 - p * 7)),
      );
    }
    c.lineTo(w + 1, 901);
    c.closePath();
  } else if (cut === "aperture") {
    const radius = Math.hypot(w / 2, 450) + 2;
    for (let i = 0; i < 9; i++) {
      const a = ((i + p * 0.94) * Math.PI * 2) / 9;
      c.moveTo(w / 2, 450);
      c.arc(w / 2, 450, radius, a, a + (p * Math.PI * 2) / 9 + 0.002);
      c.closePath();
    }
  } else if (cut === "bloom") {
    for (let i = 0; i < 14; i++) {
      const u = (i * 0.618 + 0.5) % 1,
        v = (i * 0.3819 + i * i * 0.147 + 0.47) % 1;
      const q = sat(p * 1.65 - i * 0.045);
      const r = Math.hypot(w, 900) * q * (i === 0 ? 0.716 : 0.21);
      c.moveTo(w * u + r, 900 * v);
      c.arc(w * u, 900 * v, r, 0, 2 * Math.PI);
      c.closePath();
    }
  } else if (cut === "iris") {
    const x = w * (shot.flip ? 0.33 : 0.67);
    c.arc(x, 390, Math.hypot(0.68 * w, 520) * p, 0, 2 * Math.PI);
  } else if (cut === "blind") {
    for (let i = 0; i < 12; i++) {
      const q = sat(p * 1.57 - (0.57 * (11 - i)) / 11);
      c.rect((w * i) / 12, -1, w / 12 + 1, 902 * q);
    }
  } else if (cut === "shutter") {
    for (let i = 0; i < 7; i++) {
      const q = sat(p * 1.36 - (0.36 * (i % 3)) / 2);
      c.rect(i % 2 ? w * (1 - q) : 0, (i * 900) / 7, w * q, 900 / 7 + 1);
    }
  } else {
    const edge = (w + 318) * p;
    c.moveTo(0, 0);
    c.lineTo(edge, 0);
    c.lineTo(edge - 318, 900);
    c.lineTo(0, 900);
    c.closePath();
  }
  c.clip();
}
