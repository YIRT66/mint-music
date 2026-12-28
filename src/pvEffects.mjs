// 自动编排和手动预览共用同一套可选项。只接受本地注册的效果。
export const effects = [
  [
    "composition",
    "构图",
    "Frame",
    [
      ["orbitarium", "星轨仪", "Orrery"],
      ["film", "电影胶片", "Filmstrip"],
      ["garden", "山水月窗", "Moon gate"],
      ["facets", "斜切拼贴", "Collage"],
      ["lake", "水镜", "Reflection"],
      ["plain", "原画", "Original"],
    ],
  ],
  [
    "foreground",
    "前景",
    "Layer",
    [
      ["meteor", "流星雨", "Meteors"],
      ["shower", "听雨", "Rain"],
      ["cranes", "纸鹤", "Cranes"],
      ["lanterns", "天灯", "Lanterns"],
      ["leaks", "漏光", "Light leak"],
      ["none", "无前景", "None"],
    ],
  ],
  [
    "entry",
    "入场",
    "In",
    [
      ["gather", "聚光成字", "Gather"],
      ["cascade", "弹落", "Bounce"],
      ["unroll", "翻页", "Unfold"],
      ["trace", "挥毫", "Brush"],
      ["splice", "切片合拢", "Splice"],
      ["sail", "掠入", "Glide"],
    ],
  ],
  [
    "exit",
    "退场",
    "Out",
    [
      ["scatter", "星散", "Scatter"],
      ["wind", "风卷", "Drift"],
      ["sink", "沉落", "Fall"],
      ["fuse", "缩至重音", "Converge"],
      ["peel", "揭纸", "Peel"],
      ["shear", "错位消融", "Shear"],
    ],
  ],
  [
    "finish",
    "字面",
    "Ink",
    [
      ["halo", "霓虹轮廓", "Neon"],
      ["relief", "立体叠印", "Relief"],
      ["marker", "笔刷底纹", "Brush"],
      ["echo", "声波残影", "Echo"],
      ["foil", "流光烫金", "Gilt"],
      ["plain", "原色", "Plain"],
    ],
  ],
  [
    "transition",
    "转场",
    "Cut",
    [
      ["bloom", "墨滴", "Ink"],
      ["aperture", "光圈叶片", "Blades"],
      ["tiles", "拼格", "Tiles"],
      ["tide", "浪涌", "Tide"],
      ["iris", "圆幕", "Iris"],
      ["blind", "百叶", "Blinds"],
      ["shutter", "快门", "Shutter"],
      ["sweep", "斜扫", "Sweep"],
    ],
  ],
];
const names = new Map(
  effects.map(([id, , , values]) => [id, new Set(values.map(([key]) => key))]),
);
export function option(id, value) {
  return names.get(id)?.has(value) ? value : "auto";
}
const combinations = {
  lumen: ["orbitarium", "lake", "film"],
  festival: ["film", "lake", "orbitarium"],
  letterpress: ["garden", "lake", "film"],
  cutout: ["facets", "film", "orbitarium"],
};
const styles = {
  arc: ["sail", "wind", "foil"],
  orbit: ["gather", "scatter", "halo"],
  float: ["sail", "scatter", "halo"],
  wave: ["unroll", "sink", "foil"],
  prism: ["splice", "shear", "echo"],
  trail: ["sail", "wind", "echo"],
  ink: ["trace", "wind", "marker"],
  fold: ["unroll", "peel", "foil"],
  fan: ["gather", "peel", "marker"],
  punch: ["cascade", "fuse", "relief"],
  split: ["splice", "shear", "relief"],
  reel: ["cascade", "sink", "echo"],
};
const overlays = {
  orbitarium: "meteor",
  film: "leaks",
  garden: "cranes",
  lake: "shower",
  facets: "none",
  plain: "none",
};
const cuts = {
  orbitarium: "aperture",
  film: "shutter",
  garden: "bloom",
  facets: "tiles",
  lake: "tide",
  plain: "sweep",
};
export function orchestrate(shots, overrides = {}) {
  let previous,
    sequence = 0;
  const visits = new Map();
  return shots.map((shot) => {
    const key = [shot.scene, shot.background].join("/");
    const group = combinations[shot.scene] || combinations.lumen;
    if (key !== previous) {
      sequence = visits.get(shot.scene) || 0;
      visits.set(shot.scene, sequence + 1);
      previous = key;
    }
    const pick = (id, fallback) => {
      const manual = option(id, overrides?.[id]);
      if (manual !== "auto") return manual;
      const model = option(id, shot[id]);
      return model !== "auto" ? model : fallback;
    };
    const composition = pick(
      "composition",
      shot.background === "stage" ? "plain" : group[sequence % group.length],
    );
    const [entry, exit, finish] = styles[shot.motion] || styles.arc;
    const rapid = shot.words?.length / shot.span > 6;
    return {
      ...shot,
      composition,
      manualInk:
        option("finish", overrides?.finish) !== "auto" ||
        option("finish", shot.finish) !== "auto",
      foreground: pick(
        "foreground",
        shot.chorus && composition === "film"
          ? "lanterns"
          : overlays[composition],
      ),
      entry: pick("entry", rapid ? "splice" : entry),
      exit: pick("exit", rapid ? "shear" : exit),
      finish: pick(
        "finish",
        shot.font === "light"
          ? "plain"
          : shot.chorus && shot.power > 1.1
            ? "relief"
            : finish,
      ),
      transition: pick("transition", cuts[composition]),
    };
  });
}
const clamp = (v) => Math.max(0, Math.min(1, v));
// 退场从句尾前至多 130ms 起步，下一句发声前保留末字。快句按两边的句长压缩。
export function departure(current, next, time) {
  if (!next) return 0;
  const before = Math.min(0.13, current.span * 0.07);
  const after = Math.min(0.52, next.span * 0.26, current.span * 0.32);
  return clamp((time - next.time + before) / Math.max(0.001, before + after));
}
export function kineticEdges(shot, glyph, i, letters, a, out, size) {
  const k = letters.length === 1 ? 0.5 : i / (letters.length - 1);
  const dir = shot.flip ? 1 : -1;
  const sign = i % 2 ? 1 : -1;
  const angle = i * 2.4 + shot.id * 1.17;
  const d = (1 - a) ** 2,
    wobble = Math.sin(a * Math.PI * 2.6) * d;
  const q = clamp((out - 0.26 * k) / 0.74);
  const v = q * q;
  let x = 0,
    y = 0,
    r = 0,
    sx = 1,
    sy = 1,
    shear = 0,
    mask = 1,
    fracture = 0;
  if (d > 0)
    switch (shot.entry) {
      case "gather":
        x = (-glyph.x / size) * d + Math.sin(angle) * wobble * 2;
        y = (-glyph.y / size) * d + Math.cos(angle) * wobble * 2;
        sx = sy = 1 - 0.86 * d;
        r = dir * d * 1.8;
        break;
      case "cascade":
        y = -3.6 * d + 1.48 * wobble;
        sx = 1 + 0.3 * wobble;
        sy = 1 - 0.56 * wobble;
        r = sign * d * 0.4;
        break;
      case "unroll":
        sx = Math.max(0.035, Math.sin(a * Math.PI * 0.5));
        x = -sign * d * 0.85;
        y = d * 0.5;
        shear = sign * d * 0.73;
        r = -sign * d * 0.42;
        break;
      case "trace":
        mask = Math.min(1, a * 1.38);
        y = -0.56 * d;
        x = dir * d * 0.34;
        r = -dir * 0.21 * d;
        break;
      case "splice":
        fracture = 1.55 * d;
        x = sign * d * 1.8;
        shear = -sign * d * 0.46;
        sy = 1 + 0.45 * d;
        break;
      case "sail":
        x = dir * 3.4 * d;
        y = 0.98 * wobble - d;
        r = dir * d * 0.52;
        shear = dir * d * 0.36;
        break;
    }
  if (q > 0)
    switch (shot.exit) {
      case "scatter":
        x += Math.sin(angle) * v * 4.5;
        y += Math.cos(angle) * v * 4.5;
        r += Math.cos(angle) * v * 3;
        sx *= 1 - 0.83 * v;
        sy *= 1 - 0.83 * v;
        break;
      case "wind":
        x += dir * v * 4;
        y -= v * (2.7 + Math.sin(angle));
        r -= dir * v * (1.3 + 0.65 * Math.cos(angle));
        break;
      case "sink":
        y += v * 4.5;
        x += sign * v * 0.65;
        sy *= 1 + v * 0.62;
        sx *= 1 - 0.64 * v;
        break;
      case "fuse": {
        const anchor = letters[shot.hero] || letters[0];
        x += ((anchor.x - glyph.x) * v) / size;
        y += ((anchor.y - glyph.y) * v) / size;
        sx *= 1 - v;
        sy *= 1 - v;
        r += v * sign * 0.8;
        break;
      }
      case "peel":
        x += sign * v * 1.8;
        y -= v * 1.8;
        sx *= 1 - v;
        shear += sign * v * 0.7;
        r += sign * v * 1.4;
        break;
      case "shear":
        x += sign * v * 3.2;
        fracture += q * 1.2;
        shear -= sign * v * 0.5;
        sy *= 1 - 0.78 * v;
        break;
    }
  return {
    x,
    y,
    r,
    sx,
    sy,
    shear,
    mask,
    fracture,
    alpha: 1 - q * q * (3 - 2 * q),
  };
}
