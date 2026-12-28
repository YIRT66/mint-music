import { travelLight, accentBurst } from "./pvFlourish.js";
import { flight, soften, readingFocus, projectPages } from "./pvJourney.mjs";
import { kineticEdges } from "./pvEffects.mjs";
const { PI, sin, cos } = Math;
function orbit(c, g, t, amount, ink) {
  c.save();
  c.translate(g.x, g.y);
  const r = g.h * (0.74 + 0.12 * amount);
  c.strokeStyle = ink;
  c.fillStyle = ink;
  c.lineWidth = 1.55;
  c.globalAlpha *= 0.23 + 0.36 * amount;
  for (let j = 0; j < 3; j++) {
    const a = t * (j % 2 ? -0.41 : 0.38) + j * 2.2;
    c.beginPath();
    c.arc(0, 0, r + j * 16, a, a + 3 + j * 0.63);
    c.stroke();
    c.beginPath();
    c.arc(
      (r + j * 16) * cos(a),
      (r + j * 16) * sin(a),
      3 + amount * 3,
      0,
      2 * PI,
    );
    c.fill();
  }
  c.restore();
}
function guides(c, layout, time, amount, ink) {
  const { shot, journey } = layout;
  const { ox, oy, body, scale, width, height } = journey;
  const g = body[shot.hero] || body[0];
  c.save();
  c.translate(ox, oy);
  c.globalAlpha *= amount;
  const x = width / (2 * scale) + 30,
    y = height / (2 * scale) + 36;
  c.strokeStyle = ink;
  c.lineWidth = 1.3;
  c.globalAlpha *= 0.33;
  switch (shot.journey.step % 5) {
    case 0:
      c.fillStyle = "#31404b55";
      c.beginPath();
      c.arc(g.x - ox, g.y - oy, g.h * 1.43, 0, PI * 2);
      c.fill();
      for (let i = -7; i <= 7; i++) {
        const h = (1 + cos(i * 0.27 + time * 0.4)) * g.h * 0.65;
        c.fillStyle = "#b6cde638";
        c.fillRect(g.x - ox + i * 38, -h, 1.3, h * 2);
      }
      break;
    case 1:
    case 3:
      for (let i = 0; i < 4; i++) {
        c.save();
        c.scale(i % 2 ? -1 : 1, i > 1 ? -1 : 1);
        c.beginPath();
        c.moveTo(x - 85, y);
        c.lineTo(x, y);
        c.lineTo(x, y - 72);
        c.stroke();
        c.restore();
      }
      break;
    case 2:
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(-x, y + 11 * i);
        c.lineTo(-x * 0.28, y + 11 * i);
        c.lineTo(x * 0.15, y * 0.26 + i * 11);
        c.lineTo(x, y * 0.26 + i * 11);
        c.stroke();
      }
      break;
    default:
      c.rotate(0.14 * sin(time * 0.61));
      c.strokeRect(-x - 12, -y - 12, 2 * x + 24, 2 * y + 24);
  }
  c.restore();
}
function phrase(c, layout, t, prefs, opacity, relative, active) {
  const { shot, journey } = layout;
  const { body, ox, oy, scale } = journey;
  const paper = shot.scene === "letterpress" || shot.scene === "silk";
  const poster = shot.scene === "cutout";
  const kinetic = shot.scene === "kinetic";
  const ink = paper ? "#923620" : kinetic ? "#ffe096" : layout.light;
  const base = paper ? "#202935" : kinetic ? "#f9ecff" : "#fffaf1";
  const power = Math.min(1.22, shot.power) * (shot.journey.fast ? 0.33 : 0.72);
  c.save();
  c.globalAlpha *= opacity;
  // 只压暗（或提亮）字框附近，保留画面边缘和远景的原色。
  if (!kinetic && !poster && opacity > 0.04) {
    c.save();
    c.scale(
      Math.max(210, journey.width * 0.88),
      Math.max(146, journey.height * 0.98),
    );
    const shade = c.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    const warm = paper ? "255,246,222" : "12,15,37";
    const strength = paper
      ? 0.8
      : ["coast", "rail", "festival", "gallery"].includes(shot.scene)
        ? 0.52
        : 0.32;
    shade.addColorStop(0, "rgba(" + warm + "," + strength + ")");
    shade.addColorStop(0.5, "rgba(" + warm + "," + strength * 0.84 + ")");
    shade.addColorStop(1, "rgba(" + warm + ",0)");
    c.fillStyle = shade;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  c.rotate(shot.journey.tilt);
  c.scale(scale, scale);
  c.translate(-ox, -oy);
  if (
    prefs.particles &&
    active > 0.025 &&
    !shot.journey.fixed &&
    kinetic &&
    shot.journey.hash % 3 !== 0
  )
    guides(c, layout, t, active, ink);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  const alpha = c.globalAlpha;
  for (let i = 0; i < body.length; i++) {
    const g = body[i],
      word = g.word.text;
    if (!word.trim()) continue;
    const age = t - g.word.start;
    const timeIn = Math.min(0.47, Math.max(0.23, g.word.duration * 1.03));
    const intro = soften((age + timeIn * 0.91) / timeIn);
    const hit =
      soften((age + 0.18) / 0.26) * Math.exp(-Math.max(0, age - 0.068) * 4.1);
    const read = soften((age + 0.29) / 0.39);
    const progress = relative < 0 ? 1 : read;
    if (intro < 1) {
      // 下一句先留下轮廓，再逐字点亮，避免镜头转向无字的区域。
      c.save();
      c.globalAlpha =
        alpha *
        (1 - intro) *
        (kinetic && !shot.journey.fixed && !shot.journey.camera.shared
          ? 0.22 + 0.43 * soften((age + 1.08) / 0.76)
          : 0.68);
      c.font = g.font;
      c.fillStyle = paper ? "#48251c" : "#f2f6ff";
      if (!kinetic) {
        c.lineWidth = g.h * 0.04;
        c.strokeStyle = paper ? "#fff3d9b3" : "#0b0e248c";
        c.strokeText(word, g.x, g.y + g.h * 0.044);
      }
      c.fillText(word, g.x, g.y + g.h * 0.044);
      c.restore();
    }
    if (intro < 0.002) continue;
    const release = soften((t - shot.end - 0.52) / 1.16);
    const p = kineticEdges(shot, g, i, body, intro, release * 0.35, g.h);
    const h = g.h;
    let lift = 0,
      twist = 0,
      shear = 0,
      stretch = 0;
    const k = i / Math.max(1, body.length - 1) - 0.5;
    switch (shot.motion) {
      case "arc":
        lift = cos(k * PI) * -0.094;
        break;
      case "orbit":
        twist = 0.056 * sin(2 * t + i);
        lift = 0.068 * cos(2 * t + i);
        break;
      case "wave":
        lift = 0.097 * sin(2.7 * t - 0.77 * i);
        break;
      case "prism":
        shear = 0.13 * hit;
        break;
      case "ink":
        lift = -0.032 * hit;
        break;
      case "fold":
        shear = (i % 2 ? 1 : -1) * 0.18 * hit;
        break;
      case "punch":
        stretch = 0.097 * hit;
        break;
      case "split":
        lift = (i % 2 ? -0.094 : 0.094) * hit;
        break;
      case "float":
        lift = 0.126 * cos(t * 1.65 + i * 0.76);
        twist = lift * 0.57;
        break;
      case "reel":
        stretch = -0.15 * (1 - intro);
        lift = (1 - intro) * 0.25;
        break;
      case "fan":
        twist = k * 0.39;
        break;
      case "trail":
        shear = -0.083 * hit;
        break;
    }
    c.save();
    c.globalAlpha = alpha * intro * (0.78 + 0.22 * progress) * p.alpha;
    c.font = g.font;
    if (
      prefs.particles &&
      i === shot.hero &&
      active > 0.05 &&
      (kinetic || shot.chorus || shot.journey.hash % 4 === 0)
    )
      accentBurst(c, g, t, ink, shot.journey.step);
    if (
      g.big &&
      prefs.particles &&
      active > 0.05 &&
      kinetic &&
      shot.journey.hash % 3 === 0
    )
      orbit(c, g, t, hit, ink);
    c.translate(
      g.x + p.x * h * 0.21 * power,
      g.y + (lift - hit * 0.045 + p.y * 0.23) * h * power,
    );
    c.rotate((twist + p.r * 0.36) * power);
    const z = 1 + hit * power * (g.big ? 0.056 : 0.035);
    c.transform(
      z * (1 + (p.sx - 1) * power * 0.51),
      0,
      (shear + p.shear * 0.26) * power,
      z * (1 + stretch * power + (p.sy - 1) * power * 0.47),
      0,
      0,
    );
    if (p.mask < 1) {
      c.beginPath();
      c.rect(-g.w, -h * 0.77, g.w * 2, h * 1.54 * p.mask);
      c.clip();
    }
    if (poster) {
      c.fillStyle = g.big ? "#ffecca" : "#11142a";
      c.fillRect(-g.w * 0.53, -h * 0.59, g.w * 1.06, 1.18 * h);
    }
    if (!kinetic || shot.manualInk)
      prefs.decorate(c, g, { hit }, shot, base, ink, h * 0.044, paper, false);
    if ((p.fracture > 0.04 || shot.motion === "prism") && active > 0.1) {
      const d = (p.fracture * 0.13 + hit * 0.038) * h;
      c.fillStyle = "#5ad9ffc0";
      c.fillText(word, -d, 0);
      c.fillStyle = "#ff477890";
      c.fillText(word, d, 0);
    }
    const color =
      poster && g.big
        ? "#ad2a23"
        : kinetic && g.big
          ? base
          : g.big || (prefs.karaoke && read > 0.52)
            ? ink
            : base;
    c.fillStyle = color;
    if (shot.finish === "foil" && g.big && (!kinetic || shot.manualInk)) {
      const grad = c.createLinearGradient(0, -h * 0.62, 0, h * 0.52);
      grad.addColorStop(0, paper ? "#833d16" : "#f6b966");
      grad.addColorStop(
        0.5 + 0.34 * sin(t * 2.1 + i),
        paper ? "#d5752c" : "#fff8cf",
      );
      grad.addColorStop(1, paper ? "#72220f" : "#e9b669");
      c.fillStyle = grad;
    }
    if (!paper && !poster && active > 0.15 && (g.big || hit > 0.15)) {
      c.shadowColor = kinetic ? "#eadbff99" : "#040921b0";
      c.shadowBlur = (g.big ? 19 : 7) + 8 * hit;
    }
    if (paper) {
      c.strokeStyle = "#fff5debd";
      c.lineWidth = h * 0.044;
      c.strokeText(word, 0, h * 0.044);
    }
    if (!paper && !poster && !kinetic) {
      c.strokeStyle = "#080b2377";
      c.lineWidth = h * 0.032;
      c.strokeText(word, 0, h * 0.044);
    }
    if (shot.motion === "trail" && hit > 0.065) {
      c.save();
      c.shadowBlur = 0;
      c.strokeStyle = ink;
      c.lineWidth = 1.8;
      for (let j = 1; j < 4; j++) {
        c.globalAlpha *= 0.56;
        c.strokeText(word, -j * h * 0.115 * hit, h * 0.044);
      }
      c.restore();
    }
    c.fillText(word, 0, h * 0.044);
    c.shadowBlur = 0;
    if (prefs.karaoke && age >= 0 && age < g.word.duration) {
      const fraction = soften(age / Math.max(0.01, g.word.duration));
      const u = (fraction - 0.5) * g.w;
      const glow = c.createLinearGradient(u - h * 0.31, 0, u + h * 0.31, 0);
      glow.addColorStop(0, "#fff5d900");
      glow.addColorStop(0.5, paper ? "#ce4231" : "#ffffff");
      glow.addColorStop(1, "#fff5db00");
      c.fillStyle = glow;
      c.fillText(word, 0, h * 0.044);
    }
    if (kinetic && prefs.particles && hit > 0.06 && !g.big) {
      c.fillStyle = ink;
      c.fillRect(-g.w * 0.38, h * 0.61, g.w * 0.76 * hit, 2.5);
    }
    if (kinetic && g.big) {
      c.strokeStyle = color;
      c.lineWidth = h * 0.02;
      c.strokeText(word, 0, h * 0.044);
    }
    c.restore();
  }
  c.restore();
}
export function paintJourney(c, w, shots, index, t, prefs, prepare) {
  const shot = shots[index];
  const view = flight(shots, index, t, prefs.cameraStrength);
  c.save();
  c.translate(w * 0.5, 418);
  // 小幅推近当前页，在句界之前回到相同焦段，横竖排都能平顺衔接。
  const phase = Math.max(0, Math.min(1, (t - shot.time) / shot.span));
  const attention =
    shot.journey.fast || shot.journey.camera.shared || shot.journey.fixed
      ? 0
      : soften(phase / 0.4) * soften((1 - phase) / 0.4);
  const focus = prepare(shot).journey;
  const kinetic = shot.scene === "kinetic";
  const gain =
    (kinetic
      ? Math.min(0.46, 0.17 + (0.7 - focus.width / w) * 0.6)
      : Math.min(0.18, Math.max(0.025, (w * 0.51 - focus.width) / w))) *
    attention *
    Math.min(1.3, prefs.cameraStrength / 100);
  c.scale(view.zoom * (1 + gain), view.zoom * (1 + gain));
  c.rotate(view.angle);
  const look = readingFocus(focus, t);
  const follow =
    attention *
    (kinetic ? 0.62 : 0.32) *
    Math.min(1, prefs.cameraStrength / 100);
  const margin = Math.max(
    0,
    (w * 0.435) / (view.zoom * (1 + gain)) - focus.width * 0.5,
  );
  const drift = margin > 0 ? margin * Math.tanh((look.x * follow) / margin) : 0;
  c.translate(-drift, -look.y * follow);
  const project = projectPages(shots, index, t, view, w);
  const list = [];
  for (
    let i = Math.max(0, index - 4);
    i <= Math.min(shots.length - 1, index + 4);
    i++
  ) {
    const s = shots[i],
      p = s.journey;
    if (!p || p.group !== shot.journey.group) continue;
    const plane = project(p);
    const { x, y } = plane;
    const distance = Math.hypot(x / w, y / 900) * view.zoom;
    const neighbor = i === index - 1 || i === index + 1;
    if (distance > 1.2 && !neighbor) continue;
    const active =
      soften((t - s.time + 0.32) / 0.55) *
      (1 - soften((t - s.end + 0.18) / 0.64));
    const presence = p.fixed
      ? 1
      : soften((t - s.time + Math.min(2.7, s.span + 1.1)) / 0.88) *
        (1 - soften((t - s.end - 1.4) / 2.4));
    const opacity =
      (0.64 + 0.36 * active) *
      presence *
      plane.alpha *
      (p.fixed ? 1 : 1 - 0.8 * soften((distance - 0.36) / 0.55));
    if (opacity > 0.002 || (neighbor && prefs.particles))
      list.push({
        s,
        i,
        x,
        y,
        plane,
        active,
        opacity,
        layout: prepare(s).journey,
      });
  }
  if (prefs.particles) {
    c.save();
    for (let j = 1; j < list.length; j++) {
      const a = list[j - 1],
        b = list[j];
      if (
        b.i === a.i + 1 &&
        !shot.journey.fixed &&
        (b.s.journey.move === "vista" ||
          (!b.s.journey.extent && b.s.journey.hash % 4 === 0))
      )
        travelLight(
          c,
          a,
          b,
          t,
          shot.scene === "silk" || shot.scene === "letterpress",
        );
    }
    c.restore();
  }
  if (shot.journey.fixed && prefs.particles && list.length > 1) {
    // 页边标尺只跟随正在唱的句子发光，纸面和字框不随换句平移。
    c.save();
    const x = -w * 0.413,
      first = list[0].y,
      last = list.at(-1).y;
    const paper = shot.scene === "silk" || shot.scene === "letterpress";
    c.fillStyle = paper ? "#762c22" : "#ffe5a6";
    const strength = c.globalAlpha;
    c.globalAlpha = 0.24 * strength;
    c.fillRect(x, first, 1.5, last - first);
    for (const row of list) {
      c.globalAlpha = strength * (0.27 + 0.73 * row.active);
      c.beginPath();
      c.arc(x, row.y, 4 + row.active * 3, 0, PI * 2);
      c.fill();
      const p = soften((t - row.s.time) / row.s.span);
      c.fillRect(x + 12, row.y - 1, 26 * p, 2);
    }
    c.restore();
  }
  list.sort((a, b) => a.opacity - b.opacity);
  for (const item of list) {
    if (item.opacity < 0.002) continue;
    c.save();
    c.translate(item.x, item.y);
    c.rotate(item.plane.turn);
    c.transform(item.plane.z, 0, item.plane.skew, item.plane.z, 0, 0);
    phrase(
      c,
      prepare(item.s),
      t,
      prefs,
      item.opacity,
      item.i - index,
      item.active,
    );
    c.restore();
  }
  c.restore();
  if (shot.translation && prefs.translation) {
    c.save();
    c.textAlign = "center";
    c.shadowColor = "#02071c";
    c.shadowBlur = 9;
    c.fillStyle = "#fff8dc";
    c.font = '400 28px "Microsoft YaHei",sans-serif';
    c.fillText(shot.translation, w * 0.5, 724, w * 0.7);
    c.restore();
  }
}
