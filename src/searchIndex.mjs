import Fuse from "fuse.js";
import { pinyin } from "pinyin-pro";

export const normalizeSearch = (value) =>
  String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, "");
const fold = (value) =>
  normalizeSearch(value).normalize("NFD").replace(/\p{M}/gu, "");

// 对重复的歌手名、专辑名只做一次拼音转换。每个索引实例属于一个账号和一个音源。
function variants(value) {
  const text = String(value || "").trim();
  if (!text) return [];
  const raw = fold(text);
  if (!/\p{Script=Han}/u.test(text))
    return [
      raw,
      fold(
        text
          .split(/[\s_-]+/)
          .map((s) => s[0])
          .join(""),
      ),
    ].filter(Boolean);
  const sounds = pinyin(text, {
    toneType: "none",
    type: "array",
    nonZh: "consecutive",
  });
  return [
    ...new Set([
      raw,
      fold(sounds.join("")),
      fold(sounds.map((s) => s[0]).join("")),
    ]),
  ].filter(Boolean);
}

export function buildSearch(tracks, dictionary = new Map()) {
  const postings = new Map(),
    rows = [],
    cache = new Map();
  function keys(value) {
    if (!dictionary.has(value)) dictionary.set(value, variants(value));
    return dictionary.get(value);
  }
  for (const track of tracks) {
    const fields = [keys(track.title), keys(track.artist), keys(track.album)];
    const all = fields.flat(),
      terms = new Set();
    for (const value of all) {
      for (let i = 0; i < value.length; i++) {
        terms.add(value[i]);
        if (i) terms.add(value.slice(i - 1, i + 1));
      }
    }
    for (const gram of terms) {
      let group = postings.get(gram);
      if (!group) postings.set(gram, (group = []));
      group.push(rows.length);
    }
    rows.push({ track, fields, all });
  }
  let fuzzy;
  return (text, limit = 5000, approximate = true) => {
    const terms = [
      ...new Set(
        String(text)
          .normalize("NFKC")
          .trim()
          .split(/\s+/)
          .map(fold)
          .filter(Boolean),
      ),
    ];
    if (!terms.length || limit < 1) return [];
    const key = terms.join(" ") + "|" + approximate;
    if (cache.has(key)) return cache.get(key).slice(0, limit);
    // 从最少见的连续双字符开始筛选，最后核对完整词，避免两段不相邻的文字误命中。
    let candidates = null;
    for (const term of terms) {
      for (let i = 0; i < Math.max(1, term.length - 1); i++) {
        const bucket = postings.get(term.slice(i, i + 2)) || [];
        if (!candidates || bucket.length < candidates.length)
          candidates = bucket;
      }
    }
    const matches = [];
    for (const i of candidates) {
      const row = rows[i];
      let score = 0;
      for (const term of terms) {
        let best = Infinity;
        for (let f = 0; f < row.fields.length; f++) {
          const list = row.fields[f];
          for (let j = 0; j < list.length; j++) {
            const pos = list[j].indexOf(term);
            if (pos >= 0)
              best = Math.min(
                best,
                (list[j] === term ? 0 : pos === 0 ? 15 : 30) + f * 3 + j,
              );
          }
        }
        if (!Number.isFinite(best)) {
          score = Infinity;
          break;
        }
        score += best;
      }
      if (Number.isFinite(score)) matches.push({ score, track: row.track });
    }
    let result = matches.sort((a, b) => a.score - b.score).map((r) => r.track);
    if (
      !result.length &&
      approximate &&
      terms.length === 1 &&
      terms[0].length >= 3
    ) {
      fuzzy ??= new Fuse(rows, {
        keys: ["all"],
        threshold: 0.28,
        ignoreLocation: true,
      });
      result = fuzzy.search(terms[0], { limit: 100 }).map((r) => r.item.track);
    }
    if (cache.size >= 48) cache.delete(cache.keys().next().value);
    cache.set(key, result);
    return result.slice(0, limit);
  };
}
