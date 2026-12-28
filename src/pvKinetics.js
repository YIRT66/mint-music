import { kineticEdges } from "./pvEffects.mjs";
import { sat, ease } from "./pvScenery";
const { sin, cos, PI, exp } = Math;
const segmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh", { granularity: "word" })
    : null;
const weak =
  /^[的了着把在向有是都和就到与你我他她它地得过这那而啊一]$|^(?:the|my|an?|of|in|on|by|to|and|is)$/i;
// 字在同一词中共享运动方向和视觉重心，仍保留各自的音节起止时间。
export function wordGroups(words, shot) {
  const text = words.map((w) => w.text).join("");
  const parts = segmenter ? [...segmenter.segment(text)] : [];
  let offset = 0,
    group = 0;
  const units = words.map((word, i) => {
    while (parts[group + 1]?.index <= offset) group++;
    const piece = parts[group]?.segment ?? word.text;
    const item = {
      id: parts.length ? group : i,
      minor: weak.test(piece) || !/[\p{N}\p{L}]/u.test(piece),
      offset,
    };
    offset += word.text.length;
    return item;
  });
  const focus = units[shot.hero] || units[0];
  const start = shot.focus ? text.indexOf(shot.focus) : -1;
  return units.map((item, i) => {
    const lead =
      start >= 0
        ? item.offset >= start && item.offset < start + shot.focus.length
        : item.id === focus.id;
    const scale = shot.interlude
      ? 1
      : lead
        ? i === shot.hero
          ? 1.56
          : 1.31
        : item.minor
          ? 0.71
          : 0.94 + 0.11 * cos(item.id * 5 + shot.id);
    return { ...item, lead, scale };
  });
}
export function vocalFrame(layout, time, still) {
  const { letters, shot, title } = layout;
  let hot = -1,
    strongest = 0;
  if (!title)
    for (let i = 0; i < letters.length; i++) {
      const g = letters[i],
        age = time - g.word.start;
      if (age < 0) break;
      if (!g.word.text.trim()) continue;
      hot = i;
      strongest = Math.max(strongest, exp(-age * 6) * (g.accent ? 1 : 0.58));
    }
  const aim = letters[hot],
    last = letters[Math.max(0, hot - 1)];
  const mix = aim
    ? ease(
        (time - aim.word.start + 0.045) /
          Math.min(0.33, aim.word.duration + 0.075),
      )
    : 0;
  const x = aim ? last.x + (aim.x - last.x) * mix : 0,
    y = aim ? last.y + (aim.y - last.y) * mix : 0;
  const u = sat((time - shot.time) / shot.span);
  const hero = title ? 0 : time - shot.words[shot.hero].start;
  return {
    hot,
    x,
    y,
    u,
    impact: still ? 0 : strongest,
    peak:
      still || title
        ? 0
        : ease((hero + 0.25) / 0.31) * exp(-Math.max(0, hero) * 2.75),
  };
}
export function pose(g, i, layout, frame, time, out, still) {
  const { shot, title, size, letters } = layout;
  const t = time - shot.time,
    age = title ? t - i * 0.052 : time - g.word.start;
  const duration = title ? 1 : Math.max(0.09, g.word.duration);
  const n = letters.length,
    k = n <= 1 ? 0 : i / (n - 1) - 0.5;
  const power = still
    ? 0
    : shot.power *
      (shot.span < 1.5 || letters.length / shot.span > 6 ? 0.56 : 0.87);
  const dir = shot.flip ? -1 : 1;
  const phase = i * 2.71 + shot.id,
    random = sin(phase * 4.1);
  // 预入场、发音、尾韵与离场各自计时。长句末尾的字到演唱前才落位。
  const lead = Math.min(0.74, shot.span * 0.33),
    enter = title ? 0.66 : Math.min(0.62, lead + 0.08);
  const early = title
    ? t + 0.06 - i * Math.min(0.075, 0.48 / n)
    : Math.min(t + 0.14, age + lead);
  const a = still ? 1 : sat(early / enter);
  const edge = kineticEdges(shot, g, i, letters, a, still ? 0 : out, size);
  const remaining = shot.entry ? 0 : (1 - a) ** 3;
  const hit = still
    ? 0
    : ease((age + 0.15) / 0.245) * exp(-Math.max(0, age - 0.04) * 3.2);
  const carry = still ? 0 : sin(sat(age / duration) * PI);
  const tail = still ? 0 : ease((age - duration) / 1.12);
  const off =
    still || shot.exit ? 0 : ease(out * 1.75 - (i / Math.max(1, n)) * 0.66);
  const wave = still ? 0 : sin(t * 2.7 - i * 0.63);
  let x = 0,
    y = 0,
    r = 0,
    sx = 1,
    sy = 1,
    shear = 0,
    mask = 1,
    fracture = 0;
  const lift = hit * (g.accent ? 0.23 : 0.14) + 0.05 * carry;
  let opacity = still
    ? 1
    : (0.17 + 0.83 * ease(a * 1.6)) * (1 - 0.26 * tail) * (1 - off);
  if (!still && a === 0) opacity = 0;
  opacity *= edge.alpha;
  if (!still && a < 1 && age < 0 && shot.motion === "orbit")
    opacity *= ease(a * 2.4);
  switch (shot.motion) {
    case "float": {
      x = 0.18 * wave + remaining * random * 0.75;
      y =
        -0.37 * cos(i * 0.8 - t * 1.9) +
        1.65 * remaining -
        0.38 * hit -
        off * 0.8;
      sx = sy = 1 - 0.48 * remaining + 0.18 * carry;
      r = 0.17 * wave + random * 0.48 * remaining;
      break;
    }
    case "reel": {
      const sign = i % 2 ? 1 : -1;
      y = sign * (remaining * 2.15 - off * 1.49) - lift;
      sy = Math.max(0.03, cos(remaining * PI * 0.5)) + 0.23 * hit;
      sx = 1 + 0.2 * remaining;
      shear = sign * 0.24 * remaining;
      break;
    }
    case "fan": {
      const ang = k * 1.14;
      y = (1 - cos(ang)) * 2.62 - 0.15 - 0.23 * hit + remaining * 1.3;
      x = sin(ang) * (0.32 + 0.58 * remaining);
      r = ang * 0.74 - dir * 0.78 * remaining;
      sx = sy = 1 + 0.18 * hit - 0.54 * remaining;
      break;
    }
    case "trail": {
      x = dir * (remaining * 2.68 - off * 1.4);
      y = -lift + 0.095 * wave;
      sx = 1 + 0.26 * remaining;
      sy = 1 + 0.25 * hit;
      shear = -dir * 0.19 * remaining;
      r = 0.15 * wave;
      break;
    }
    case "arc": {
      const bow = Math.cos(k * PI);
      y =
        (0.43 - bow) * 0.99 +
        (1.65 + random * 0.43) * remaining -
        0.42 * hit -
        0.24 * carry -
        0.85 * off +
        0.085 * wave;
      x = dir * (0.8 * remaining - 0.69 * off) + k * 0.19 * tail;
      r = k * 0.55 - random * 0.55 * remaining + off * 0.34;
      sx = sy = 1 - 0.58 * remaining + 0.22 * hit - 0.26 * off;
      break;
    }
    case "orbit": {
      const theta = phase + remaining * 3.6 + t * 0.45;
      const radius = remaining * 2.3 + off * 2.7;
      x = cos(theta) * radius + 0.11 * wave;
      y = sin(theta) * radius + 0.32 * sin(k * 6.28 + t * 1.48) - lift;
      sx = sy = 1 - 0.73 * remaining + 0.24 * hit - 0.42 * off;
      r = random * (remaining * 1.8 + off * 1.1) + 0.1 * wave;
      break;
    }
    case "wave": {
      const crest = sin(i * 0.93 - t * 3.8);
      y =
        0.22 * crest +
        remaining * (1.1 + random * 0.63) -
        0.38 * hit -
        0.18 * carry -
        off * (1.3 + random * 0.65);
      x = 0.12 * wave + 0.65 * random * (remaining + off);
      r = 0.13 * wave + 0.28 * random * (remaining + off);
      sx = 1 + 0.14 * hit - 0.18 * carry;
      sy = 1 + 0.27 * carry - 0.61 * remaining + 0.18 * hit;
      break;
    }
    case "prism": {
      const sign = i % 2 ? -1 : 1;
      x = sign * remaining * 1.52 + dir * off * 1.5;
      y = sign * (0.14 + 0.78 * remaining + 0.08 * wave) - lift;
      fracture = remaining + 0.54 * hit + off;
      r = -0.08 * dir + random * 0.21 * remaining;
      shear = sign * (0.43 * remaining + 0.12 * hit);
      sx = 1 + hit * 0.12;
      sy = 1 + 0.28 * hit;
      break;
    }
    case "ink": {
      mask = still || shot.entry ? 1 : ease(a * 1.27);
      y = -remaining * 0.48 + 0.03 * wave + off * 0.68;
      x = (0.068 * random + 0.065 * wave - 0.14 * hit) * dir;
      r = -0.046 * random + 0.11 * remaining;
      sx = sy = 1 + remaining * 0.43 + lift * 0.42 + 0.035 * tail;
      break;
    }
    case "fold": {
      const sign = g.group % 2 ? -1 : 1;
      sx = 0.04 + 0.96 * Math.abs(cos(remaining * PI * 0.54)) + 0.14 * hit;
      sy = 1 + 0.17 * carry;
      x = sign * (remaining * 1.4 + off * 0.94);
      y = -lift + 0.13 * wave;
      shear = sign * (0.26 * remaining + 0.1 * hit);
      r = sign * (0.41 * remaining + 0.52 * off);
      mask = still || shot.entry ? 1 : ease(a * 1.9);
      break;
    }
    case "punch": {
      const sign = g.group % 2 ? -1 : 1;
      x = sign * remaining * 0.76;
      y = sign * (0.17 + 1.25 * remaining + 0.075 * wave) - lift + off * 1.4;
      sx = 1 - 0.45 * remaining + 0.18 * hit;
      sy = 1 + 0.58 * remaining + 0.24 * hit - 0.26 * tail;
      r = sign * (0.087 + 0.63 * remaining - 0.31 * off);
      break;
    }
    case "split": {
      x = dir * (remaining * 2.1 - off * 1.74);
      y = (g.row % 2 ? 1 : -1) * (0.16 + 0.56 * remaining) - lift;
      shear = -0.16 * dir + 0.25 * remaining;
      fracture = remaining + off + 0.32 * hit;
      sx = 1 + 0.42 * remaining + 0.12 * hit;
      sy = 1 + 0.19 * carry;
      break;
    }
  }
  if (shot.font === "light" && !shot.manualMotion) {
    x = 0;
    y = 0;
    sx = sy = 1;
    shear = 0;
    r = 0;
    fracture = 0;
    if (shot.scene === "silk") {
      y = 0.41 * sin(k * 4 + t * 0.86) - 0.12 * hit;
      r = 0.17 * cos(k * 4 + t * 0.86);
    }
    if (shot.scene === "clockwork") {
      r = -0.053 * wave;
      sy = 1 + 0.056 * carry;
    }
    if (shot.scene === "mesh") {
      y = 0.21 * sin(k * 5 + t * 0.87);
      x = 0.085 * wave;
      r = 0.06 * wave;
      sx = sy = 1 + 0.14 * hit;
    }
    if (shot.scene === "noir") {
      opacity = still ? 1 : (0.62 + 0.38 * ease(a)) * edge.alpha;
      edge.y *= 0.19;
      edge.x *= 0.08;
      edge.r *= 0.15;
    }
  }
  x += edge.x;
  y += edge.y;
  r += edge.r;
  sx *= edge.sx;
  sy *= edge.sy;
  shear += edge.shear;
  mask *= edge.mask;
  fracture += edge.fracture;
  const z = still ? 1 : 1 + 0.065 * frame.peak * (g.lead ? 1 : -0.45);
  return {
    x: g.x + x * size * power,
    y: g.y + y * size * power,
    angle: r * power,
    sx: Math.max(0.05, 1 + (sx - 1) * power) * z,
    sy: Math.max(0.05, 1 + (sy - 1) * power) * z,
    skew: shear * power,
    alpha: opacity,
    hit,
    mask,
    fracture: fracture * power,
  };
}
export function inkColor(hex, light) {
  if (!hex) return null;
  const rgb = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  const luma = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
  const target = light
    ? Math.min(1, 111 / Math.max(luma, 1))
    : Math.min(1, (255 - 177) / Math.max(1, 255 - luma));
  const mix = light ? 0 : 255;
  return (
    "#" +
    rgb
      .map((ch) =>
        Math.round(ch * target + mix * (1 - target))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
