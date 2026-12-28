// 分镜模型负责整段方向，逐行排版始终使用本地的原词与时间轴。
const segmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh", { granularity: "word" })
    : null;
const weak =
  /^(?:我|你|他|它|她|我们|他们|你们|自己|把|被|了|的|着|在|又|和|也|是|那|这|一|到|就|都|而|地|得|啊|吗|呢|吧|很|却|让|会|向|才|从|还|不|着|像|于|与|留在|已经|还是|只是|因为|所以|可以|如果|为了|一个|直到|以后|之前|一直|然后|什么|没有|这里|那里|这样|那样|a|an|is|of|to|in|on|you|me|my|we|for|and|am|are|the|it|at|was|that|so|but|or|i|be|this|your|with|as|by|from)$/iu;
const letters = /[\p{L}\p{N}]/u;
const western = /^[\p{Script=Latin}\d'’-]+$/u;
const lengthOf = (s) => Array.from(s).length;
export function chooseEmphasis(shot, cue, motifs, title, prior) {
  const words = shot.words;
  if (!words?.length) return { hero: shot.hero, focus: "" };
  const text = words.map((w) => w.text).join("");
  const offsets = [];
  let offset = 0;
  for (const word of words) {
    offsets.push(offset);
    offset += word.text.length;
  }
  const phrases = segmenter
    ? [...segmenter.segment(text)].filter((p) => p.isWordLike)
    : [...text.matchAll(/[A-Za-z]+|[\p{L}\p{N}]/gu)].map((m) => ({
        index: m.index,
        segment: m[0],
      }));
  const candidates = phrases.map((p) => ({
    at: p.index,
    value: p.segment,
    bonus: 0,
  }));
  const starts = new Set(phrases.map((p) => p.index)),
    ends = new Set(phrases.map((p) => p.index + p.segment.length));
  const include = (value, bonus) => {
    if (!value) return;
    const at = text.indexOf(value);
    if (at < 0 || !starts.has(at) || !ends.has(at + value.length)) return;
    candidates.push({ at, value, bonus });
  };
  include(cue?.word?.trim(), 14);
  for (const term of motifs) if (term.length > 1) include(term, 3);
  let best = -Infinity,
    chosen = { hero: shot.hero, focus: "" };
  for (const { at, value, bonus } of candidates) {
    if (
      !letters.test(value) ||
      weak.test(value) ||
      (/^.{1,2}[了着过的]$/u.test(value) && bonus === 0) ||
      /[，。！？,!?；、\s]/u.test(value)
    )
      continue;
    const len = lengthOf(value);
    if (len > (western.test(value) ? 14 : 4)) continue;
    if (len === 1 && bonus > 0 && text.length > 3) continue;
    const end = at + value.length;
    const indices = offsets.flatMap((o, i) => (o >= at && o < end ? [i] : []));
    if (!indices.length) continue;
    const hero = indices.reduce((a, b) =>
      words[b].duration > words[a].duration + 0.001 ? b : a,
    );
    const mean =
      indices.reduce((sum, i) => sum + words[i].duration, 0) / indices.length;
    const weight =
      bonus +
      (len >= 2 ? 1.8 : 0) +
      (title?.includes(value) && len > 1 ? 3 : 0) +
      (value === prior && !shot.chorus ? -1.4 : 0) +
      Math.min(1.2, mean) * 1.1 +
      (0.5 - Math.abs((at + value.length / 2) / text.length - 0.5)) * 0.8;
    if (weight > best) {
      best = weight;
      chosen = { hero, focus: value };
    }
  }
  return chosen;
}
export function editLine(shot, cue, previous) {
  if (!shot.words) return {};
  const text = shot.words
    .map((w) => w.text)
    .join("")
    .trim();
  const glyphs = Array.from(text).filter((g) => letters.test(g));
  const latin = /[a-z]/i.test(text);
  const units = glyphs.reduce((n, c) => n + (western.test(c) ? 0.55 : 1), 0);
  const pace = units / Math.max(0.12, shot.span);
  const rapid = pace >= 4.65 || shot.span < 1.52;
  const brief = units <= 4.3;
  const pause = shot.words.some(
    (w, i, all) =>
      i > 0 && w.start - all[i - 1].start - all[i - 1].duration > 0.32,
  );
  const clause = pause || /[，。！？,!?；、].{2}/u.test(text);
  let layout = cue?.layout || "auto";
  if (
    layout === "columns" &&
    (latin || rapid || units < 4 || units > 8 || clause)
  )
    layout = "auto";
  if (layout === "duet" && (units < 6 || brief)) layout = "wide";
  if ((units >= 10 || (units >= 8 && clause)) && layout !== "duet")
    layout = "auto";
  if (brief && layout !== "columns") layout = "wide";
  const calm =
    !rapid &&
    !latin &&
    !clause &&
    units >= 4 &&
    units <= 7 &&
    shot.span >= 3.05;
  const rest =
    previous?.words &&
    previous.part === shot.part &&
    previous.span < shot.span * 0.91;
  if (
    layout === "auto" &&
    calm &&
    rest &&
    shot.verse > 0 &&
    !previous?.editorial?.column &&
    shot.scene !== "rail" &&
    shot.scene !== "gallery"
  )
    layout = "columns";
  const role = brief
    ? "accent"
    : rapid
      ? "rapid"
      : units >= 9 || clause
        ? "phrase"
        : shot.chorus
          ? "chorus"
          : calm
            ? "lyric"
            : "flow";
  return {
    layout,
    editorial: { role, units, rapid, clause, column: layout === "columns" },
  };
}
// 对所有合法断点比较实际字宽、上下行平衡、停顿、英文边界和重点词完整性。
export function chooseLineBreak(path, total) {
  let cursor = 0,
    best = Infinity,
    split = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      left = a.word.text,
      right = b.word.text;
    cursor += a.w;
    if (path.length > 4 && (i === 1 || i === path.length - 1)) continue;
    if (/[A-Za-z0-9’'-]$/.test(left) && /^[A-Za-z0-9’'-]/.test(right)) continue;
    if (/^[，、。！？,!?;；：:\s）】”]/u.test(right) || /[（【“]$/u.test(left))
      continue;
    if (a.lead && b.lead) continue;
    const ratio = cursor / Math.max(1, total),
      edge = Math.min(ratio, 1 - ratio);
    if (edge < 0.155) continue;
    const pause = Math.max(0, b.word.start - a.word.start - a.word.duration);
    const punctuation = /[，、。！？,!?;；:：]/u.test(left);
    const penalty =
      (a.group === b.group ? 1.15 : 0) +
      (a.big && b.big ? 0.75 : 0) +
      (/^[的了着过得地吗吧呢啊]/u.test(right) ? 0.55 : 0) +
      (/[把的向和与从在]$/u.test(left) ? 0.36 : 0);
    const cost =
      penalty +
      Math.abs(ratio - 0.5) * 1.65 +
      Math.max(0, 0.28 - edge) * 4 -
      (punctuation ? 0.69 : /\s/u.test(left) ? 0.33 : 0) -
      Math.min(0.56, pause * 1.6);
    if (cost < best) {
      best = cost;
      split = i;
    }
  }
  return split;
}
