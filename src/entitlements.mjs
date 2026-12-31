import { anySignal, timeoutSignal } from "./abortSignals.mjs";
import { sources, sourceOf } from "./core.mjs";
export function membership(row) {
  if (!(row?.authenticated ?? row?.connected)) return "offline";
  if (row.stale) return "unknown";
  const value = row.vip ?? row.isVip ?? row.isVIP ?? row.profile?.isVip;
  if (value === true || value === 1 || value === "1") return "yes";
  if (value === false || value === 0 || value === "0") return "no";
  return typeof row.vipType === "number" && row.vipType >= 0
    ? row.vipType > 0
      ? "yes"
      : "no"
    : "unknown";
}
const enabled = (value) => [true, 1, "1"].includes(value);
const isBodian = (track) =>
  sourceOf(track) === "bodian" || (!track?.provider && /^bd-/.test(track?.id));

// 波点的 feeType.vip 也出现在普通曲目中。旧接口只保留了这一位，
// 不足以推断整首歌需要会员，也不能据此自动切换播放平台。
export function bodianRequiresVip(track) {
  const pay = track?.payInfo;
  if (enabled(pay?.limitfree)) return false;
  const required =
    track?.requiresVip ?? track?.vipOnly ?? pay?.requiresVip ?? pay?.vipOnly;
  if (required == null) return undefined;
  return enabled(required);
}

function legacyFlag(track) {
  return (
    enabled(track?.vip) ||
    track?.fee === 1 ||
    track?.privilege?.fee === 1 ||
    track?.isVip === true
  );
}
export function isVip(track) {
  return isBodian(track)
    ? bodianRequiresVip(track) === true
    : legacyFlag(track);
}

// 显示标签与允许音频落盘是两项独立判断，保留旧数据的缓存限制。
export function shouldSkipAudioCache(track) {
  return (
    legacyFlag(track) ||
    (isBodian(track) &&
      (enabled(track?.payInfo?.feeType?.vip) ||
        enabled(track?.requiresVip) ||
        enabled(track?.vipOnly) ||
        enabled(track?.payInfo?.requiresVip) ||
        enabled(track?.payInfo?.vipOnly)))
  );
}

export function memberIds(rows = []) {
  return [
    ...new Set(
      rows
        .filter(
          (r) =>
            Object.hasOwn(sources, r.id) &&
            r.id !== "local" &&
            membership(r) === "yes",
        )
        .map((r) => r.id),
    ),
  ];
}
export function qualityOptions(track) {
  const raw = track?.qualities ?? track?.bitrates ?? track?.availableQualities;
  if (!Array.isArray(raw)) return [];
  const options = new Map();
  for (const entry of raw) {
    if (
      !entry ||
      entry.available === false ||
      entry.enabled === false ||
      entry.playable === false
    )
      continue;
    const value = String(
      entry.value ??
        entry.quality ??
        entry.id ??
        entry.br ??
        entry.bitrate ??
        entry,
    );
    if (
      !/^[a-zA-Z0-9_-]{1,24}$/.test(value) ||
      value === "auto" ||
      value === "0"
    )
      continue;
    const names = {
      standard: "标准",
      high: "高品质",
      higher: "较高",
      exhigh: "极高",
      lossless: "无损",
      hires: "Hi-Res",
      sq: "无损",
      flac: "无损",
      hq: "高品质",
      999000: "无损",
    };
    const label =
      entry.label ??
      entry.name ??
      names[value.toLowerCase()] ??
      (/^\d+$/.test(value)
        ? Math.round(+value > 9999 ? +value / 1000 : +value) + " kbps"
        : value);
    options.set(value, { value, label: String(label).slice(0, 32) });
  }
  return [...options.values()];
}
// 这些是解析接口接受的请求参数，并不代表每首歌都有对应资源或播放权限。
const requestLevels = {
  netease: [128000, 192000, 320000, 999000],
  kugou: [128, 320, "flac"],
  "kugou-concept": [128, 320, "flac"],
  qishui: ["standard", "high", "lossless", "hires"],
  bodian: [128, 320],
};
const qualityLimits = {
  standard: 128,
  high: 320,
  lossless: 1000,
  best: Infinity,
};

