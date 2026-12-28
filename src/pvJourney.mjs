import { chooseLineBreak } from "./pvEditorial.mjs";
// 所有坐标以画宽和 900 高的音乐舞台为基准。邻句共享世界坐标，镜头移动时不重排字形。
export const routes = [
  ["auto", "自动", "Auto"],
  ["wander", "漫游", "Roam"],
  ["stairs", "右下阶梯", "Steps"],
  ["snake", "左右折返", "Switchback"],
  ["down", "向下", "Down"],
  ["up", "向上", "Up"],
  ["sweep", "斜向交替", "Zigzag"],
  ["loop", "回旋", "Spiral"],
  ["climb", "向上阶梯", "Ascend"],
  ["right", "向右", "Right"],
  ["left", "向左", "Left"],
  ["page", "整页固定", "Still page"],
  ["single", "单句", "Single"],
];
export const distances = [
  ["auto", "自动", "Auto"],
  ["near", "相邻", "Near"],
  ["wide", "跨屏", "Wide"],
  ["far", "远距飞移", "Long flight"],
];
const paths = {
  page: [[0, 0.32]],
  wander: [
    [0.36, 0.425],
    [-0.19, 0.44],
    [-0.736, 0.11],
    [-0.28, 0.423],
    [0.735, 0.095],
    [0.4, 0.438],
    [0, 0.43],
    [-0.365, 0.433],
  ],
  stairs: [[0.405, 0.428]],
  snake: [
    [0.735, 0.02],
    [0, 0.445],
    [-0.735, -0.02],
    [0, 0.445],
  ],
  down: [[0, 0.426]],
  up: [[0, -0.448]],
  sweep: [
    [0.425, 0.456],
    [-0.425, 0.456],
  ],
  climb: [[0.368, -0.445]],
  loop: [
    [0.724, 0.014],
    [0.27, 0.46],
    [-0.39, 0.45],
    [-0.737, 0],
    [-0.32, -0.448],
    [-0.735, 0],
    [-0.327, 0.46],
    [0, 0.46],
  ],
  right: [[0.736, 0]],
  left: [[-0.736, 0]],
};
const defaults = {
  kinetic: "wander",
  silk: "stairs",
  snow: "down",
  coast: "wander",
  eclipse: "snake",
  letterpress: "down",
  mesh: "snake",
  festival: "stairs",
  lumen: "wander",
  prismfield: "snake",
  tunnel: "down",
  ripple: "stairs",
  gallery: "right",
  rail: "left",
  cutout: "snake",
};
const clamp = (v) => Math.min(1, Math.max(0, v));
export const soften = (v) => {
  const s = clamp(v);
  return s * s * s * (s * (s * 6 - 15) + 10);
};
export function routeShots(shots, choice, distance = "auto") {
  let previous;
  // 主运镜的候选顺序随歌词和歌曲改变，最近三次用过的镜头暂不复用。
  const recent = [];
  const routed = shots.map((shot, index) => {
    const glyphs =
      shot.words?.filter((g) => /[\p{L}\p{N}]/u.test(g.text)) || [];
    const units = glyphs.reduce(
      (n, g) => n + (/[\u3000-\u9fff\uf900-\ufaff]/.test(g.text) ? 1 : 0.55),
      0,
    );
    const path =
      choice === "auto" || !choice
        ? shot.route && shot.route !== "auto"
          ? shot.route
          : defaults[shot.scene]
        : choice;
    if (
      shot.interlude ||
      !Object.hasOwn(paths, path) ||
      (path !== "page" &&
        shot.take.lens === "lock" &&
        (shot.take.manual || !choice || choice === "auto"))
    ) {
      previous = null;
      return shot;
    }
    const fixed = path === "page";
    const fresh =
      !previous ||
      previous.take !== shot.take ||
      fixed !== previous.fixed ||
      (fixed &&
        (previous.bundleSize >= 3 ||
          (previous.bundleSize === 2 &&
            units <= 4 &&
            shot.span < 2 &&
            shots[index + 1]?.span < 2 &&
            previous.units > 4) ||
          previous.bundleUnits + units > 24 ||
          shot.end - previous.bundleStart > 12));
    const short = units > 0 && units <= 4.25 && shot.span <= 2.55;
    const paired =
      !fresh &&
      (fixed ||
        (short &&
          previous.short &&
          previous.path === path &&
          previous.bundleSize < 3 &&
          shot.end - previous.bundleStart < 5.4 &&
          shot.time - previous.end < 0.35));
    const step = fresh ? 0 : previous.step + Number(!paired);
    const pathSteps = paths[path],
      dir = pathSteps[(step - 1 + pathSteps.length) % pathSteps.length];
    const fast =
      shot.editorial?.rapid ||
      shot.span < 1.48 ||
      (shot.words?.length || 0) / shot.span > 6.8;
    // 快句采用更紧的行距和更远的构图，相邻两句始终可见。
    const distanceMode =
      distance === "auto" ? shot.distance || "auto" : distance;
    const hash = Array.from(
      shot.focus || shot.words?.map((g) => g.text).join("") || "",
    ).reduce(
      (n, c) => Math.imul(n ^ c.codePointAt(0), 16777619) >>> 0,
      (shot.seed || 7) + index * 349,
    );
    const rest = !fresh && step - previous.lastLeap;
    const autoLeap =
      !fresh &&
      !paired &&
      !fast &&
      !previous.fast &&
      shot.span >= 2.17 &&
      ((shot.chorus && !previous.chorus && rest >= 2) ||
        (rest >= 2 && (hash % 5 < 2 || rest >= 4 || shot.span > 4.5)));
    const far =
      !fresh &&
      !paired &&
      (distanceMode === "far" ||
        distanceMode === "wide" ||
        (distanceMode === "auto" && autoLeap));
    const extent = !far
      ? 0
      : distanceMode === "far"
        ? 2.4
        : distanceMode === "wide"
          ? 1.22
          : 1.23 + (hash % 95) / 100;
    let move = "drift";
    if (far) {
      const styles = ["pan", "depth", "swing", "relay", "vista", "bend"];
      const pool = styles.filter((id) => !recent.includes(id));
      move = pool[hash % pool.length] || styles[0];
      recent.push(move);
      if (recent.length > 3) recent.shift();
    }
    const widthHint = Math.min(0.73, 0.21 + 0.073 * units);
    const horizontal = Math.abs(dir[0]) > 0.6;
    // 同组短句紧邻，较宽的长句使用上下两层，横向移动时预留双方的字框。
    let dx = horizontal
      ? Math.sign(dir[0]) *
        (0.124 + (widthHint + (previous?.widthHint || 0)) * 0.5)
      : dir[0];
    let dy = dir[1];
    if (path === "wander" && units > 8 && horizontal) {
      dx *= 0.42;
      dy = 0.478;
    }
    if (paired) {
      dx = (path === "left" ? -1 : 1) * 0.138;
      dy = (path === "up" || path === "climb" ? -1 : 1) * 0.31;
    }
    if (!fresh && previous.units > 8 && units > 8 && Math.abs(dy) > 0.25)
      dy = Math.sign(dy) * 0.51;
    if (fixed) {
      dx = 0;
      dy = 0.235;
    }
    const spacing = extent
      ? extent / Math.max(0.01, Math.hypot(dx, dy))
      : paired && !fixed
        ? 0.95
        : 1;
    const pos = {
      fixed,
      move,
      hash,
      extent,
      lastLeap: extent ? step : fresh ? -4 : previous.lastLeap,
      chorus: shot.chorus,
      bundleUnits: units + (paired ? previous.bundleUnits : 0),
      step,
      end: shot.end,
      group: fresh ? index : previous.group,
      take: shot.take,
      path,
      fast,
      short,
      units,
      widthHint,
      paired,
      bundleSize: paired ? previous.bundleSize + 1 : 1,
      bundleStart: paired ? previous.bundleStart : shot.time,
      x: fresh ? 0 : previous.x + dx * spacing,
      y: fresh ? 0 : previous.y + dy * spacing,
      tilt:
        fixed || fast || path === "down"
          ? 0
          : [-0.031, 0.048, -0.083, 0.023, 0.068, -0.047][step % 6],
    };
    previous = pos;
    return { ...shot, journey: pos };
  });
  // 共用一个焦点和一次推拉，歌词仍按原始时间逐句点亮。
  for (let i = 0; i < routed.length;) {
    const a = routed[i].journey;
    if (!a) {
      i++;
      continue;
    }
    let j = i;
    while (routed[j + 1]?.journey?.paired) j++;
    const b = routed[j].journey;
    if (a.fixed) {
      // 整页歌词共用同一静止机位。长句居中，短句交错对齐。
      for (let k = i; k <= j; k++) {
        const p = routed[k].journey;
        p.x = p.units > 8 || i === j ? 0 : ((k - i) % 2 ? 1 : -1) * 0.11;
        p.rowCount = j - i + 1;
      }
    }
    const camera = {
      x: a.fixed ? 0 : (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      tilt: i === j ? a.tilt : 0,
      zoom: a.fixed
        ? 1
        : i === j
          ? a.fast
            ? 0.88
            : 1
          : j - i === 1
            ? 0.96
            : 0.87,
      start: routed[i].time,
      end: routed[j].end,
      shared: j > i,
      move: a.move,
      extent: a.extent,
    };
    for (let k = i; k <= j; k++) routed[k].journey.camera = camera;
    i = j + 1;
  }
  return routed;
}
export function crossing(start, end, t, extent) {
  const long = end.move === "pan" || end.move === "bend";
  const slide = long ? 0.6 : end.move === "depth" ? 0.32 : extent ? 0.43 : 0.39;
  const before = Math.min(
    long ? 2.08 : extent ? 1.46 : 1.32,
    Math.max(0.48, (start.end - start.start) * slide),
  );
  const after = Math.min(
    long ? 1.92 : extent ? 1.38 : 1.34,
    Math.max(0.54, (end.end - end.start) * (long ? 0.54 : slide)),
  );
  // 唱到新句时落点已经过半，快慢句相接也不拖拍。
  const cut = extent ? 0.54 : 0.5;
  const u = clamp(
    t < end.start ? 1 + (t - end.start) / before : (t - end.start) / after,
  );
  const rate = 1 / (before + after);
  const phase =
    t < end.start
      ? cut * u + (rate * before - cut) * u * u * (u - 1)
      : cut +
        (1 - cut) * u +
        (rate * after - (1 - cut)) * u * (1 - u) * (1 - u);
  const p = long
    ? phase * phase * (3 - 2 * phase)
    : end.move === "relay"
      ? soften(phase) * 0.6 + phase * phase * (3 - 2 * phase) * 0.4
      : soften(phase);
  return { phase, p };
}
export function flight(shots, index, t, amount = 100) {
  const s = shots[index],
    point = s.journey;
  let { x, y, tilt, zoom: depth } = point.camera;
  // 在句界两侧对连续轨迹求和。极短句允许多个移动窗口交叠，不再一字一顿。
  let breathing = 0,
    pull = 1,
    roll = 0,
    parallaxX = 0,
    parallaxY = 0;
  for (
    let i = Math.max(1, index - 5);
    i <= Math.min(shots.length - 1, index + 5);
    i++
  ) {
    const b = shots[i],
      a = shots[i - 1],
      from = a.journey,
      to = b.journey;
    if (!from || from.group !== point.group || to?.group !== point.group)
      continue;
    const start = from.camera,
      end = to.camera;
    if (start === end) continue;
    const { p, phase } = crossing(start, end, t, to.extent);
    const delta = p - Number(i <= index);
    const dx = end.x - start.x,
      dy = end.y - start.y;
    const arc = 4 * p * (1 - p),
      sign = to.hash % 2 ? 1 : -1;
    const curve =
      to.move === "bend"
        ? 0.135 * Math.cos(Math.PI * p)
        : to.move === "swing"
          ? 0.126
          : to.move === "pan"
            ? 0
            : to.extent
              ? 0.03
              : 0.055;
    const bow = arc * curve * sign;
    if (to.extent) {
      const open = Math.sin(Math.PI * phase) ** 2;
      const fit = Math.min(
        0.95,
        0.91 / (Math.abs(dx) + 0.58),
        0.88 / (Math.abs(dy) + 0.39),
      );
      const target =
        {
          vista: fit,
          pan: 0.88,
          depth: 0.93,
          bend: 0.74,
          relay: 0.81,
          swing: 0.72,
        }[to.move] || fit;
      pull *= 1 - (1 - target) * open;
      roll +=
        open *
        sign *
        (to.move === "swing"
          ? 0.155
          : to.move === "bend"
            ? 0.093 * Math.cos(Math.PI * p)
            : 0);
      const travel = open * Math.cos(Math.PI * p);
      parallaxX += travel * dx * 0.051;
      parallaxY += travel * dy * 0.045;
    }
    x += dx * delta - dy * bow;
    y += dy * delta + dx * bow;
    tilt += (end.tilt - start.tilt) * delta;
    depth += (end.zoom - start.zoom) * delta;
    breathing = 1 - (1 - breathing) * (1 - 4 * p * (1 - p));
  }
  const factor = Math.min(1.4, Math.max(0, amount / 100));
  return {
    x,
    y,
    angle: (roll - tilt * 0.58) * factor,
    parallaxX: parallaxX * factor,
    parallaxY: parallaxY * factor,
    zoom: depth * pull * (1 - 0.106 * breathing * factor),
  };
}
// 两个景深平面在过场时分别投影，避免让所有文字缩成远处的两点。
export function projectPages(shots, index, t, view, w) {
  let key = null;
  for (
    let i = Math.max(1, index - 3);
    i <= Math.min(index + 3, shots.length - 1);
    i++
  ) {
    const from = shots[i - 1].journey,
      to = shots[i].journey;
    if (
      !from ||
      !to?.extent ||
      to.group !== shots[index].journey.group ||
      from.group !== to.group
    )
      continue;
    const { p, phase } = crossing(from.camera, to.camera, t, to.extent);
    if (phase <= 0 || phase >= 1) continue;
    const weight = 4 * p * (1 - p);
    if (key && key.weight > weight) continue;
    key = {
      from: from.camera,
      to: to.camera,
      p,
      phase,
      weight,
      style: to.move,
      index: i,
    };
  }
  return (point) => {
    let x = (point.x - view.x) * w,
      y = (point.y - view.y) * 900;
    const result = { x, y, z: 1, alpha: 1, turn: 0, skew: 0 };
    if (!key || key.style === "vista") return result;
    const { from, to, p, weight, style } = key;
    const incoming = point.camera === to;
    if (!incoming && point.camera !== from) {
      result.alpha = 1 - weight;
      return result;
    }
    const k = incoming ? p : 1 - p;
    const a = point.camera,
      dx = to.x - from.x,
      dy = to.y - from.y;
    const dir = Math.max(0.001, Math.hypot(dx, dy));
    const ux = dx / dir,
      uy = dy / dir;
    const sign = incoming ? 1 : -1;
    const advance =
      style === "depth"
        ? 0.17
        : style === "relay"
          ? 0.275
          : style === "pan"
            ? 0.38
            : 0.348;
    const r = 1 - k;
    const shift = (advance * 2 * r + (dir - advance * 2) * r ** 7) * sign;
    const curve =
      style === "swing"
        ? 0.142
        : style === "bend"
          ? 0.12 * Math.cos(p * Math.PI)
          : style === "depth"
            ? 0.06
            : 0;
    const px = (point.x - a.x + ux * shift - uy * curve * sign * weight) * w;
    const py = (point.y - a.y + uy * shift + ux * curve * sign * weight) * 900;
    result.x = px;
    result.y = py;
    if (style === "depth") {
      result.z = 1 + weight * (incoming ? -0.39 : 0.78);
      result.alpha = incoming
        ? soften(p / 0.56)
        : 1 - soften((p - 0.22) / 0.37);
    } else if (style === "relay") {
      result.z = 1 + weight * (incoming ? 0.19 : -0.27);
      result.alpha = incoming
        ? soften(p / 0.43)
        : 1 - soften((p - 0.34) / 0.44);
      result.skew = sign * 0.12 * weight;
    } else if (style === "swing" || style === "bend") {
      result.turn = sign * weight * (style === "swing" ? 0.14 : 0.062);
      result.z = 1 - 0.12 * weight;
    }
    return result;
  };
}
export function arrangeJourney(layout, w) {
  const { shot, tracking } = layout;
  const { path, vertical } = tracking;
  const n = path.length,
    step = shot.journey.step;
  const span = path.reduce((sum, g) => sum + g.w, 0);
  const lines =
    shot.layout === "duet" ||
    (shot.layout === "auto" &&
      n >= 6 &&
      (span > w * 1.24 ||
        shot.journey.units >= 9 ||
        path.slice(1, -1).some((g) => /[,，。；]/.test(g.word.text))));
  const split = lines ? chooseLineBreak(path, span) : 0;
  const shape = vertical
    ? "columns"
    : lines && split > 0
      ? "duet"
      : shot.layout === "slope"
        ? "rise"
        : shot.layout === "wide"
          ? "line"
          : n <= 3
            ? "title"
            : shot.journey.fast || shot.editorial?.rapid || n > 10
              ? "line"
              : shot.editorial?.role === "lyric"
                ? "line"
                : shot.editorial?.role === "chorus"
                  ? "arch"
                  : shot.editorial?.role === "flow"
                    ? shot.motion === "wave"
                      ? "wave"
                      : shot.motion === "arc"
                        ? "arch"
                        : shot.motion === "trail"
                          ? "rise"
                          : "line"
                    : ["line", "rise", "arch", "wave", "arch", "cascade"][
                        step % 6
                      ];
  const body = path.map((g, i) => {
    let { x, y } = g;
    if (!vertical) {
      y = g.big ? 12 : -24;
      const k = i / Math.max(1, n - 1) - 0.5;
      if (shape === "duet" && n > 1) {
        const row = i >= split;
        if (row) x -= path[split].x - path[split].w * 0.5;
        const firstWidth = path[split].x - path[split].w * 0.5;
        x -= 0.5 * (row ? span - firstWidth : firstWidth);
        x += (row ? 1 : -1) * Math.min(128, span * 0.095);
        y += (row ? 1 : -1) * 146;
      } else if (shape === "rise") y -= k * 163;
      else if (shape === "arch") y += 171 * (1 - Math.cos(k * Math.PI));
      else if (shape === "wave") y += Math.sin(k * 6.28) * 68;
      else if (shape === "cascade") y += Math.floor(i / 2) * 55;
    }
    return { ...g, x, y };
  });
  const left = Math.min(...body.map((g) => g.x - g.w * 0.5)),
    right = Math.max(...body.map((g) => g.x + g.w * 0.5));
  const top = Math.min(...body.map((g) => g.y - g.h * 0.59)),
    bottom = Math.max(...body.map((g) => g.y + g.h * 0.59));
  const scale = Math.min(
    shot.font === "light" ? 1.04 : n <= 3 ? 1.56 : 1.24,
    (w *
      Math.min(
        shot.journey.fast ? 0.56 : 0.69,
        shot.journey.widthHint + 0.015,
      )) /
      Math.max(1, right - left),
    (shot.journey.fixed && shot.journey.rowCount > 1
      ? shot.journey.rowCount === 2
        ? 195
        : 166
      : shot.journey.short
        ? 212
        : shot.journey.fast
          ? 249
          : vertical
            ? 402
            : shape === "duet"
              ? 367
              : 316) / Math.max(1, bottom - top),
  );
  const anchors = [];
  for (const g of body) {
    if (!g.focus) continue;
    const last = anchors.at(-1);
    if (last && last.group === g.group && g.word.start - last.time < 0.82) {
      last.x = (last.x * last.n + g.x) / (last.n + 1);
      last.y = (last.y * last.n + g.y) / (last.n + 1);
      last.n++;
      last.end = g.word.start + g.word.duration;
    } else
      anchors.push({
        group: g.group,
        x: g.x,
        y: g.y,
        time: g.word.start,
        end: g.word.start + g.word.duration,
        n: 1,
      });
  }
  return {
    anchors,
    body,
    shape,
    scale,
    ox: (right + left) / 2,
    oy: (top + bottom) / 2,
    width: (right - left) * scale,
    height: (bottom - top) * scale,
  };
}
export function readingFocus(page, t) {
  const targets = page.anchors;
  if (!targets.length) return { x: 0, y: 0 };
  let x = targets[0].x,
    y = targets[0].y;
  for (let i = 1; i < targets.length; i++) {
    const a = targets[i - 1],
      b = targets[i];
    const duration = Math.min(1.32, Math.max(0.66, b.time - a.time + 0.19));
    const p = soften((t - b.time + duration * 0.62) / duration);
    if (p <= 0) break;
    x += (b.x - a.x) * p;
    y += (b.y - a.y) * p;
  }
  return { x: (x - page.ox) * page.scale, y: (y - page.oy) * page.scale };
}
