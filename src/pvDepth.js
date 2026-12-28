const { cos, sin, PI } = Math,
  tau = PI * 2;
function field(c, w, random, palette) {
  const g = c.createRadialGradient(w * 0.5, 410, 0, w * 0.5, 428, w * 0.68);
  g.addColorStop(
    0,
    palette === "pine" ? "#0d4744" : palette === "wine" ? "#4d1b42" : "#192445",
  );
  g.addColorStop(1, "#030613");
  c.fillStyle = g;
  c.fillRect(0, 0, w, 900);
  for (let i = 0; i < 880; i++) {
    c.fillStyle = i % 3 ? "#fff9db63" : "#53def986";
    c.fillRect(w * random(), 900 * random(), random() * 2.2, 1.6);
  }
}
function tunnel(c, w, t) {
  c.save();
  c.translate(w * 0.5 + cos(t * 0.53) * w * 0.12, 412 + sin(t * 0.71) * 96);
  for (let i = 0; i < 26; i++) {
    const u = (i / 26 + t * 0.134) % 1;
    const size = 41 / (1.034 - u);
    c.save();
    c.rotate(0.52 * u + sin(t * 0.31 + u * 4.7) * 0.58);
    c.globalAlpha = Math.min(1, u * 1.68) * Math.min(1, (1 - u) * 16);
    c.lineWidth = 1 + size * 0.012;
    c.strokeStyle = i % 5 ? (i % 2 ? "#5491f1" : "#699cff") : "#ffb57c";
    c.beginPath();
    for (let j = 0; j <= 8; j++)
      c.lineTo(size * cos((j * PI) / 4) * 1.61, size * sin((j * PI) / 4));
    c.stroke();
    c.restore();
  }
  c.restore();
}
function waves(c, w, t) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let side = 0; side < 2; side++) {
    for (let j = 0; j < 46; j++) {
      c.beginPath();
      c.globalAlpha = 0.2 + 0.18 * cos(j * 0.21 + t * 0.65);
      c.strokeStyle = side ? "#d7846b" : "#4dd7cf";
      c.lineWidth = 1.1 + j * 0.009;
      for (let i = 0; i <= 84; i++) {
        const u = i / 84,
          v = j / 46;
        const y =
          sin(u * 7.4 + v * 2.91 + t * 0.94) * 96 +
          cos(u * 13 + v * 3 - t * 0.52) * 34;
        c.lineTo(w * u, side ? 649 + y + v * 119 : 198 - y - v * 113);
      }
      c.stroke();
    }
  }
  c.restore();
}
function prisms(c, w, t) {
  for (let i = 0; i < 18; i++) {
    const u = (i * 0.617 + t * (0.013 + (i % 3) * 0.007)) % 1;
    const x = (w + 400) * u - 200,
      y = 451 + sin(i * 3.74 + t * 0.22) * 402;
    const n = 43 + (i % 5) * 36;
    c.save();
    c.translate(x, y);
    c.rotate(i * 0.57 + t * 0.17);
    c.globalAlpha = (0.25 + (0.42 * Math.abs(y - 451)) / 451) * sin(u * PI);
    c.scale(0.65 + 0.35 * cos(t * 0.62 + i), 1);
    const g = c.createLinearGradient(-n, 0, n, n);
    g.addColorStop(0, "#78fdff");
    g.addColorStop(0.27, "#b98aff5c");
    g.addColorStop(0.65, "#8065d591");
    g.addColorStop(1, "#fdadca");
    c.fillStyle = g;
    c.strokeStyle = "#9deeffcf";
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(0, -n);
    c.lineTo(n * 0.61, n * 0.62);
    c.lineTo(-n * 0.66, n);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = "#c2f7ff68";
    c.beginPath();
    c.moveTo(0, -n);
    c.lineTo(n * 0.61, n * 0.62);
    c.lineTo(-n * 0.07, n * 0.24);
    c.closePath();
    c.fill();
    c.restore();
  }
}
function gallery(c, w, t, cover) {
  const iw = cover?.naturalWidth,
    ih = cover?.naturalHeight;
  c.save();
  c.translate(w / 2, 421);
  c.rotate(-0.113);
  for (let j = 0; j < 12; j++) {
    const u = (j / 12 + t * 0.034) % 1;
    const z = 0.19 + 0.89 * u * u,
      side = j % 2 ? 1 : -1;
    const x = side * (w * 0.15 + w * 0.51 * u),
      y = Math.sin(j * 4.98 + t * 0.41) * 321;
    c.save();
    c.translate(x, y);
    c.rotate(0.16 * sin(t * 0.38 + j));
    c.scale(z, z);
    c.transform(1, side * 0.23, 0, 1, 0, 0);
    c.globalAlpha = sin(u * PI) * 0.84;
    c.fillStyle = "#fff4d7";
    c.fillRect(-172, -172, 344, 377);
    if (iw && ih) {
      const crop = Math.min(iw, ih) * (1 - (j % 4) * 0.14);
      c.drawImage(
        cover,
        (iw - crop) * ((j * 0.74) % 1),
        (ih - crop) * ((j * 0.31) % 1),
        crop,
        crop,
        -160,
        -160,
        320,
        320,
      );
    } else {
      c.fillStyle = "#203d53";
      c.fillRect(-160, -160, 320, 320);
      c.fillStyle = "#74ccdc";
      c.beginPath();
      c.arc(0, 0, 115, 0, tau);
      c.fill();
    }
    c.restore();
  }
  c.restore();
  const g = c.createRadialGradient(w * 0.5, 417, 0, w * 0.5, 417, w * 0.5);
  g.addColorStop(0, "#050a1ae0");
  g.addColorStop(1, "#050a1a00");
  c.fillStyle = g;
  c.fillRect(0, 0, w, 900);
}
export const depths = {
  gallery: field,
  tunnel: field,
  ripple: field,
  prismfield: field,
};
export function depthMotion(c, w, name, t, art) {
  if (name === "gallery") gallery(c, w, t, art);
  if (name === "tunnel") tunnel(c, w, t);
  if (name === "ripple") waves(c, w, t);
  if (name === "prismfield") prisms(c, w, t);
}