export function qualityRank(value, label = "") {
  const key = String(value).toLowerCase().replace(/[-_ ]/g, "");
  if (/^\d+(?:kbps|k)?$/.test(key)) {
    const n = parseInt(key, 10);
    const rate = n >= 10000 ? n / 1000 : n;
    if (rate >= 32 && rate <= 320) return rate;
    if (rate === 999 || rate === 1000) return 1000;
  }
  if (["hires", "hr", "master"].includes(key) || /hi[- ]?res|母带/i.test(label))
    return 2000;
  if (["flac", "sq", "lossless"].includes(key) || /无损|flac/i.test(label))
    return 1000;
  if (["high", "exhigh", "hq"].includes(key) || /极高|高品[质質]/.test(label))
    return 320;
  if (key === "higher") return 192;
  if (["standard", "normal", "sd"].includes(key) || /标准/.test(label))
    return 128;
  const rate = label.match(/\b(64|96|128|192|256|320)\s*k/i);
  return rate ? Number(rate[1]) : 0;
}

export function requestedQuality(track, prefs) {
  const source = sourceOf(track);
  if (source === "local" || source === "bilibili") return;
  const declared =
    track.qualities ?? track.bitrates ?? track.availableQualities;
  const limit = qualityLimits[prefs.globalQuality];
  if (typeof limit !== "number") {
    const key = prefs.musicQuality?.[source];
    return key && key !== "auto"
      ? qualityOptions(track).find((o) => o.value === key)?.value
      : undefined;
  }
  // 列表明确为空或全部受限时也要尊重它，不能改用平台的完整档位。
  const options = qualityOptions(
    declared == null ? { qualities: requestLevels[source] } : track,
  );
  let best = 0,
    result;
  for (const item of options) {
    const rank = qualityRank(item.value, item.label);
    if (rank > best && rank <= limit) {
      best = rank;
      result = item.value;
    }
  }
  return result;
}

export function preferred(track, prefs) {
  const value = requestedQuality(track, prefs);
  return value
    ? { ...track, quality: /^\d+$/.test(value) ? Number(value) : value }
    : track;
}
const norm = (v) =>
  String(v || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s·。.,，'’“”‘’\-]/gu, "");
function names(track) {
  return new Set(
    (track.artists?.length
      ? track.artists.map((x) => x.name || x)
      : String(track.artist || "").split(/\s*(?:&|\/|、|,|，)\s*/)
    )
      .map(norm)
      .filter((v) => v && !["未知歌手", "unknownartist"].includes(v)),
  );
}
export function sameRecording(a, b) {
  if (!norm(a.title) || norm(a.title) !== norm(b.title)) return false;
  const x = names(a),
    y = names(b);
  if (!x.size || x.size !== y.size || ![...x].every((k) => y.has(k)))
    return false;
  const seconds = (t) =>
    Number(t.duration) > 10000 ? Number(t.duration) / 1000 : Number(t.duration);
  return (
    seconds(a) > 0 && seconds(b) > 0 && Math.abs(seconds(a) - seconds(b)) <= 3
  );
}
// 只索引导入器生成的文件。匹配结果仅用于取音频，不替换在线曲目的 ID 和元数据。
export function localRecordingIndex(files) {
  const titles = new Map();
  for (const file of files) {
    if (
      sourceOf(file) !== "local" ||
      !file.id?.startsWith("file-") ||
      !file.url ||
      !file.artist ||
      !file.title ||
      !(file.duration > 0)
    )
      continue;
    const key = norm(file.title);
    if (!titles.has(key)) titles.set(key, []);
    titles.get(key).push(file);
  }
  return (track) => {
    if (track.quality || ["local", "bilibili"].includes(sourceOf(track)))
      return;
    const candidates = titles.get(norm(track.title));
    if (!candidates) return;
    const album = norm(track.album);
    const matches = candidates.filter(
      (file) =>
        sameRecording(track, file) &&
        (!album || !file.album || norm(file.album) === album),
    );
    if (matches.length === 1) return matches[0];
    const exact = album && matches.filter((file) => norm(file.album) === album);
    return exact?.length === 1 ? exact[0] : undefined;
  };
}

export async function alternatives(track, statuses, prefs, search, signal) {
  const ids = memberIds(statuses);
  if (
    !prefs.memberRouting ||
    !isVip(track) ||
    ids.includes(sourceOf(track)) ||
    !ids.length ||
    ["local", "bilibili"].includes(sourceOf(track))
  )
    return [];
  const q = [track.title, track.artist].filter(Boolean).join(" ");
  const timeout = timeoutSignal(2700);
  const combined = anySignal([signal, timeout]);
  const result = [];
  for (let i = 0; i < ids.length && !combined.aborted; i += 2) {
    const matches = await Promise.all(
      ids.slice(i, i + 2).map(async (id) => {
        try {
          const data = await search(id, q, 0, false, combined);
          return data.music?.find(
            (row) => sourceOf(row) === id && sameRecording(track, row),
          );
        } catch {
          return null;
        }
      }),
    );
    result.push(...matches.filter(Boolean));
    if (result.length >= 2) break;
  }
  signal.throwIfAborted();
  return result;
}
