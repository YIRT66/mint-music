import { clean, sourceOf } from "./core.mjs";

export function imageUrl(...values) {
  for (const value of values) {
    if (typeof value !== "string") continue;
    const url = value.trim().replace(/^(?:http:)?\/\//i, "https://");
    if (
      /^(?:https:\/\/|asset:|blob:|data:image\/|\/[^/])/i.test(url) &&
      !/local-cover|\/mint\.png(?:$|\?)/.test(url)
    )
      return url;
  }
  return "";
}

export function credits(track) {
  const raw = track.artists?.length ? track.artists : track.ar;
  const people = Array.isArray(raw)
    ? raw
        .map((a) => (typeof a === "string" ? { name: a } : a))
        .filter((a) => typeof a?.name === "string" && a.name.trim())
    : [];
  // 有结构化署名时不拆乐队名。旧记录只有字符串，按常见合作分隔符兼容。
  const names = people.length
    ? people
    : String(track.artist || "")
        .split(/\s+(?:&|[x×]|feat\.?|ft\.?)\s+|\s*[,，、;/；]\s*/i)
        .map((name) => ({ name }));
  return names.flatMap((a, i) => {
    const name = a.name.trim();
    if (!name) return [];
    const id =
      (sourceOf(track) === "qq" ? a.mid : null) ||
      a.id ||
      a.artistId ||
      (!i && track.artistId) ||
      undefined;
    const pic = imageUrl(
      a.img1v1Url,
      a.picUrl,
      a.pic,
      a.avatar,
      !i && track.artistPic,
    );
    return [{ name, id, pic }];
  });
}
export function asArtist(track, person) {
  return {
    ...track,
    artist: person.name,
    artistId: person.id,
    artistPic: person.pic,
    artists: [person],
    originalTrack:
      track.originalTrack || (track.catalogArtist ? undefined : track),
  };
}
export function groupByArtist(rows, term = "") {
  const groups = new Map();
  for (const row of rows)
    for (const person of credits(row)) {
      const key = sourceOf(row) + ":" + clean(person.name);
      const prev = groups.get(key);
      if (
        !prev ||
        (!prev.artistId && person.id) ||
        (!prev.artistPic &&
          person.pic &&
          (!prev.artistId || person.id === prev.artistId))
      )
        groups.set(key, asArtist(row, person));
    }
  const needle = clean(term);
  const rank = (r) =>
    clean(r.artist) === needle
      ? 0
      : clean(r.artist).startsWith(needle)
        ? 1
        : clean(r.artist).includes(needle)
          ? 2
          : 3;
  const result = [...groups.values()];
  return needle ? result.sort((a, b) => rank(a) - rank(b)) : result;
}
export function sameArtist(track, name, id) {
  return credits(track).some((a) =>
    id && a.id ? String(id) === String(a.id) : clean(a.name) === clean(name),
  );
}
export function albumKey(t) {
  const album = t.album || t.name;
  return (
    sourceOf(t) +
    ":" +
    (t.albumId
      ? "id:" + t.albumId
      : "name:" +
        clean(album) +
        ":" +
        clean(t.albumArtist || credits(t)[0]?.name))
  );
}
export function sameAlbum(t, item) {
  if (sourceOf(t) !== sourceOf(item)) return false;
  if (t.albumId && item.albumId)
    return String(t.albumId) === String(item.albumId);
  return (
    !!t.album &&
    clean(t.album) === clean(item.name) &&
    (clean(t.artist) === clean(item.artist) ||
      credits(item).some((a) => sameArtist(t, a.name, a.id)))
  );
}
export function groupByAlbum(rows) {
  const albums = new Map();
  for (const row of rows) {
    if (!row.album) continue;
    const key = albumKey(row);
    if (!albums.has(key))
      albums.set(key, {
        name: row.album,
        artist: row.albumArtist || row.artist,
        provider: sourceOf(row),
        albumId: row.albumId,
        cover: "",
        track: row,
        music: [],
      });
    const album = albums.get(key);
    album.cover ||= imageUrl(
      row.cover,
      row.albumPic,
      row.picUrl,
      row.pic,
      row.image,
    );
    album.music.push(row);
  }
  return [...albums.values()];
}
export function albumEntry(x, provider, track) {
  const person =
    x.artist && typeof x.artist === "object" ? x.artist : x.artists?.[0];
  const artist =
    person?.name ||
    (typeof x.artist === "string" && x.artist) ||
    track?.artist ||
    "";
  const albumId = x.id || x.albumId;
  return {
    id: provider + ":album:" + albumId,
    name: x.name || x.albumName,
    artist,
    albumId,
    provider,
    count: x.size || x.musicSize || x.musicCnt,
    cover: imageUrl(x.picUrl, x.albumPic, x.pic, x.cover, x.blurPicUrl),
    pic: imageUrl(x.blurPicUrl, x.pic),
    track: person?.name ? artistEntry(person, provider) : track,
  };
}
export function artistEntry(x, provider = "netease") {
  const pic = imageUrl(x.img1v1Url, x.picUrl, x.pic, x.avatar);
  return {
    id: provider + ":artist:" + x.id,
    catalogArtist: true,
    artist: x.name,
    artistId: x.id,
    artistPic: pic,
    cover: pic,
    pic: imageUrl(x.picUrl, x.img1v1Url),
    provider,
    artists: [{ name: x.name, id: x.id, pic }],
    musicSize: x.musicSize,
    albumSize: x.albumSize,
  };
}
export function mergeTracks(...lists) {
  const map = new Map();
  for (const rows of lists)
    for (const t of rows || []) {
      if (!t?.id || t.catalogArtist) continue;
      const prev = map.get(t.id);
      if (!prev) map.set(t.id, t);
      else if (!prev.cover && t.cover)
        map.set(t.id, { ...prev, cover: t.cover });
    }
  return [...map.values()];
}
export async function readPages(fetchPage, select, valid, onPage, size = 50) {
  const seen = new Set();
  let total = 0;
  for (let page = 1; page <= 100 && valid(); page++) {
    const data = await fetchPage(page);
    if (!valid()) return;
    if (!data) return { incomplete: page > 1, count: seen.size, total };
    const batch = select(data);
    const fresh = batch.filter((row) => {
      if (!row?.id || seen.has(row.id)) return false;
      seen.add(row.id);
      return true;
    });
    total = Number(data.total || data.totalSize || data.count || total);
    if (fresh.length) onPage(fresh, total, data);
    const more = data.more ?? data.hasMore;
    if (
      !fresh.length ||
      more === false ||
      (total > 0 && seen.size >= total) ||
      (more !== true && !total && batch.length < size)
    )
      break;
  }
  return { incomplete: total > seen.size, count: seen.size, total };
}
