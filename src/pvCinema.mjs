// 无人声段与整曲无歌词分别编排。摄影底图来自应用资源，无需在线下载。
import { photoLight } from "./pvPhotography.js";
export const photographs = [
  ["glacier", "冰川晨雾", "Glacier"],
  ["polar", "极光之上", "Aurora"],
  ["metropolis", "夜航", "Night flight"],
  ["valley", "山巅落日", "Last light"],
  ["tokyo", "东京灯火", "Tokyo"],
  ["surf", "太平洋岸", "Pacific"],
  ["mist", "林间雾气", "Mist"],
  ["starscape", "山野银河", "Night sky"],
  ["flare", "熔岩原野", "Lava field"],
];
export const isPhoto = (id) => photographs.some(([key]) => key === id);
const routes = {
  ember: [
    "metropolis",
    "flare",
    "valley",
    "tokyo",
    "starscape",
    "polar",
    "glacier",
  ],
  midnight: [
    "starscape",
    "polar",
    "metropolis",
    "glacier",
    "tokyo",
    "surf",
    "mist",
  ],
  coast: ["surf", "glacier", "mist", "valley", "starscape", "polar", "tokyo"],
  field: [
    "mist",
    "valley",
    "surf",
    "glacier",
    "starscape",
    "polar",
    "metropolis",
  ],
  city: [
    "tokyo",
    "metropolis",
    "polar",
    "starscape",
    "valley",
    "glacier",
    "flare",
  ],
};
const note =
  /^(?:纯音乐(?:，?请欣赏)?|纯音[乐樂]版|纯伴奏|伴奏|间奏|前奏|尾奏|纯音樂|純音樂(?:，?請欣賞)?|暂无歌词|暂无字幕|没有歌词|无歌词|此歌曲为没有填词的纯音乐，?请您欣赏|instrumental(?: version)?|no lyrics|music only|interlude|intro|outro|inst\.?|[♪♫♬…·.\s]+)$/i;
