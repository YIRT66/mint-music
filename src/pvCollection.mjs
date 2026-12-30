import { paintFrame } from "./pvFrames.js";
import { effects } from "./pvEffects.mjs";
import { fireworksAt } from "./pvScenery.js";
import { photographs, isPhoto } from "./pvCinema.mjs";
export const artworks = [
  ...photographs,
  ["stars", "星月夜", "Starry Night"],
  ["wave", "神奈川冲浪", "Great Wave"],
  ["dawn", "日出印象", "Sunrise"],
  ["lilies", "睡莲", "Water Lilies"],
  ["blossom", "杏花", "Almond Blossom"],
  ["earth", "蓝色星球", "Blue Marble"],
  ["galaxy", "银河中心", "Galactic Center"],
  ["crab", "蟹状星云", "Crab Nebula"],
];
export const faces = [
  [
    "smiley",
    "得意黑",
    "Smiley Sans",
    "Mint Display",
    "SmileySans-Oblique.ttf.woff2",
  ],
  ["brush", "马善政", "Ma Shan Zheng", "Mint Brush", "MaShanZheng-Regular.ttf"],
  ["xiao", "站酷小薇", "XiaoWei", "Mint Xiao", "ZCOOLXiaoWei-Regular.ttf"],
  ["hand", "龙藏体", "Long Cang", "Mint Hand", "LongCang-Regular.ttf"],
  ["happy", "站酷快乐", "KuaiLe", "Mint Happy", "ZCOOLKuaiLe-Regular.ttf"],
];
export const layouts = [
  ["auto", "自动", "Auto"],
  ["slope", "斜行", "Slope"],
  ["columns", "竖排", "Vertical"],
  ["duet", "对句", "Couplet"],
  ["wide", "横排", "Wide"],
];
export const cuts = [
  "auto",
  ...effects.find(([id]) => id === "transition")[3].map(([key]) => key),
];
const images = new Map(),
  fonts = new Map();
