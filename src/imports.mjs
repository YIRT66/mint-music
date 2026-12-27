import { clean, unique } from "./core.mjs";
// 仅在导入时补齐大歌单，保留平台顺序，缺失的条目由导入结果单独报告。
export async function completePlaylist(result, fetchDetails, valid) {
  const ids = [
    ...new Set(
      (result.trackIds || []).map(String).filter((id) => /^\d{1,18}$/.test(id)),
    ),
  ];
  if (!ids.length) return result;
  const byId = new Map();
  const include = (rows) => {
    for (const song of rows || [])
      if (song?.id && song.title)
        byId.set(String(song.rid || song.id.replace(/^ne-/, "")), song);
  };
  include(result.music);
  const missing = ids.filter((id) => !byId.has(id));
  for (let i = 0; i < missing.length; i += 100) {
    if (!valid()) throw Error("导入已取消");
    const batch = missing.slice(i, i + 100);
    const data = await fetchDetails(batch);
    if (!valid()) throw Error("导入已取消");
    include(data.music);
  }
  return {
    ...result,
    total: Math.max(result.total || 0, ids.length),
    music: ids.map((id) => byId.get(id)).filter(Boolean),
  };
}
export function importSummary(db, batch) {
  const previous = new Set(db.liked),
    likes = new Set(batch.liked);
  const added = [...likes].filter((id) => !previous.has(id)).length;
  return { added, existing: likes.size - added };
}
export function mergeImport(db, incoming) {
  const playlists = [...db.playlists];
  for (const next of incoming.playlists) {
    const i = playlists.findIndex((p) => p.id === next.id);
    if (i < 0) playlists.push(next);
    else
      playlists[i] = {
        ...playlists[i],
        ids: [...new Set([...playlists[i].ids, ...next.ids])],
      };
  }
  const liked = [...new Set([...db.liked, ...incoming.liked])];
  if (playlists.length > 500) throw Error("导入后超过 500 个歌单，请减少选择");
  const ids = new Set([
    ...liked,
    ...db.history,
    ...playlists.flatMap((p) => p.ids),
  ]);
  if (ids.size > 5000) throw Error("导入后超过 5000 首在线曲目，请减少选择");
  return {
    ...db,
    liked,
    playlists,
    tracks: unique([...db.tracks, ...incoming.tracks]),
  };
}
export function collectList(batch, sheet, result, provider) {
  const rows = unique(
    (result.music || [])
      .filter((t) => t.id && t.title)
      .map(({ url, localPath, path, ...track }) => ({ ...track, provider })),
  );
  const ids = rows.map((t) => t.id);
  const total = Math.max(Number(result.total) || 0, Number(sheet.count) || 0);
  if (total > rows.length || result.truncated)
    batch.warnings.push(
      sheet.name + " · " + rows.length + " / " + (total || "…"),
    );
  if (!ids.length) {
    batch.warnings.push(sheet.name + " · 没有返回可导入的歌曲");
    return;
  }
  batch.tracks.push(...rows);
  if (sheet.kind === "liked") batch.liked.push(...ids);
  else
    batch.playlists.push({
      id: "import-" + provider + "-" + sheet.id,
      name: sheet.name,
      ids,
      importedFrom: provider,
    });
}
export function parseFile(raw, filename, tracks) {
  const json = /\.json$/i.test(filename)
    ? JSON.parse(raw.replace(/^\uFEFF/, ""))
    : null;
  const items = json
    ? Array.isArray(json)
      ? json
      : json.tracks
    : raw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith("#"))
        .map((s) => ({
          title: s
            .split(/[\\/]/)
            .at(-1)
            .replace(/\.[a-z0-9]{2,5}$/i, ""),
        }));
  if (!Array.isArray(items) || !items.length) throw Error("文件里没有歌曲");
  const exact = new Map(),
    titles = new Map(),
    ids = new Map();
  for (const t of tracks) {
    ids.set(t.id, t);
    titles.set(clean(t.title), t);
    exact.set(clean(t.title + t.artist), t);
    exact.set(clean(t.artist + t.title), t);
  }
  const rows = [],
    missing = [];
  for (const item of items) {
    const title = typeof item === "string" ? item : item?.title;
    if (!title) continue;
    const match =
      ids.get(item.id) ||
      exact.get(clean(title + (item.artist || ""))) ||
      (!item.artist && titles.get(clean(title)));
    if (match) rows.push(match);
    else missing.push(title);
  }
  return {
    name: String(json?.name || filename.replace(/\.[^.]+$/, "")).slice(0, 80),
    rows: unique(rows),
    missing,
  };
}