export function vocalLines(lines, track) {
  const compact = (s) =>
    String(s || "")
      .trim()
      .replace(/^[【（[(\s]+|[】）\])\s。！!]+$/gu, "")
      .trim();
  const real = lines.filter(
    (r) => !r.credit && compact(r.text) && !note.test(compact(r.text)),
  );
  if (
    real.length <= 2 &&
    real.every((r) =>
      [track.title, track.artist, track.title + " - " + track.artist].includes(
        r.text,
      ),
    )
  )
    return [];
  return real.length
    ? lines.map((r) =>
        !r.credit && note.test(compact(r.text)) ? { ...r, credit: true } : r,
      )
    : [];
}
export function colorFamily(art) {
  if (!art?.naturalWidth) return "";
  try {
    const c = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
    c.drawImage(art, 0, 0, 24, 24);
    const data = c.getImageData(0, 0, 24, 24).data;
    const score = { ember: 0, midnight: 0, coast: 0, field: 0, city: 0 };
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (sat < 24 || data[i + 3] < 128) continue;
      const group =
        r > g * 1.38 && r > b * 1.23
          ? "ember"
          : g > r && g > b
            ? "field"
            : b > r * 1.25
              ? g > b * 0.72
                ? "coast"
                : "midnight"
              : "city";
      score[group] += sat;
    }
    const [key, value] = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
    return value > 900 ? key : "";
  } catch {
    return "";
  }
}
export function filmFamily(track, seed, tint) {
  const text = track.title || "";
  if (/夜行|城市|灯火|都市|city|tokyo|neon|street/i.test(text)) return "city";
  if (/海|海岸|浪|岛屿|ocean|shore|sea\b/i.test(text)) return "coast";
  if (/火|燃烧|炎|rock|burn|flame|inferno/i.test(text)) return "ember";
  if (/星|极光|宇宙|夜空|star|aurora|space/i.test(text)) return "midnight";
  if (/山|雨|晨|晴|雾|森林|湖|forest|mist|rain/i.test(text)) return "field";
  return routes[tint] ? tint : Object.keys(routes)[seed % 5];
}
export function cinemaPlan(shots, track, style, auto, edition = 0, tint = "") {
  if (!shots.length || style === "classic") return shots;
  const instrumental = shots.every((s) => s.interlude);
  const family = filmFamily(track, shots[0].seed, tint);
  const sequence = routes[family];
  const images =
    style === "album" ? "album" : auto || style === "photo" ? "photo" : "scene";
  const result = [];
  let frame = 0;
  for (let i = 0; i < shots.length;) {
    const s = shots[i];
    if (!s.interlude) {
      result.push({ ...s, id: result.length });
      i++;
      continue;
    }
    let j = i + 1;
    while (shots[j]?.interlude) j++;
    const start = s.time,
      end = shots[j - 1].end;
    const duration = end - start;
    // 同一段落内只改变景别，保留约两秒的叠化，不重复标题和片头。
    const count =
      images === "album"
        ? 1
        : Math.max(1, Math.round(duration / (instrumental ? 15 : 12)));
    for (let k = 0; k < count; k++) {
      const a = start + (duration * k) / count,
        b = start + (duration * (k + 1)) / count;
      const base = shots[i + Math.floor(((j - i) * k) / count)];
      const photo = sequence[(frame + edition) % sequence.length];
      const cinema = {
        family,
        images,
        frame,
        full: instrumental,
        opening: a === 0,
        closing: b === shots.at(-1).end,
      };
      result.push({
        ...base,
        time: a,
        end: b,
        id: result.length,
        span: b - a,
        cinema,
        intro: a === 0,
        background: images === "scene" ? base.background : photo,
        composition: "plain",
        foreground: "none",
        lens: "lock",
      });
      frame++;
    }
    i = j;
  }
  return result;
}
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};
export function paintPhoto(c, w, img, s, now, still, level, amount, particles) {
  const { frame } = s.cinema;
  const age = still ? 0.48 : clamp((now - s.time) / (s.span + 1.8));
  const travel = (1 - Math.cos(Math.PI * age)) * 0.5;
  const moving = still ? 0 : Math.min(1.4, amount / 100);
  const shift = (travel - 0.5) * moving;
  if (img?.naturalWidth) {
    const z =
      1.025 + moving * (0.095 + (frame % 2 ? -1 : 1) * 0.108 * (travel - 0.5));
    const scale = Math.max(w / img.naturalWidth, 900 / img.naturalHeight) * z;
    const dw = img.naturalWidth * scale,
      dh = img.naturalHeight * scale;
    const x = (w - dw) * (0.5 + shift * (frame % 3 === 0 ? -0.52 : 0.44));
    const y = (900 - dh) * (0.5 + shift * (frame % 2 ? 0.27 : -0.29));
    c.drawImage(img, x, y, dw, dh);
    if (!still && particles && s.cinema.images === "photo")
      photoLight(c, img, s.background, x, y, dw, dh, now, level);
  } else {
    c.fillStyle = "#10151d";
    c.fillRect(0, 0, w, 900);
  }
  const shade = c.createLinearGradient(0, 0, 0, 900);
  shade.addColorStop(0, "#06091040");
  shade.addColorStop(0.36, "#07111c06");
  shade.addColorStop(0.72, "#0a0d182b");
  shade.addColorStop(1, "#03050de0");
  c.fillStyle = shade;
  c.fillRect(0, 0, w, 900);
  if (!still && level > 0.012) {
    c.save();
    c.globalCompositeOperation = "screen";
    c.globalAlpha *= level * 0.13;
    const wash = c.createRadialGradient(
      w * 0.7,
      350,
      5,
      w * 0.7,
      350,
      w * 0.63,
    );
    wash.addColorStop(0, s.cinema.family === "ember" ? "#ff7858" : "#d4e9ff");
    wash.addColorStop(1, "#a3dffc00");
    c.fillStyle = wash;
    c.fillRect(0, 0, w, 900);
    c.restore();
  }
}
function wrap(c, text, limit) {
  const rows = [];
  let line = "";
  for (const token of text.match(/[A-Za-z0-9'’.-]+|\s+|./gu) || []) {
    if (line && c.measureText(line + token).width > limit) {
      rows.push(line.trim());
      line = "";
    }
    line += token;
  }
  if (line.trim()) rows.push(line.trim());
  return rows;
}
export function cinemaTitle(c, w, s, track, t, still) {
  const { opening, closing, full } = s.cinema;
  if (!opening && !closing) return;
  const elapsed = t - s.time,
    remaining = s.end - t;
  const endCard = closing && !opening && full;
  if (!opening && !endCard) return;
  const duration = Math.min(7.5, s.span);
  const visibility = still
    ? 1
    : endCard
      ? smooth((5.8 - remaining) / 1.65)
      : (0.18 + 0.82 * smooth(elapsed / 1.16)) *
        smooth((duration - elapsed) / Math.min(1.5, duration * 0.4));
  if (visibility <= 0.001) return;
  const title = String(track.title || "").trim();
  const text =
    title.replace(
      /\s*[(（\[]\s*(?:instrumental(?: version)?|inst\.?|纯音乐|伴奏)\s*[)）\]]\s*$/i,
      "",
    ) || title;
  const size = Math.min(endCard ? 58 : 83, w * 0.065);
  const left = w * 0.082,
    limit = w * 0.79;
  c.save();
  c.globalAlpha *= visibility;
  const veil = c.createLinearGradient(0, 740, w * 0.81, 400);
  veil.addColorStop(0, "#030712ad");
  veil.addColorStop(0.66, "#060a132f");
  veil.addColorStop(1, "#03060b00");
  c.fillStyle = veil;
  c.fillRect(0, 0, w, 900);
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.font =
    "500 " +
    size +
    'px "Segoe UI Variable Display","Microsoft YaHei UI",sans-serif';
  let lines = wrap(c, text, limit);
  if (lines.length > 2) {
    const all = lines.slice(1).join(" ");
    lines = [lines[0], all];
  }
  const y = 628 + 15 * (1 - visibility);
  c.fillStyle = "#fffef8";
  c.shadowBlur = 16;
  c.shadowColor = "#080b174d";
  lines.forEach((line, i) =>
    c.fillText(line, left, y - (lines.length - 1 - i) * size * 1.19, limit),
  );
  if (track.artist) {
    c.globalAlpha *= 0.86;
    c.font =
      "400 " +
      Math.min(30, w * 0.028) +
      'px "Segoe UI","Microsoft YaHei",sans-serif';
    c.fillText(track.artist, left + 2, y + 56, limit);
  }
  c.restore();
}
