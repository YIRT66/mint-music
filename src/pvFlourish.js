import { soften, crossing } from "./pvJourney.mjs";
const tau = Math.PI * 2;
const { sin, cos } = Math;
// 两句之间走同一条三次曲线，亮点、余辉和粒子依次沿着它抵达下一句。
export function travelLight(c, a, b, t, paper) {
  const target = b.s.journey;
  const far = target.extent;
  const q = far
    ? crossing(a.s.journey.camera, target.camera, t, far).p
    : soften((t - b.s.time + 1.04) / 1.87);
  if (q <= 0 || q >= 1) return;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const rise = Math.abs(dy) > 140;
  const x0 = a.x + (rise ? 0 : Math.sign(dx) * a.layout.width * 0.45),
    y0 =
      a.y +
      (rise ? Math.sign(dy) * a.layout.height * 0.56 : a.layout.height * 0.63);
  const x3 = b.x - (rise ? 0 : Math.sign(dx) * b.layout.width * 0.44),
    y3 =
      b.y -
      (rise ? Math.sign(dy) * b.layout.height * 0.56 : -b.layout.height * 0.63);
  const bend = b.i % 2 ? 1 : -1;
  const x1 = rise ? x0 + bend * 49 : x0 + dx * 0.23,
    y1 = rise ? y0 + dy * 0.21 : y0 + bend * 126;
  const x2 = rise ? x3 - bend * 53 : x3 - dx * 0.2,
    y2 = rise ? y3 - dy * 0.19 : y3 + bend * 91;
  function at(u) {
    const v = 1 - u;
    return [
      x0 * v ** 3 + 3 * x1 * v * v * u + 3 * x2 * v * u * u + x3 * u ** 3,
      y0 * v ** 3 + 3 * y1 * v * v * u + 3 * y2 * v * u * u + y3 * u ** 3,
    ];
  }
  c.save();
  c.globalAlpha *= sin(q * Math.PI);
  const color = paper ? "#a53526" : "#ffdc81";
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 1.35;
  c.beginPath();
  c.moveTo(x0, y0);
  c.bezierCurveTo(x1, y1, x2, y2, x3, y3);
  c.stroke();
  const opacity = c.globalAlpha;
  if (far) {
    // 在世界坐标内画出带透视方向的中继光带，给长距离飞移提供尺度参照。
    const radius = Math.hypot(dx, dy);
    c.save();
    c.translate(x0, y0);
    c.rotate(Math.atan2(y3 - y0, x3 - x0));
    for (let k = 0; k < 42; k++) {
      const f = (k * 0.618034) % 1;
      const strength = Math.max(0, 1 - Math.abs(f - q) * 2.3);
      const offset = (k % 2 ? 1 : -1) * (95 + ((k * 393) % 460));
      c.globalAlpha = opacity * (0.11 + strength * 0.76);
      c.fillRect(
        f * radius,
        offset,
        (11 + strength * radius * 0.077) * (k % 4 === 0 ? 1 : 0.42),
        k % 5 === 0 ? 4 : 1.6,
      );
    }
    c.restore();
    for (let i = 1; i < 12; i++) {
      const [x, y] = at(i / 12),
        bright = Math.max(0, 1 - Math.abs(q - i / 12) * 4);
      c.globalAlpha = opacity * (0.25 + 0.73 * bright);
      c.lineWidth = 1.75;
      c.beginPath();
      c.arc(x, y, 4 + bright * 23, 0, tau);
      c.stroke();
    }
    c.globalAlpha = opacity;
  }
  for (let i = 0; i < 23; i++) {
    const u = q - i * 0.016;
    if (u < 0) break;
    const [x, y] = at(u);
    c.globalAlpha = opacity * (1 - i / 23) ** 2;
    c.beginPath();
    c.arc(x, y, i ? 3.4 : 6, 0, tau);
    c.fill();
    if (i % 2 === 0)
      c.fillRect(x + sin(2.4 * i) * i * 2.6, y + cos(i) * i * 1.6, 4, 4);
  }
  const [x, y] = at(q);
  c.globalAlpha = opacity;
  c.translate(x, y);
  c.rotate(q * 2);
  if (far) c.scale(2, 2);
  c.shadowColor = color;
  c.shadowBlur = 13;
  for (let i = 0; i < 2; i++) {
    c.rotate(Math.PI / 2);
    c.beginPath();
    c.moveTo(-33, 0);
    c.lineTo(0, -3);
    c.lineTo(33, 0);
    c.lineTo(0, 3);
    c.fill();
  }
  c.restore();
}
export function accentBurst(c, g, t, ink, variant) {
  const p = (t - g.word.start + 0.07) / 0.87;
  if (p < 0 || p >= 1) return;
  c.save();
  c.translate(g.x, g.y);
  c.globalAlpha *= 0.94 * sin(Math.PI * Math.sqrt(p));
  c.strokeStyle = ink;
  c.fillStyle = ink;
  c.lineWidth = 2.6 - 1.75 * p;
  const r = g.h * (0.45 + 0.61 * (1 - (1 - p) ** 3));
  if (variant % 3 === 1) {
    for (let i = 0; i < 3; i++) {
      c.rotate(Math.PI * 0.67);
      c.beginPath();
      c.arc(0, 0, r + i * 9, p, p + 1.56);
      c.stroke();
    }
  } else if (variant % 3 === 2) {
    c.rotate(0.38 * p);
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI * 0.5);
      c.strokeRect(-r * 0.57, -r * 0.57, r * 1.14, r * 1.14);
      c.rotate(0.07);
    }
  } else {
    for (let i = 0; i < 18; i++) {
      c.rotate(tau / 18);
      c.fillRect(r, -1.6, g.h * (i % 3 ? 0.086 : 0.27) * (1 - p), 3.2);
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + p * 0.27,
      d = r * (1 + 0.53 * sin(i + 0.2) * p);
    c.beginPath();
    c.arc(d * cos(a), d * sin(a), 1.4 + (3 * (i % 3)) / 2, 0, tau);
    c.fill();
  }
  c.restore();
}
