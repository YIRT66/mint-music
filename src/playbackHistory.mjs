import { sourceOf, unique } from "./core.mjs";

// 本地只记录尚未确认的播放进度。重复合并同一批数据时，播放次数不会累加两遍。
export function mergePlayback(db, changes) {
  const rows = changes.filter(
    ({ track, stats }) =>
      track?.id &&
      !["local", "bilibili"].includes(sourceOf(track)) &&
      stats?.lastPlayed > 0,
  );
  if (!rows.length) return db;
  const listenStats = { ...db.listenStats };
  for (const { track, stats } of rows) {
    const prev = listenStats[track.id] || {};
    listenStats[track.id] = {
      ...prev,
      plays: Math.max(prev.plays || 0, stats.plays || 0),
      skips: Math.max(prev.skips || 0, stats.skips || 0),
      lastPlayed: Math.max(prev.lastPlayed || 0, stats.lastPlayed),
    };
  }
  const history = [...new Set([...db.history, ...rows.map((r) => r.track.id)])]
    .sort(
      (a, b) =>
        (listenStats[b]?.lastPlayed || 0) - (listenStats[a]?.lastPlayed || 0),
    )
    .slice(0, 500);
  const known = new Set(db.tracks.map((track) => track.id));
  const missing = rows
    .map((r) => r.track)
    .filter((track) => !known.has(track.id));
  return {
    ...db,
    listenStats,
    history,
    tracks: [...db.tracks, ...unique(missing)],
  };
}
