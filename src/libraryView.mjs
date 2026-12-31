// 过滤与排序只影响视图和从此处开始的新队列，保存的歌单顺序保持不变。
const collator = new Intl.Collator("zh-Hans-CN", { numeric: true, sensitivity: "base" });
export const foldText = (value) => String(value ?? "").normalize("NFKC")
  .toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[\s\p{P}\p{S}]/gu, "");

const index = new WeakMap();
function fieldsOf(song) {
  const cached = index.get(song);
  if (cached && cached.title === song.title && cached.artist === song.artist &&
      cached.album === song.album && cached.filename === song.filename) return cached.fields;
  const fields = [song.title, song.artist, song.album, song.filename].filter(Boolean).map(foldText);
  index.set(song, { title: song.title, artist: song.artist, album: song.album, filename: song.filename, fields });
  return fields;
}

export function filterTracks(tracks, query) {
  const terms = query.trim().split(/\s+/u).map(foldText).filter(Boolean);
  if (!terms.length) return tracks;
  return tracks.filter(song => {
    const fields = fieldsOf(song);
    return terms.every(term => fields.some(field => field.includes(term)));
  });
}

export function audioExtension(track) {
  return track.filename?.match(/\.([a-z0-9]{2,6})$/i)?.[1]?.toUpperCase() || "";
}

export function orderTracks(tracks, { query = "", sort = "original", reversed = false, format = "" }) {
  let result = filterTracks(tracks, query);
  if (format) result = result.filter(track => audioExtension(track) === format);
  if (sort === "original") return reversed ? result.slice().reverse() : result;
  if (!["title","artist","album","duration"].includes(sort)) return result;
  const factor = reversed ? -1 : 1;
  return result.slice().sort((a,b) => {
    const left = a[sort], right = b[sort];
    if (!left || !right) return Number(!left) - Number(!right);
    return factor * (sort === "duration" ? left - right : collator.compare(left, right));
  });
}

export function timeSummary(tracks, t) {
  const total = tracks.reduce((n, track) => n + (Number(track.duration) || 0), 0);
  if (!total) return "";
  const minutes = Math.max(1, Math.round(total / 60));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? hours + t(" 小时", " hr") : "", rest ? rest + t(" 分钟", " min") : ""].filter(Boolean).join(" ");
}

// 浏览器目录每批最多返回一部分条目，直到空批次才表示完成。
export async function droppedAudio(transfer) {
  const entries = Array.from(transfer.items || [], item => item.webkitGetAsEntry?.()).filter(Boolean);
  const files = Array.from(transfer.files || []);
  if (!entries.some(entry => entry.isDirectory)) return files;
  const result = [];
  for (const entry of entries) {
    if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((resolve,reject) => reader.readEntries(resolve,reject));
        if (!batch.length) break;
        entries.push(...batch);
      }
    } else if (entry.isFile && /\.(mp3|m4a|aac|flac|ogg|opus|wav|webm)$/i.test(entry.name)) {
      const file = await new Promise((resolve,reject) => entry.file(resolve,reject));
      if (!file.webkitRelativePath && entry.fullPath)
        Object.defineProperty(file, "webkitRelativePath", { value: entry.fullPath.replace(/^\/+/, "") });
      result.push(file);
    }
  }
  return result;
}
