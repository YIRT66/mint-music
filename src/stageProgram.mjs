import { karaokeTokens } from "./lyrics.mjs";

export const printModes = [
  "lumen",
  "festival",
  "letterpress",
  "cutout",
  "coast",
  "snow",
  "rail",
  "eclipse",
  "gallery",
  "tunnel",
  "ripple",
  "prismfield",
  "kinetic",
  "clockwork",
  "noir",
  "silk",
  "mesh",
];
// 预先排完整首歌。跳播、重播和暂停恢复都使用同一份时间表，不依赖随机数或墙钟。
export function scoreTrack(track, lines, mode, duration) {
  const end = Math.min(
    86400,
    Math.max(
      1,
      Number.isFinite(duration) && duration > 0
        ? duration
        : track.duration || 480,
      (lines.at(-1)?.time || 0) + 4,
    ),
  );
  const song = String(track.id || track.title);
  const seed = Array.from(song).reduce(
    (v, c) => (v * 33 + c.codePointAt(0)) >>> 0,
    71,
  );
  const shots = [];
  let part = 0,
    verse = 0;
  const repeats = new Map();
  for (const row of lines)
    if (!row.credit) repeats.set(row.text, (repeats.get(row.text) || 0) + 1);
  const pace = lines
    .slice(1)
    .map((line, i) => line.time - lines[i].time)
    .filter((s) => s > 0.4 && s < 9)
    .sort((a, b) => a - b);
  const gap = Math.min(
    7,
    Math.max(3.4, (pace[Math.floor(pace.length / 2)] || 3.5) * 1.55),
  );
  const add = (start, stop, style, data = {}) => {
    if (stop <= start) return;
    const index = shots.length;
    let hero = 0,
      weight = -1;
    data.words?.forEach((word, i, all) => {
      if (!/[\p{L}\p{N}]/u.test(word.text)) return;
      const score =
        Math.min(1.3, word.duration) -
        (/^[的了着把在向有是都和就到与你我他她它地得过这那而啊一]$/u.test(
          word.text,
        )
          ? 0.75
          : 0) +
        0.45 * (1 - Math.abs((i + 0.5) / all.length - 0.5) * 2);
      if (score > weight) {
        hero = i;
        weight = score;
      }
    });
    shots.push({
      time: start,
      end: stop,
      span: stop - start,
      id: index,
      scene: mode === "auto" ? style : mode,
      flip: !!((seed + index) % 2),
      variant: (seed + index * 7) % 5,
      hero,
      part,
      seed,
      ...data,
    });
  };
  const bridge = (start, stop) => {
    const count = Math.max(1, Math.round((stop - start) / 6));
    for (let n = 0; n < count; n++) {
      const a = start + ((stop - start) * n) / count,
        b = start + ((stop - start) * (n + 1)) / count;
      const style = [
        "coast",
        "snow",
        "rail",
        "eclipse",
        "lumen",
        "festival",
        "letterpress",
      ][Math.floor(shots.length / 2) % 7];
      add(a, b, style, { intro: a === 0, interlude: true });
    }
  };
  const real = lines
    .map((row, index) => ({ row, index }))
    .filter(
      ({ row }) =>
        !row.credit && row.text.trim() && row.time >= 0 && row.time < end,
    );
  let cursor = 0;
  for (let i = 0; i < real.length; i++) {
    const { row, index } = real[i],
      start = row.time;
    const next = real[i + 1]?.row.time ?? end;
    if (next <= start) continue;
    if (start > cursor) {
      bridge(cursor, start);
      if (i) {
        part++;
        verse = 0;
      }
    }
    const chorus = repeats.get(row.text) > 1;
    if (
      verse >= 5 ||
      (verse >= 2 &&
        (start - real[i - 1].row.time > gap ||
          chorus !== shots.at(-1)?.chorus ||
          /[。？！!?]$/.test(real[i - 1].row.text)))
    ) {
      part++;
      verse = 0;
    }
    const look =
      mode === "auto"
        ? chorus
          ? "festival"
          : ["lumen", "festival", "letterpress", "cutout"][part % 4]
        : mode;
    const last = row.words?.at(-1);
    const sungUntil = last
      ? last.start + last.duration + 0.85
      : start + Math.min(7, Math.max(3.8, Array.from(row.text).length * 0.36));
    const stop =
      next - sungUntil > 2.3 ? Math.max(start + 0.1, sungUntil) : next;
    const tokens = karaokeTokens(row, stop);
    // 快速句保留整句；长句优先在标点或空格处分镜。每个字只会出现在一个镜头里。
    const max = look === "cutout" ? 10 : 15;
    let a = 0;
    while (a < tokens.length) {
      let b = tokens.length;
      if (b - a > max && stop - tokens[a].start > 1.15) {
        b = a + max;
        for (let k = b; k > a + max * 0.53; k--)
          if (/[\s,.;!?，。；！？、]/u.test(tokens[k - 1].text)) {
            b = k;
            break;
          }
        if (tokens.length - b < 3) b = tokens.length;
        if (
          b < tokens.length &&
          /[a-z0-9’'-]$/i.test(tokens[b - 1].text) &&
          /^[a-z0-9’'-]/i.test(tokens[b].text)
        ) {
          while (b < tokens.length && /[a-z0-9'’-]/i.test(tokens[b].text)) b++;
        }
        while (b < tokens.length && /[，。！；、：,.!?？]/.test(tokens[b].text))
          b++;
      }
      const at = a === 0 ? start : tokens[a].start,
        until = tokens[b]?.start ?? stop;
      add(at, until, look, {
        row: index,
        words: tokens.slice(a, b),
        translation: row.translation,
        chorus,
        verse,
      });
      a = b;
    }
    cursor = stop;
    verse++;
  }
  if (cursor < end) bridge(cursor, end);
  return shots;
}
