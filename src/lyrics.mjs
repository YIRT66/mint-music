export const formatTime = (n) =>
  `${Math.floor((Number.isFinite(n) ? n : 0) / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor((Number.isFinite(n) ? n : 0) % 60)
    .toString()
    .padStart(2, "0")}`;
export function parseLrc(input = "") {
  if (typeof input !== "string") {
    const original = parseLrc(input?.original || "");
    const translated = parseLrc(input?.translation || "");
    if (!original.length) return translated;
    // 译文只附着到最近的原词，不创建新的播放时间点。精确匹配优先。
    const best = new Map();
    for (const row of translated) {
      const i = lyricIndexAt(original, row.time);
      const match = [original[i], original[i + 1]]
        .filter(Boolean)
        .sort(
          (a, b) => Math.abs(a.time - row.time) - Math.abs(b.time - row.time),
        )[0];
      const diff = Math.abs(match.time - row.time);
      if (
        diff > 0.35 ||
        match.credit ||
        match.text === row.text ||
        diff >= (best.get(match) ?? Infinity)
      )
        continue;
      best.set(match, diff);
      match.translation = row.text;
    }
    return original;
  }
  const code = input.match(/\[kuwo:([0-7]+)\]/)?.[1],
    key = code ? parseInt(code, 8) : null,
    startScale = key ? Math.floor(key / 10) * 2 : 0,
    durationScale = key ? (key % 10) * 2 : 0;
  const title = input.match(/\[ti:([^\]]*)\]/)?.[1] || "";
  const offset = Number(input.match(/\[offset:([+-]?\d+)\]/)?.[1] || 0) / 1000,
    rows = [];
  for (const line of input.replace(/\\n/g, "\n").split(/\r?\n/)) {
    const stamps = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)],
      body = line.replace(/\[[^\]]*\]/g, ""),
      text = body.replace(/<[^>]*>/g, "").trim();
    if (!text || !stamps.length) continue;
    const encoded = [...body.matchAll(/<(-?\d+),(-?\d+)>([^<]*)/g)];
    // LRCX 的编码参数来自每首歌词的 kuwo 八进制标记，不能固定为同一组比例。
    const relative = encoded.map((m) => ({
      text: m[3],
      start: startScale
        ? (Number(m[1]) + Number(m[2])) / (startScale * 1000)
        : Number(m[1]) / 1000,
      duration: durationScale
        ? (Number(m[1]) - Number(m[2])) / (durationScale * 1000)
        : Number(m[2]) / 1000,
    }));
    const zero =
      encoded.length > 0 &&
      relative.every((w) => w.start === 0 && w.duration === 0);
    const credit =
      /^(?:TME|词[：:]|曲[：:]|编曲[：:]|作词[：:]|作曲[：:]|制作[人：:]|录音|混音|母带|监制|发行|出品|版权|吉他[：:]|鼓[：:]|贝斯[：:]|和声|弦乐[：:]|配唱|OP[：:]|SP[：:])/i.test(
        text,
      );
    const valid =
      relative.some((w) => w.duration > 0) &&
      relative
        .map((w) => w.text)
        .join("")
        .trim() === text &&
      relative.every(
        (w, i) =>
          w.start >= 0 &&
          w.duration >= 0 &&
          w.duration < 30 &&
          w.start < 120 &&
          (i === 0 || w.start >= relative[i - 1].start),
      );
    for (const stamp of stamps) {
      const time = Math.max(
        0,
        Number(stamp[1]) * 60 + Number(stamp[2]) + offset,
      );
      const previous = rows[rows.length - 1];
      const isCredit =
        credit ||
        (time < 20 && title && text.startsWith(title) && / - | — /.test(text));
      if (
        zero &&
        !isCredit &&
        previous &&
        !previous.credit &&
        Math.abs(time - previous.time) < 0.001
      ) {
        previous.translation = previous.translation
          ? previous.translation + "\n" + text
          : text;
        continue;
      }
      rows.push({
        time,
        text,
        credit: !!isCredit,
        ...(valid && !isCredit
          ? { words: relative.map((w) => ({ ...w, start: time + w.start })) }
          : {}),
      });
    }
  }
  const result = [];
  for (const row of rows.sort((a, b) => a.time - b.time)) {
    const prev = result.at(-1);
    if (!prev || Math.round(prev.time * 1000) !== Math.round(row.time * 1000)) {
      result.push(row);
      continue;
    }
    if (prev.credit !== row.credit) {
      if (prev.credit) result[result.length - 1] = row;
      continue;
    }
    // 同一时间戳的双语 LRC 按原文件顺序合并，优先保留有逐字标记的原唱。
    const [main, alt] = row.words && !prev.words ? [row, prev] : [prev, row];
    if (main.text !== alt.text && !main.translation)
      main.translation = alt.text;
    result[result.length - 1] = main;
  }
  return result;
}
export function timedLyrics(lines, offsetMs) {
  const delta = (Number(offsetMs) || 0) / 1000;
  if (!delta) return lines;
  return lines.map((row) => ({
    ...row,
    time: row.time - delta,
    ...(row.words?.length
      ? { words: row.words.map((w) => ({ ...w, start: w.start - delta })) }
      : {}),
  }));
}
const segmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh", { granularity: "grapheme" })
    : null;
const graphemes = (text) =>
  segmenter
    ? [...segmenter.segment(text)].map((s) => s.segment)
    : Array.from(text);
const weight = (text) =>
  /^\s+$/.test(text)
    ? 0.18
    : /^[\p{P}\p{S}]+$/u.test(text)
      ? 0.4
      : /^[a-z0-9]+$/i.test(text)
        ? 0.45
        : 1;
export function karaokeTokens(line, end) {
  if (!line || line.credit) return [];
  const native = Array.isArray(line.words) && line.words.length > 0;
  const words = native
    ? line.words
    : [
        {
          text: line.text,
          start: line.time,
          duration: Math.max(
            0.2,
            (Number.isFinite(end) && end > line.time
              ? end
              : line.time + Math.max(2, graphemes(line.text).length * 0.28)) -
              line.time,
          ),
        },
      ];
  return words.flatMap((word) => {
    const chars = graphemes(word.text),
      total = chars.reduce((sum, char) => sum + weight(char), 0) || 1;
    let elapsed = 0;
    return chars.map((text) => {
      const duration = (word.duration * weight(text)) / total,
        start = word.start + elapsed;
      elapsed += duration;
      return { text, start, duration, ...(!native ? { estimated: true } : {}) };
    });
  });
}
export function lyricIndexAt(lines, time) {
  let low = 0,
    high = lines.length - 1,
    found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= time) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
}
export const wordProgress = (time, start, duration) =>
  Math.max(0, Math.min(1, (time - start) / Math.max(0.001, duration)));