export function loadArtwork(id) {
  if (!artworks.some(([key]) => key === id)) return null;
  if (!images.has(id)) {
    if (images.size >= 9) images.delete(images.keys().next().value);
    const img = new Image();
    img.decoding = "async";
    img.src = "/stage-art/" + id + ".jpg";
    const asset = { img, ready: false };
    asset.promise = img
      .decode()
      .then(() => (asset.ready = true))
      .catch(() => {
        images.delete(id);
        return false;
      });
    images.set(id, asset);
  }
  const asset = images.get(id);
  if (images.size >= 7) {
    images.delete(id);
    images.set(id, asset);
  }
  return asset;
}
export function loadFace(id) {
  if (import.meta.env?.MODE === "web") return Promise.resolve(false);
  const item = faces.find((f) => f[0] === id);
  if (!item) return Promise.resolve(false);
  if (!fonts.has(id)) {
    const face = new FontFace(item[3], 'url("/fonts/' + item[4] + '")', {
      weight: "400",
    });
    fonts.set(
      id,
      face
        .load()
        .then((font) => {
          document.fonts.add(font);
          return true;
        })
        .catch(() => {
          fonts.delete(id);
          return false;
        }),
    );
  }
  return fonts.get(id);
}
export function defaultFace(shot) {
  return shot.font && shot.font !== "auto"
    ? shot.font
    : shot.scene === "kinetic"
      ? "tracking"
      : ["clockwork", "noir", "mesh", "silk"].includes(shot.scene)
        ? "light"
        : shot.scene === "letterpress"
          ? shot.motion === "ink"
            ? "brush"
            : "xiao"
          : shot.scene === "festival"
            ? "xiao"
            : "smiley";
}
export function dress(shots, art, font, layout) {
  return shots.map((shot) => ({
    ...shot,
    background: art && art !== "auto" ? art : shot.background || "stage",
    font: font && font !== "auto" ? font : defaultFace(shot),
    layout: layout && layout !== "auto" ? layout : shot.layout || "auto",
  }));
}
export function paintCollection(c, w, shot, t, particles, cover, still) {
  const asset = loadArtwork(shot.background);
  if (!asset?.ready) return false;
  const img = asset.img;
  const paper = shot.scene === "letterpress",
    block = shot.scene === "cutout",
    space = ["earth", "galaxy", "crab"].includes(shot.background);
  const sx =
    Math.max(w / img.naturalWidth, 900 / img.naturalHeight) *
    (1.11 + 0.07 * Math.sin(t * 0.37));
  const dw = img.naturalWidth * sx,
    dh = img.naturalHeight * sx;
  c.save();
  c.drawImage(
    img,
    (w - dw) * (0.5 + 0.35 * Math.sin(t * 0.23)),
    (900 - dh) * (0.5 + 0.29 * Math.cos(t * 0.32)),
    dw,
    dh,
  );
  paintFrame(c, w, shot, t, img, cover, still);
  const shade = c.createLinearGradient(0, 0, w, 330);
  if (shot.composition === "garden") {
    shade.addColorStop(0, paper ? "#fff5df5c" : "#09162778");
    shade.addColorStop(0.74, "#ffffff00");
  } else if (shot.composition === "orbitarium" && !paper) {
    shade.addColorStop(0, "#070b1d15");
    shade.addColorStop(0.52, "#15214528");
    shade.addColorStop(1, "#17254e15");
  } else if (paper) {
    shade.addColorStop(0, "#fff4dcf2");
    shade.addColorStop(0.5, "#f8eedebc");
    shade.addColorStop(1, "#f5dec822");
  } else {
    shade.addColorStop(0, space ? "#050a1e4d" : "#07102699");
    shade.addColorStop(0.56, block ? "#180e2926" : "#040c20a3");
    shade.addColorStop(1, "#05091635");
  }
  c.fillStyle = shade;
  c.fillRect(0, 0, w, 900);
  const vignette = c.createLinearGradient(0, 0, 0, 900);
  vignette.addColorStop(0, "#02061960");
  vignette.addColorStop(0.2, "#06071700");
  vignette.addColorStop(0.73, "#04091e00");
  vignette.addColorStop(1, "#07091487");
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, 900);
  if (particles && !isPhoto(shot.background)) {
    if (shot.scene === "festival") fireworksAt(c, w, t, shot.seed, shot);
    c.globalCompositeOperation = paper ? "source-over" : "lighter";
    if (shot.background === "blossom" || shot.background === "lilies") {
      for (let j = 0; j < 46; j++) {
        const age = (t * (0.029 + (j % 6) * 0.007) + j * 0.0764) % 1;
        const x =
            w * ((0.619 * j + 0.16 * age) % 1) + Math.sin(t * 0.87 + j) * 48,
          y = age * 1010 - 65;
        c.save();
        c.translate(x, y);
        c.rotate(j + age * 10);
        c.scale(
          0.42 + (j % 7) * 0.13,
          0.48 + 0.52 * Math.abs(Math.cos(j + t * 1.1)),
        );
        c.globalAlpha = 0.78;
        c.fillStyle = j % 3 ? "#fff4de" : "#e79c8c";
        c.beginPath();
        c.moveTo(0, -13);
        c.bezierCurveTo(16, -7, 9, 9, 0, 13);
        c.bezierCurveTo(-4, 6, -14, 0, 0, -13);
        c.fill();
        c.restore();
      }
    }
    if (shot.background === "stars" || space) {
      const pulse = shot.words
        ? Math.exp(-Math.abs(t - shot.words[shot.hero].start) * 4)
        : 0;
      for (let j = 0; j < 33; j++) {
        const age = (t * 0.086 + j * 0.317) % 1,
          angle = j * 2.394 + t * 0.039;
        const r = age * age * w * 0.88;
        const x = w * 0.52 + Math.cos(angle) * r,
          y = 416 + Math.sin(angle) * r * 0.66;
        if (x < 0 || y < 0 || x > w || y > 900) continue;
        const s = (2.3 + (5.9 * (j % 4)) / 3) * (1 + pulse);
        c.save();
        c.translate(x, y);
        c.globalAlpha =
          Math.sin(age * Math.PI) * (0.53 + 0.39 * Math.sin(t * 2 + j));
        c.fillStyle = j % 2 ? "#d1ebff" : "#ffe5a2";
        c.beginPath();
        c.moveTo(0, -s * 1.42);
        c.lineTo(s * 0.17, -s * 0.19);
        c.lineTo(s, 0);
        c.lineTo(s * 0.17, s * 0.18);
        c.lineTo(0, s * 1.42);
        c.lineTo(-s * 0.17, s * 0.18);
        c.lineTo(-s, 0);
        c.lineTo(-s * 0.17, -s * 0.19);
        c.closePath();
        c.fill();
        if (space && pulse > 0.02) {
          c.rotate(angle);
          c.fillRect(0, -0.56, s * age * pulse * 4, 1.12);
        }
        c.restore();
      }
    }
    for (let i = 0; i < 65; i++) {
      const a = t * (0.021 + 0.002 * (i % 9)) + i * 0.645;
      const px =
        w * (((i * 0.827 + t * 0.012) % 1.1) - 0.05) +
        23 * Math.sin(a * 6.28 + i);
      const py = 930 - 960 * (a % 1),
        r = 1 + (i % 8) ** 2 * 0.085;
      c.globalAlpha = (0.55 + 0.45 * Math.sin(i + t * 1.5)) * 0.64;
      c.fillStyle = paper
        ? "#b14226"
        : i % 4
          ? "#fff1ca"
          : shot.accent || "#b8faff";
      c.beginPath();
      c.ellipse(px, py, space ? r * 0.53 : r, r * 0.41, a * 13, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
  return true;
}
