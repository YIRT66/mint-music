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
      hq: "高品质",
      999000: "无损",
    };
    const label =
      entry.label ??
      entry.name ??
      names[value] ??
      (/^\d+$/.test(value)
        ? Math.round(+value > 9999 ? +value / 1000 : +value) + " kbps"
        : value);
    options.set(value, { value, label: String(label).slice(0, 32) });
  }
  return [...options.values()];
}
export function preferred(track, prefs) {
  const key = prefs.musicQuality?.[sourceOf(track)];
  const value =
    key && qualityOptions(track).find((o) => o.value === key)?.value;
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
