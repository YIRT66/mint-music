import { ease, sat } from "./pvScenery.js";
import { kineticEdges } from "./pvEffects.mjs";
const { sin, cos, PI } = Math,
  tau = 2 * PI;
// 先测量字形和词组，再确定摄影机路径。装饰符、标点和空格不成为跟踪目标。
export function buildTracking(c, layout, w, scale) {
  const { letters, shot } = layout;
  const vertical =
    (shot.layout === "columns" ||
      (shot.layout === "auto" &&
        !shot.journey?.fixed &&
        !shot.editorial &&
        shot.id % 4 === 2 &&
        letters.length <= 7 &&
        shot.span >= 2.8 &&
        !shot.journey?.fast)) &&
    letters.length >= 4 &&
    letters.length <= 13 &&
    !letters.some((g) => /[a-z\d]/i.test(g.word.text));
  const n = letters.length,
    anchor = letters[shot.hero] || letters[0];
  const group = letters.filter((g) => g.lead);
  const key =
    group.length > 4 && group.every((g) => /[a-z]/i.test(g.word.text))
      ? []
      : group.length > 0 && group.length <= 4
        ? group
        : [anchor];
  const size = Math.min(123, w * 0.097) * Math.min(1.28, scale);
  let split = Math.max(2, Math.min(n - 1, Math.round(n * 0.43)));
  if (vertical) {
    let score = Infinity;
    for (let k = 2; k <= n - 2; k++) {
      const cost =
        Math.abs(k / n - 0.44) +
        (letters[k - 1].group === letters[k].group ? 0.6 : 0) +
        (/[，。！？、]/.test(letters[k].word.text) ? 1 : 0);
      if (cost < score) {
        score = cost;
        split = k;
      }
    }
  }
  const fontName =
    shot.font === "tracking" || (shot.font === "smiley" && !anchor.font)
      ? '"Microsoft YaHei","Segoe UI",sans-serif'
      : anchor.font.split("px ").at(-1);
  let cursor = 0;
  const path = letters.map((g, i) => {
    const hero = key.includes(g),
      primary = vertical ? i < split : hero;
    const weight =
      shot.font === "light"
        ? 300
        : shot.font === "tracking"
          ? primary
            ? 900
            : 700
          : 400;
    const h = vertical
      ? Math.min(
          (primary ? 196 : 107) * Math.min(1.2, scale),
          primary ? 542 / split : 510 / (n - split),
        )
      : size *
        (hero
          ? shot.journey?.fixed || shot.editorial?.rapid
            ? 1.54
            : group.length > 2
              ? 1.74
              : 2.04
          : g.lead
            ? 1.23
            : 0.92);
    const font = weight + " " + h + "px " + fontName;
    c.font = font;
    const advance =
      Math.max(h * 0.26, c.measureText(g.word.text).width) + h * 0.125;
    const x = vertical
      ? primary
        ? -h * 0.64
        : h * 0.94
      : cursor + advance / 2;
    const y = vertical
      ? ((primary ? i : i - split) -
          (primary ? split - 1 : n - split - 1) * 0.5) *
        h *
        1.115
      : primary
        ? 39
        : -54 + 27 * sin(g.group * 1.4 + shot.id);
    cursor += advance;
    return {
      ...g,
      font,
      h,
      x,
      y,
      w: advance,
      big: primary,
      focus: /[\p{L}\p{N}]/u.test(g.word.text),
    };
  });
  const points = path.filter((g) => g.focus);
  return {
    path,
    points: points.length ? points : path,
    vertical,
    total: cursor,
  };
}
export function targetAt(plan, time, w) {
  const { points, vertical, total } = plan;
  let x = points[0].x,
    y = points[0].y;
  for (let j = 1; j < points.length; j++) {
    const prev = points[j - 1],
      g = points[j],
      gap = Math.max(0.06, g.word.start - prev.word.start);
    const q = ease(
      (time - g.word.start + Math.min(0.37, gap * 0.85)) /
        Math.min(0.57, gap * 1.33),
    );
    if (!q) break;
    x += (g.x - x) * q;
    y += (g.y - y) * q;
  }
  const margin = w * 0.258;
  return vertical
    ? { x: x * 0.22, y: y * 0.17 }
    : {
        x:
          total < w * 0.525
            ? total / 2
            : Math.max(margin, Math.min(total - margin, x)),
        y: y * 0.34,
      };
}
function reticle(c, x, y, h, t, alpha) {
  c.save();
  c.translate(x, y);
  c.globalAlpha *= alpha;
  c.lineWidth = 1.35;
  c.strokeStyle = "#ead99196";
  c.fillStyle = "#ffdb62";
  for (let i = 0; i < 3; i++) {
    c.rotate(i * 2.34 + t * 0.3);
    const r = h * (0.64 + i * 0.09);
    c.beginPath();
    c.arc(0, 0, r, 0, 2.45 + i * 0.87);
    c.stroke();
    c.beginPath();
    c.arc(r, 0, 3.1, 0, tau);
    c.fill();
    c.fillRect(r + 7, -0.7, i * 27 + 18, 1.4);
  }
  c.restore();
}
export function trackingText(c, w, layout, now, prefs, out) {
  const { shot, tracking } = layout,
    { path, vertical } = tracking;
  const time = now - shot.time,
    power = Math.min(1.32, shot.power);
  const moving = shot.take?.lens !== "lock" && prefs.cameraStrength !== 0;
  const focus = targetAt(tracking, now, w);
  if (!moving) {
    focus.y = 0;
    focus.x = vertical ? 0 : tracking.total / 2;
  }
  const hero = path[shot.hero] || path[0],
    age = now - hero.word.start;
  const impact = ease((age + 0.34) / 0.36) * Math.exp(-Math.max(0, age) * 1.82);
  const turn = shot.flip ? 1 : -1;
  const zoom = moving
    ? 1 + (vertical ? 0.036 : 0.126) * impact * power
    : vertical
      ? 1
      : Math.min(1, (w * 0.81) / Math.max(1, tracking.total));
  c.save();
  c.translate(w * 0.5, vertical ? 414 : 401);
  c.scale(zoom, zoom);
  c.rotate(
    (moving ? turn : 0) *
      (0.024 * sin(time * 1.55) +
        0.046 * (1 - ease(time / 0.48)) +
        0.085 * out * out),
  );
  c.translate(-focus.x, -focus.y);
  if (prefs.particles) {
    c.save();
    c.translate(hero.x, hero.y);
    c.globalAlpha *= ease((age + 0.67) / 0.67);
    c.fillStyle = "#15191acd";
    c.beginPath();
    const rad = Math.min(w * 0.36, 338) * (1 + 0.14 * impact);
    c.strokeStyle = "#fff4c13b";
    if (vertical || shot.id % 4 === 0) {
      const extent = rad * (0.62 + 0.4 * ease((age + 0.62) / 0.67));
      c.rect(-extent, -rad * 0.74, extent * 2, rad * 1.48);
      c.stroke();
      c.strokeRect(-extent * 0.87, -rad * 0.8, extent * 1.74, rad * 1.6);
    } else if (shot.id % 4 === 3) {
      for (let j = 0; j < 6; j++)
        c.lineTo(
          cos((j * PI) / 3 + time * 0.095) * rad,
          sin((j * PI) / 3 + time * 0.095) * rad,
        );
      c.closePath();
      c.stroke();
    } else c.arc(0, 0, rad, 0, tau);
    c.fill();
    c.strokeStyle = "#d9e5fa21";
    c.lineWidth = 1;
    for (let i = -10; i <= 10; i++) {
      const x = i * 36,
        ext = 242 + 89 * cos((tau * i) / 21 + time);
      c.beginPath();
      c.moveTo(x, -ext);
      c.lineTo(x, ext);
      c.stroke();
    }
    c.restore();
    reticle(c, hero.x, hero.y, hero.h * 1.08, now, 0.43 + 0.5 * impact);
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  const alpha = c.globalAlpha;
  for (let i = 0; i < path.length; i++) {
    const g = path[i],
      word = g.word.text;
    const age = now - g.word.start;
    if (!word.trim() || Math.abs(g.x - focus.x) > w * 0.55 + g.w) continue;
    const intro = Math.min(0.43, Math.max(0.17, g.word.duration * 1.17));
    const q = sat((age + intro * 0.78) / intro);
    if (!q) continue;
    const edge = kineticEdges(shot, g, i, path, q, out, g.h);
    const hit = Math.exp(-Math.abs(age) * 7.4),
      p = (1 - q) ** 2;
    const drift = shot.manualMotion
      ? {
          wave: sin(time * 3 - i) * 0.22,
          arc: 0.22 * cos(i * 0.79),
          orbit: sin(i + time) * 0.26,
          prism: i % 2 ? 0.12 : -0.12,
          ink: 0,
          fold: -hit * 0.1,
          punch: -hit * 0.23,
          split: i % 2 ? 0.16 : -0.16,
          float: cos(i - time) * 0.28,
          reel: p * 0.83,
          fan: (0.33 * Math.abs(i - path.length * 0.5)) / path.length,
          trail: 0.12 * sin(i - time * 2),
        }[shot.motion] || 0
      : 0;
    const x = g.x + edge.x * g.h * 0.52 * power,
      y = g.y + (edge.y * 0.46 + drift) * g.h * power;
    const strength = ease(q * 1.33) * edge.alpha;
    c.save();
    c.globalAlpha = alpha * strength;
    c.translate(x, y);
    c.rotate(
      (0.056 * sin(i * 7.4 + time) + turn * 0.19 * p + edge.r * 0.47) * power,
    );
    const z = 1 + 0.055 * hit * power;
    c.transform(
      z * Math.max(0.08, edge.sx),
      0,
      edge.shear * 0.54,
      z * Math.max(0.08, edge.sy),
      0,
      0,
    );
    c.font = g.font;
    const base = g.big ? "#fff5ff" : "#fff1b9";
    if (edge.mask < 1) {
      c.beginPath();
      c.rect(-g.w, -g.h * 0.76, g.w * 2, g.h * 1.6 * edge.mask);
      c.clip();
    }
    if (q < 0.97 || edge.fracture > 0.1) {
      const d = g.h * (p * 0.116 + edge.fracture * 0.043);
      c.globalAlpha *= 0.55;
      c.fillStyle = "#50ebff";
      c.fillText(word, -d, 0);
      c.fillStyle = "#ff5790";
      c.fillText(word, d, 1);
      c.globalAlpha = alpha * strength;
    }
    if (prefs.particles && hit > 0.12) {
      c.save();
      c.globalAlpha *= hit * 0.8;
      c.strokeStyle = "#f5cd4994";
      c.lineWidth = 1.75;
      for (let k = 0; k < 3; k++) {
        c.rotate(2.1 + i * 0.32);
        c.beginPath();
        c.moveTo(g.h * 0.59, 0);
        c.quadraticCurveTo(
          g.h * (0.62 + 0.7 * hit),
          -g.h * 0.12,
          g.h * 0.95,
          g.h * 0.36,
        );
        c.stroke();
      }
      c.restore();
    }
    if (shot.manualInk)
      prefs.decorate?.(
        c,
        g,
        { hit },
        shot,
        base,
        "#ffdc89",
        g.h * 0.042,
        false,
        false,
      );
    if ((!shot.manualInk || shot.finish === "halo") && (g.big || hit > 0.13)) {
      c.shadowColor = g.big ? "#ecd3ffbd" : "#ffcf4899";
      c.shadowBlur = (g.big ? 23 : 11) + 12 * hit;
    }
    c.fillStyle =
      prefs.karaoke && age > g.word.duration
        ? g.big
          ? "#ebe5f2"
          : "#ecdca7"
        : base;
    if (shot.manualInk && shot.finish === "foil") {
      const gold = c.createLinearGradient(0, -g.h * 0.58, 0, g.h * 0.57);
      gold.addColorStop(0, "#efae53");
      gold.addColorStop(0.5 + 0.32 * sin(now * 3 + i), "#fffbe1");
      gold.addColorStop(1, "#df9b35");
      c.fillStyle = gold;
    }
    c.strokeStyle = c.fillStyle;
    c.lineWidth = g.h * (g.big ? 0.026 : 0.014);
    c.fillText(word, 0, g.h * 0.042);
    c.shadowBlur = 0;
    c.strokeText(word, 0, g.h * 0.042);
    if (prefs.particles && hit > 0.07) {
      c.globalAlpha *= hit;
      c.fillStyle = "#ffda4e";
      c.fillRect(-g.w * 0.39, g.h * 0.61, g.w * 0.78 * hit, 2);
    }
    c.restore();
  }
  c.restore();
  if (shot.translation && prefs.translation) {
    c.save();
    c.font = '400 27px "Microsoft YaHei",sans-serif';
    c.fillStyle = "#d1cfdc";
    c.textAlign = "center";
    c.fillText(shot.translation, w / 2, 728, w * 0.74);
    c.restore();
  }
}
