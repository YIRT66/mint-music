export const lenses = [
  ["auto", "自动运镜", "Auto"],
  ["lock", "定镜", "Still"],
  ["push", "缓推", "Push"],
  ["pull", "拉远", "Pull"],
  ["slide", "横移", "Slide"],
  ["crane", "升降", "Crane"],
  ["orbit", "环绕", "Orbit"],
  ["bank", "倾斜", "Bank"],
  ["pulse", "重音变焦", "Impact"],
  ["travel", "穿行", "Fly through"],
  ["pan", "摇镜", "Pan"],
  ["float", "悬浮", "Float"],
];
export const moves = [
  ["auto", "自动", "Auto"],
  ["arc", "拱形", "Arc"],
  ["orbit", "绕行", "Orbit"],
  ["wave", "起伏", "Wave"],
  ["prism", "棱镜", "Prism"],
  ["ink", "书写", "Ink"],
  ["fold", "折叠", "Fold"],
  ["punch", "重击", "Punch"],
  ["split", "拆分", "Split"],
  ["float", "漂浮", "Float"],
  ["reel", "滚筒", "Roll"],
  ["fan", "扇形", "Fan"],
  ["trail", "拖影", "Trail"],
];
const automatic = {
  kinetic: "float",
  clockwork: "bank",
  noir: "lock",
  silk: "float",
  mesh: "travel",
  coast: "slide",
  rail: "pan",
  eclipse: "push",
  snow: "crane",
  tunnel: "travel",
  gallery: "slide",
  ripple: "orbit",
  prismfield: "bank",
  letterpress: "float",
  festival: "pull",
  cutout: "pulse",
  lumen: "orbit",
};
export function cameraProgram(shots, camera, movement) {
  const manual = lenses.some(([k]) => k === camera) && camera !== "auto";
  const move = moves.some(([k]) => k === movement) && movement !== "auto";
  // 同一场景的数句共用一次完整运镜，避免在每个字或每句边界重置。
  const result = [];
  for (let i = 0; i < shots.length;) {
    const first = shots[i];
    let j = i + 1;
    while (
      j < shots.length &&
      !!shots[j].cinema === !!first.cinema &&
      shots[j].lens === first.lens &&
      shots[j].scene === first.scene &&
      shots[j].background === first.background &&
      shots[j].composition === first.composition &&
      shots[j].foreground === first.foreground
    )
      j++;
    const lens = manual
      ? camera
      : first.lens || automatic[first.scene] || "float";
    const take = {
      lens,
      manual,
      start: first.time,
      stop: shots[j - 1].end,
      sign: first.flip ? 1 : -1,
    };
    for (let k = i; k < j; k++)
      result.push({
        ...shots[k],
        motion: move ? movement : shots[k].motion,
        manualMotion: move,
        take,
      });
    i = j;
  }
  return result;
}
const sat = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => x * x * (3 - 2 * x);
export function cameraPose(shot, t, amount, still) {
  const { lens, start, stop, sign } = shot.take;
  if (still || lens === "lock" || !amount) return { x: 0, y: 0, z: 1, r: 0 };
  const length = Math.max(0.01, stop - start),
    age = Math.max(0, Math.min(t - start, length));
  const p = age / length;
  const phase = 2 * Math.PI * p * Math.max(1, Math.round(length / 11));
  const u = 0.5 - 0.5 * Math.cos(0.5 * phase);
  const strength = Math.min(1.6, amount / 100) * Math.min(1, length / 1.3);
  let x = 0,
    y = 0,
    z = 0,
    r = 0;
  switch (lens) {
    case "push":
      z = 0.235 * u;
      break;
    case "pull":
      z = 0.225 * (1 - u);
      break;
    case "slide":
      x = 0.085 * Math.cos(0.5 * phase);
      z = 0.19;
      break;
    case "crane":
      y = 0.095 * Math.cos(0.5 * phase);
      z = 0.215;
      break;
    case "orbit":
      x = 0.038 * Math.cos(phase);
      y = 0.053 * Math.sin(phase);
      r = 0.029 * Math.cos(phase);
      z = 0.179;
      break;
    case "bank":
      r = 0.071 * Math.cos(phase * 0.5);
      z = 0.16;
      break;
    case "pulse": {
      const onset = shot.words?.[shot.hero]?.start ?? start + 0.46;
      const a = t - onset;
      z =
        (0.013 +
          0.062 *
            smooth(sat((a + 0.35) / 0.43)) *
            Math.exp(-Math.max(0, a) * 1.96)) *
        Math.sin(Math.PI * sat((t - shot.time) / shot.span));
      break;
    }
    case "travel":
      z = 0.29 * u;
      x = 0.068 * Math.sin(phase) * u;
      y = 0.062 * Math.cos(phase) * u;
      break;
    case "pan":
      x = 0.061 * Math.cos(0.5 * phase);
      r = 0.019 * Math.sin(phase);
      z = 0.18;
      break;
    case "float":
      x = 0.015 * Math.cos(phase);
      y = 0.023 * Math.sin(phase);
      z = 0.082 + 0.019 * Math.cos(phase);
      break;
  }
  return {
    x: x * strength * sign,
    y: y * strength,
    z: 1 + z * strength,
    r: r * strength * sign,
  };
}
export function applyCamera(c, w, pose, subject = false) {
  const { x, y, z, r } = pose;
  if (z === 1 && !r && !x && !y) return;
  const depth = subject ? 0.34 : 1;
  const tilt = r * depth;
  const margin = Math.max(w / 900, 900 / w) * Math.abs(Math.sin(tilt));
  const zoom = subject
    ? 1 + (z - 1) * depth
    : Math.max(z, 1 + margin + 2 * Math.max(Math.abs(x), Math.abs(y)));
  c.translate(w * (0.5 + x * depth), 450 + 900 * y * depth);
  c.rotate(tilt);
  c.scale(zoom, zoom);
  c.translate(-w * 0.5, -450);
}
