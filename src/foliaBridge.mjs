import { karaokeTokens } from "./lyrics.mjs";
import { vocalLines } from "./pvCinema.mjs";

export const foliaModes = [
  ["sonnet", "商籁", "Sonnet"],
  ["tempera", "凝彩", "Tempera"],
  ["lumiere", "绘光", "Lumière"],
  ["hanabi", "花火", "Hanabi"],
  ["pendolo", "时计", "Pendolo"],
  ["nebbia", "雾笺", "Nebbia"],
  ["machi", "町景", "Machi"],
  ["metaphor", "隐喻", "Metaphor"],
  ["diorama", "镜台", "Diorama"],
  ["miro", "米偌", "Miro"],
  ["monet", "莫奈", "Monet"],
  ["partita", "云阶", "Partita"],
  ["classic", "流光", "Luminous"],
  ["cadenza", "心象", "Mindscape"],
  ["cappella", "群唱", "Cappella"],
  ["claddagh", "回环", "Claddagh"],
  ["tilt", "倾诉", "Tilt"],
  ["fume", "浮名", "Fume"],
  ["tune", "调谐", "Tune"],
  ["still", "静止", "Still"],
];
export function foliaMode(preference, hasLyrics) {
  return (
    foliaModes.find(([id]) => id === preference) ??
    foliaModes[hasLyrics ? 0 : 2]
  );
}

export function foliaLines(rows, track, duration) {
  const clean = vocalLines(rows, track).filter(
    (r) => !r.credit && r.text.trim() && Number.isFinite(r.time),
  );
  return clean.map((row, i) => {
    const startTime = row.time;
    const next = clean[i + 1]?.time ?? duration;
    // 普通 LRC 只有起点。保留长停顿，避免把歌词拖满整个间奏。
    const cap =
      startTime +
      Math.max(2.4, Math.min(8, Array.from(row.text).length * 0.38 + 0.85));
    const until = next > startTime ? Math.min(cap, next) : cap;
    const words = karaokeTokens(row, until).map((w) => ({
      text: w.text,
      startTime: w.start,
      endTime: w.start + w.duration,
    }));
    return {
      id: String(i),
      time: startTime,
      fullText: row.text,
      startTime,
      endTime: Math.max(startTime + 0.05, words.at(-1)?.endTime ?? until),
      words,
      estimatedWordTiming: !row.words?.length,
      translation: row.translation,
      ...(row.isChorus ? { isChorus: true, chorusOrigin: "source" } : {}),
    };
  });
}
