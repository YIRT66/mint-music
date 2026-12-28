import { faces } from "./pvCollection.mjs";
import { wordGroups, pose, vocalFrame, inkColor } from "./pvKinetics";
import { sat, ease } from "./pvScenery";

const serif = '"STZhongsong","Songti SC","SimSun",Georgia,serif';
const sans = '"Microsoft YaHei","Segoe UI",sans-serif';
const bold = '"Mint Display","Microsoft YaHei","Segoe UI",sans-serif';
const brush = '"KaiTi","STKaiti","SimSun",serif';
const pi = Math.PI;
function fitLabel(c, text, x, y, width, size, color, face = sans) {
  if (!text) return;
  c.save();
  c.font = "500 " + size + "px " + face;
  c.fillStyle = color;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const m = c.measureText(text).width;
  if (m > width)
    c.font = "500 " + Math.max(13, (size * width) / m) + "px " + face;
  c.fillText(text, x, y, width);
  c.restore();
}
function rowsOf(words, cap) {
  const rows = [];
  let start = 0;
  while (start < words.length) {
    let stop = Math.min(words.length, start + cap);
    if (stop < words.length) {
      stop = Math.min(
        stop,
        start +
          Math.ceil(
            (words.length - start) / Math.ceil((words.length - start) / cap),
          ),
      );
      for (let i = stop; i > start + 1; i--) {
        if (/[\s，、。,.!?]/.test(words[i - 1].text)) {
          stop = i;
          break;
        }
      }
      while (
        stop < words.length &&
        /[a-z]/i.test(words[stop - 1].text) &&
        /[a-z]/i.test(words[stop].text)
      )
        stop++;
    }
    rows.push([start, stop]);
    start = stop;
  }
  return rows;
}
export function makeType(c, shot, track, w, scale) {
  const scene = shot.scene,
    title = !!shot.interlude;
  const words =
    shot.words || Array.from(track.title || "♪", (text) => ({ text }));
  const paper = scene === "letterpress",
    block = scene === "cutout";
  const display = scene === "lumen" || block || shot.motion === "prism";
  const vertical =
    (shot.layout === "columns" ||
      (paper && shot.layout === "auto" && shot.motion === "ink")) &&
    !title &&
    w > 620 &&
    words.length >= 4 &&
    words.length <= 14 &&
    words.every((g) => !/[a-z0-9]/i.test(g.text));
  const breakLine =
    (shot.font !== "light" || shot.layout === "duet") &&
    !title &&
    !vertical &&
    words.length >= 4 &&
    (shot.layout === "duet" ||
      (shot.layout === "auto" &&
        words.length >= 9 &&
        (shot.motion === "arc" ||
          shot.motion === "fold" ||
          shot.motion === "split" ||
          (shot.motion === "orbit" && words.length > 8))));
  const rows = rowsOf(
    words,
    shot.font === "light" && !vertical && !breakLine
      ? words.length
      : vertical
        ? 5
        : breakLine
          ? Math.ceil(words.length / 2)
          : words.length < 10
            ? 9
            : Math.max(8, Math.ceil(words.length / 3)),
  );
  const width = vertical
    ? Math.min(465, w * 0.7)
    : w * (scene === "clockwork" ? 0.56 : paper ? 0.54 : block ? 0.72 : 0.735);
  const minimal = shot.font === "light";
  const name = faces.find((face) => face[0] === shot.font)?.[3];
  const family = minimal
    ? '"Microsoft YaHei Light","Microsoft YaHei",sans-serif'
    : (name ? '"' + name + '",' : "") +
      (paper ? brush : display ? bold : serif);
  const weight = minimal ? 300 : name ? 400 : paper ? 500 : display ? 400 : 600;
  const fontSize =
    Math.min(title ? 210 : shot.chorus ? 178 : display ? 163 : 142, w * 0.151) *
    scale;
  const groups = wordGroups(words, shot);
  const units = words.map((word, i) => {
    const accent = !title && i === shot.hero;
    const large = minimal
      ? groups[i].lead
        ? 1.13
        : 0.96
      : groups[i].scale * (display && accent ? 1.14 : 1);
    c.font = weight + " 100px " + family;
    const advance = Math.max(0.28, c.measureText(word.text).width / 100);
    return {
      word,
      group: groups[i].id,
      lead: groups[i].lead,
      accent,
      large,
      advance: (advance + (vertical ? 0.265 : block ? 0.19 : 0.16)) * large,
    };
  });
  const spans = rows.map(([a, b]) =>
    units.slice(a, b).reduce((s, t) => s + t.advance, 0),
  );
  const size = Math.min(
    minimal
      ? Math.min(scene === "noir" ? 87 : 106, w * 0.078) * scale
      : Infinity,
    fontSize,
    rows.length > 1 && !vertical ? 320 / (rows.length * 1.6) : Infinity,
    width / Math.max(...spans),
    426 / (rows.length * 1.48),
    vertical ? (w * 0.55) / (rows.length * 2.1) : Infinity,
  );
  const lineHeight = size * (display ? 1.77 : 1.7);
  const letters = [];
  for (let j = 0; j < rows.length; j++) {
    const [a, b] = rows[j],
      total = spans[j] * size;
    const bias =
      rows.length === 1
        ? 0
        : (j % 2 ? 1 : -1) *
          Math.min((width - total) / 2, size * (display ? 1.35 : 0.95));
    let x = -total / 2 + bias;
    for (let i = a; i < b; i++) {
      const g = units[i],
        y = (j - (rows.length - 1) / 2) * lineHeight;
      const span = g.advance * size;
      letters.push({
        ...g,
        x: x + span / 2,
        y,
        w: span,
        h: size * g.large,
        row: j,
        font: weight + " " + size * g.large + "px " + family,
      });
      if (vertical) {
        const glyph = letters.at(-1);
        glyph.y = glyph.x - bias * 0.43 + (j % 2 ? 29 : -19);
        glyph.x = ((rows.length - 1) / 2 - j) * size * 1.96;
      }
      x += span;
    }
  }
  return {
    letters,
    vertical,
    rows,
    spans,
    size,
    lineHeight,
    width,
    scene,
    light:
      inkColor(shot.accent, false) ||
      (scene === "lumen" ? "#8ceaff" : block ? "#ffd444" : "#ffdb8c"),
    dark: inkColor(shot.accent, true) || (paper ? "#ac301d" : "#b82718"),
    shot,
    title,
  };
}
function ghostType(c, layout, frame, time, accent, still) {
  const { shot, letters, scene, size } = layout;
  const hero = letters[shot.hero] || letters[0];
  if (!hero || still || !hero.word.text.trim()) return;
  const t = time - shot.time,
    dir = shot.flip ? 1 : -1;
  const block = scene === "cutout",
    paper = scene === "letterpress";
  const delta = shot.interlude ? t : time - hero.word.start;
  if (delta < -0.66) return;
  c.save();
  c.translate(
    dir * layout.width * (0.28 - 0.17 * frame.u),
    -size * (1.12 - frame.u * 0.93),
  );
  c.rotate(dir * (0.16 - 0.2 * frame.u));
  const z =
    (3.1 + frame.u * 0.83 + frame.peak * 0.44) * Math.min(1, 130 / hero.h);
  c.scale(z, z);
  c.font = hero.font;
  c.strokeStyle = paper ? "#993e20" : block ? "#101124" : accent;
  const base =
    c.globalAlpha *
    ease((delta + 0.66) / 0.76) *
    (paper ? 0.115 : block ? 0.34 : 0.28);
  for (let i = 0; i < (block || scene === "lumen" ? 3 : 1); i++) {
    c.globalAlpha = base / (1 + i * 0.56);
    c.lineWidth = (block ? 1.3 : 0.44) / (1 + i * 0.3);
    c.strokeText(
      hero.word.text,
      dir * i * (4 + frame.peak * 6),
      i * (5 + frame.peak * 8),
    );
  }
  c.restore();
}
function accentFlare(c, g, amount, color, style) {
  if (amount < 0.075) return;
  const s = g.h,
    tail = 1 - amount;
  c.save();
  c.globalAlpha *= amount;
  if (style === "letterpress" || style === "cutout") {
    c.strokeStyle = color;
    c.lineWidth = style === "cutout" ? 4 : 2;
    for (let i = 0; i < 10; i++) {
      c.rotate(pi * 0.2);
      const r = s * (0.53 + 0.18 * tail + 0.04 * Math.sin(i * 17));
      c.beginPath();
      c.moveTo(r, 0);
      c.lineTo(r + s * 0.21 * amount, 0);
      c.stroke();
    }
  } else {
    c.globalCompositeOperation = "lighter";
    const n = s * (g.accent ? 1.26 : 0.83);
    const beam = c.createLinearGradient(-n, 0, n, 0);
    beam.addColorStop(0, color + "00");
    beam.addColorStop(0.5, "#fffdef");
    beam.addColorStop(1, color + "00");
    c.translate(0.26 * g.w, -0.4 * s);
    c.fillStyle = beam;
    c.fillRect(-n, -1.3, n * 2, 2.6);
    c.rotate(pi * 0.5);
    c.scale(0.27, 1);
    c.fillRect(-n, -1.4, n * 2, 2.8);
    c.scale(1 / 0.27, 1);
    c.fillStyle = "#fff8e9";
    for (let i = 0; i < 9; i++) {
      c.rotate(2.39996);
      const r = (0.1 + 0.69 * tail) * s * (1 + 0.3 * Math.sin(i));
      c.fillRect(r, -1.25, s * 0.032 * amount + 1, 2.5);
    }
  }
  c.restore();
}
export function decorateGlyph(
  c,
  g,
  p,
  shot,
  base,
  mark,
  baseline,
  paper,
  still,
) {
  const { word, h, w, lead } = g;
  const level = still ? 0 : Math.min(1, p.hit * shot.power);
  const color = paper ? "#a84525" : mark;
  c.save();
  c.shadowBlur = 0;
  c.lineJoin = "round";
  if (shot.finish === "relief") {
    const depth = Math.max(2, h * (0.046 + 0.058 * level));
    c.fillStyle = paper ? "#f1c477" : "#101129";
    c.strokeStyle = c.fillStyle;
    c.lineWidth = Math.max(2, h * 0.042);
    c.strokeText(word.text, depth, baseline + depth);
    c.fillStyle = paper ? "#bc7036" : lead ? "#f54d30" : color;
    for (let j = 3; j > 0; j--)
      c.fillText(word.text, (depth * j) / 3, baseline + (depth * j) / 3);
    c.strokeStyle = base === "#171728" ? "#fff5d4" : "#181529";
    c.lineWidth = h * 0.036;
    c.strokeText(word.text, 0, baseline);
  } else if (shot.finish === "marker" && (lead || level > 0.02)) {
    const v = Math.min(1, 0.32 + 0.68 * level + (lead ? 0.47 : 0));
    c.rotate(-0.085);
    c.fillStyle = paper ? "#df6c38" : "#ffd15a";
    c.globalAlpha *= paper ? 0.33 : 0.46;
    for (let i = 0; i < 7; i++) {
      const dx = Math.cos(i * 6.83) * h * 0.051;
      c.fillRect(
        -w * 0.56 + dx,
        h * (0.215 + i * 0.037),
        v * (w * 1.13 - dx * 2),
        h * 0.042,
      );
    }
  } else if (shot.finish === "echo") {
    const opacity = c.globalAlpha;
    c.strokeStyle = color;
    c.lineWidth = Math.max(1, h * 0.017);
    for (let j = 1; j <= 3; j++) {
      c.globalAlpha = opacity * (0.55 - j * 0.12) * (0.45 + level);
      c.strokeText(
        word.text,
        (shot.flip ? 1 : -1) * h * j * (0.047 + 0.101 * level),
        baseline + h * j * 0.041,
      );
    }
  } else if (shot.finish === "halo") {
    c.strokeStyle = color;
    c.lineWidth = h * (0.031 + 0.019 * level);
    c.shadowColor = color;
    if (lead || level > 0.09)
      c.shadowBlur = Math.min(26, h * (0.115 + 0.1 * level));
    c.globalAlpha *= 0.69;
    c.strokeText(word.text, 0, baseline);
  }
  c.restore();
}
function textRun(c, layout, x, y, time, prefs, still, exit) {
  const { letters, size, scene, shot, title } = layout;
  const paper = scene === "letterpress",
    block = scene === "cutout";
  const f = vocalFrame(layout, time, still),
    dir = shot.flip ? 1 : -1;
  const power = still ? 0 : shot.power;
  const darkInk = layout.dark,
    lightInk = layout.light;
  const hue = paper ? darkInk : lightInk;
  const travel = (f.u - 0.5) * power;
  c.save();
  c.translate(x, y);
  c.textAlign = "center";
  c.textBaseline = "middle";
  if (prefs.particles && shot.font !== "light" && exit < 0.42)
    ghostType(c, layout, f, time, hue, still);
  const focus = scene === "noir" ? 0 : (0.085 + 0.09 * f.peak) * power;
  c.translate(
    -f.x * focus + dir * travel * size * 0.26,
    -f.y * focus + travel * size * 0.17,
  );
  const rotate =
    scene === "noir"
      ? 0
      : scene === "silk"
        ? -0.15 + travel * 0.26
        : scene === "clockwork"
          ? -0.093 * travel
          : shot.layout === "slope"
            ? dir * (0.165 - 0.09 * travel)
            : block
              ? dir * (0.12 - 0.11 * travel)
              : paper
                ? 0.019 * travel
                : dir * (0.057 - 0.1 * travel);
  c.rotate(rotate + (block ? dir * f.impact * 0.026 * power : 0));
  const zoom = 1 + power * (f.impact * 0.018 + f.peak * 0.05) + travel * 0.06;
  c.scale(zoom, zoom);
  const poses = letters.map((g, i) => pose(g, i, layout, f, time, exit, still));
  if (scene === "lumen" && letters.length > 1 && !still) {
    c.save();
    c.strokeStyle = hue + "57";
    c.lineWidth = 1.6;
    c.beginPath();
    poses.forEach((p, i) => {
      const py = p.y + letters[i].h * 0.74;
      if (
        !i ||
        p.alpha < 0.33 ||
        poses[i - 1].alpha < 0.33 ||
        letters[i - 1].row !== letters[i].row
      )
        c.moveTo(p.x, py);
      else c.lineTo(p.x, py);
    });
    c.stroke();
    poses.forEach((p, i) => {
      const py = p.y + letters[i].h * 0.74;
      if (p.alpha < 0.33) return;
      c.fillStyle = i <= f.hot ? hue : "#d8e7ff77";
      c.beginPath();
      c.arc(p.x, py, 2 + p.hit * 5, 0, pi * 2);
      c.fill();
    });
    c.restore();
  }
  for (let i = 0; i < letters.length; i++) {
    const g = letters[i],
      { word, accent, w, h, font, row } = g,
      p = poses[i];
    if (!word.text.trim() || p.alpha < 0.01) continue;
    const prog =
      title || !prefs.karaoke
        ? 0
        : sat((time - word.start) / Math.max(0.06, word.duration));
    c.save();
    c.globalAlpha *= p.alpha;
    c.translate(p.x, p.y);
    c.rotate(p.angle);
    c.transform(p.sx, 0, p.skew, p.sy, 0, 0);
    c.font = font;
    const reverse = block && (shot.motion === "punch" ? g.lead : row % 2 === 1);
    const mark =
      scene === "silk" ? "#8d2354" : paper || reverse ? darkInk : lightInk;
    const base =
      scene === "silk"
        ? "#252036"
        : paper
          ? g.lead
            ? darkInk
            : "#0e292c"
          : reverse
            ? "#171728"
            : "#fffaf0";
    if (block) {
      const punched = shot.motion === "punch",
        cw = w + (punched ? 0.015 : 0.14) * size;
      c.fillStyle =
        g.lead && punched ? "#ff502b" : reverse ? "#fff4d9" : "#121225";
      c.fillRect(-cw * 0.5 + 6, -h * 0.585 + 8, cw, 1.17 * h);
      c.fillStyle = reverse ? "#fff8df" : "#121225";
      c.fillRect(-cw * 0.5, -h * 0.585, cw, 1.17 * h);
      if (accent) {
        c.fillStyle = "#fb4b28";
        c.fillRect(-cw * 0.5, h * 0.54, cw, 0.049 * h);
      }
    } else if (!paper && shot.font !== "light" && p.hit > 0.03) {
      c.shadowColor = mark;
      c.shadowBlur = 9 + 26 * p.hit;
    }
    if (p.mask < 1) {
      c.beginPath();
      if (shot.entry === "trace" || shot.motion === "ink")
        c.rect(-w, -h * 0.82, w * 2, 1.64 * h * p.mask);
      else c.rect(-w * 0.78, -h * 0.86, w * 1.56 * p.mask, 1.72 * h);
      c.clip();
    }
    const baseline = h * 0.046;
    decorateGlyph(c, g, p, shot, base, mark, baseline, paper, still);
    if (shot.motion === "trail" && !still && p.hit > 0.012) {
      c.save();
      const level = c.globalAlpha;
      c.shadowBlur = 0;
      c.strokeStyle = mark;
      c.lineWidth = 1.8;
      for (let j = 1; j <= 4; j++) {
        c.globalAlpha = level * p.hit * (0.54 - j * 0.09);
        c.strokeText(
          word.text,
          -dir * j * h * (0.08 + 0.085 * p.hit),
          baseline + j * 0.017 * h,
        );
      }
      c.restore();
    }
    if (p.fracture > 0.025) {
      c.save();
      c.globalAlpha *= Math.min(0.86, p.fracture * 0.91);
      c.shadowBlur = 0;
      c.fillStyle = paper ? "#9f2a18" : block ? "#ff4125" : "#ff5193";
      c.fillText(word.text, -h * 0.19 * p.fracture, baseline);
      c.fillStyle = paper ? "#345c55" : "#56efff";
      c.fillText(word.text, h * 0.14 * p.fracture, baseline);
      c.restore();
    }
    if (!block && !paper && shot.font !== "light" && p.hit < 0.04) {
      c.strokeStyle = "#030e2e6b";
      c.lineWidth = 2.6;
      c.strokeText(word.text, 0, baseline);
    }
    if (prog > 0 && prog < 1) {
      const brush = layout.vertical
        ? c.createLinearGradient(0, -h * 0.53, 0, h * 0.56)
        : c.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
      brush.addColorStop(0, mark);
      brush.addColorStop(Math.max(0, prog - 0.055), mark);
      brush.addColorStop(prog, paper ? "#c63b22" : block ? mark : "#ffffff");
      brush.addColorStop(Math.min(1, prog + 0.055), base);
      brush.addColorStop(1, base);
      c.fillStyle = brush;
    } else c.fillStyle = prog >= 1 ? mark : base;
    if (shot.finish === "foil" && (accent || g.lead || p.hit > 0.1)) {
      const gold = c.createLinearGradient(
        -h * 0.36,
        -h * 0.59,
        h * 0.28,
        h * 0.56,
      );
      const shine = 0.5 + (still ? 0 : 0.31 * Math.sin(time * 3.35 - i * 0.74));
      const deep = paper || reverse ? "#7d351c" : "#e7a559";
      const light = paper || reverse ? "#cb7824" : "#fff2ac";
      gold.addColorStop(0, deep);
      gold.addColorStop(shine - 0.15, light);
      gold.addColorStop(shine, paper || reverse ? "#f3b951" : "#fffffa");
      gold.addColorStop(shine + 0.15, light);
      gold.addColorStop(1, deep);
      c.strokeStyle = paper || reverse ? "#6a3016" : "#512906";
      c.lineWidth = Math.max(1, h * 0.014);
      c.strokeText(word.text, 0, baseline);
      c.fillStyle = gold;
    }
    if (p.fracture > 0.09) {
      const section = (h * 1.44) / 5;
      for (let j = 0; j < 5; j++) {
        c.save();
        c.beginPath();
        c.rect(-w, -h * 0.72 + section * j, w * 2, section + 0.9);
        c.clip();
        c.fillText(
          word.text,
          h * (j % 2 ? -0.108 : 0.095) * p.fracture,
          baseline,
        );
        c.restore();
      }
    } else c.fillText(word.text, 0, baseline);
    c.shadowBlur = 0;
    if (prefs.particles && (!paper || accent) && (!block || accent))
      accentFlare(c, g, p.hit * power, mark, scene);
    c.restore();
  }
  c.restore();
}
export function paintWords(c, w, layout, track, time, prefs, still, exit = 0) {
  const { shot, scene, title, rows, lineHeight } = layout;
  const paper = scene === "letterpress",
    block = scene === "cutout";
  const y = paper ? (layout.vertical ? 377 : 354) : 407;
  const center = paper
    ? layout.vertical
      ? w * (shot.composition === "garden" ? 0.336 : 0.396)
      : w * 0.365
    : scene === "clockwork"
      ? w * 0.611
      : w / 2;
  c.save();
  if (paper) {
    c.strokeStyle = "#30271b75";
    c.lineWidth = 1;
    const offset = still ? 0 : Math.sin(time * 0.31) * 14;
    for (let j = 0; j < 2; j++) {
      const x = j ? w * 0.933 : w * 0.067;
      c.beginPath();
      c.moveTo(x, 159 + offset);
      c.lineTo(x, 534 + offset);
      c.stroke();
      c.fillStyle = "#a43622";
      c.fillRect(x - 3, 170 + offset, 6, 6);
    }
  }
  textRun(c, layout, center, y, time, prefs, still, exit);
  const sub = title
    ? shot.intro || block || shot.variant % 2 === 0
      ? track.artist
      : ""
    : prefs.translation
      ? shot.translation
      : "";
  const subtitleY = Math.min(
    713,
    layout.vertical
      ? 680
      : y +
          Math.max(
            165,
            (lineHeight * rows.length) / 2 +
              (scene === "lumen" || block ? 98 : 77),
          ),
  );
  if (sub) {
    c.save();
    if (block) {
      c.font = "500 28px " + sans;
      const sw = Math.min(w * 0.72, c.measureText(sub).width + 50);
      c.fillStyle = "#fff7e7";
      c.fillRect(w / 2 - sw / 2, subtitleY - 24, sw, 48);
    }
    c.shadowBlur = block ? 0 : 8;
    c.shadowColor = paper ? "#ffeecf" : "#030920";
    fitLabel(
      c,
      sub,
      center,
      subtitleY,
      w * (paper ? 0.55 : 0.69),
      block ? 27 : 31,
      paper ? "#1c3839" : block ? "#151524" : "#ffe5b7",
      title ? sans : serif,
    );
    c.restore();
  }
  c.restore();
}
