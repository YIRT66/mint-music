import { wallStats, resetWallCache } from "./wallCache.mjs";
import { shouldSkipAudioCache } from "./entitlements.mjs";
import { usesLocalNetease } from "./netease";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import {
  api,
  desktop,
  readData,
  writeData,
  deleteData,
  cacheKeys,
} from "./platform";
import { sourceOf, paths, load } from "./core.mjs";
import { resolveLocalFirst, sitePlaybackRequest } from "./localResolve.mjs";
import { resolvePath, waitForRetry } from "./network.mjs";

const prefix = "mint-cache-v3:";
let session = "",
  owner = "",
  epoch = 0,
  enabled = true,
  audioEnabled = true;
const ram = new Map(),
  pending = new Map(),
  streams = new Map(),
  downloads = new Map();
const call = (action, id = "", quality) => invoke("audio_cache", { action, id, quality });
const key = (name) => prefix + session + ":" + owner + ":" + name;
const fileKey = (t) => sourceOf(t) + ":" + t.id + ":" + (t.quality ?? "auto");
const providerVersions = new Map();
export const providerKey = (provider, resource = "") =>
  "service:" +
  provider +
  ":" +
  (provider === "bodian" && /^(list:|library$)/.test(resource)
    ? "pages2:"
    : "") +
  (resource && ["kugou", "kugou-concept"].includes(provider)
    ? "catalog3:"
    : "") +
  resource;
const listVersions = new Map();
const stampFor = (name) => {
  if (!name.startsWith("service:")) return epoch;
  const provider = name.split(":")[1];
  const base = epoch + "/" + (providerVersions.get(provider) || 0);
  return name === providerKey(provider, "library") ||
    name.startsWith(providerKey(provider, "list:"))
    ? base + "/" + (listVersions.get(provider) || 0)
    : base;
};

// 喜欢和收藏只改变曲库，保留正在播放和预载的音频。
export async function invalidatePlatformLists(provider) {
  listVersions.set(provider, (listVersions.get(provider) || 0) + 1);
  await Promise.all(
    ["library", "list:"].map(async (resource) => {
      const records = key(providerKey(provider, resource));
      for (const map of [ram, pending]) {
        for (const id of map.keys()) if (id.startsWith(records)) map.delete(id);
      }
      await cacheKeys(records, true).catch(() => {});
    }),
  );
}

// 服务端的授权只影响对应音源。先令旧请求失效，再删除该音源的快照。
export async function invalidateProvider(provider, disconnected = false) {
  siteCooldown.delete(provider);
  providerVersions.set(provider, (providerVersions.get(provider) || 0) + 1);
  const records = key(providerKey(provider));
  const audio = key(provider + ":");
  for (const map of [ram, pending]) {
    for (const id of map.keys()) if (id.startsWith(records)) map.delete(id);
  }
  for (const id of streams.keys()) if (id.startsWith(audio)) streams.delete(id);
  for (const [id, job] of pool) {
    if (!id.startsWith(audio)) continue;
    pool.delete(id);
    job.controller.abort();
  }
  await Promise.all([
    cacheKeys(records, true).catch(() => {}),
    // 原生音频以会话隔离，断开授权后清除本机临时音频。
    disconnected && desktop ? call("clear").catch(() => {}) : null,
  ]);
}
const putRam = (id, record) => {
  ram.delete(id);
  ram.set(id, record);
  if (ram.size > 160) ram.delete(ram.keys().next().value);
};
let lookahead = 3,
  lastLimit;
export function setPreload(flag, audio, mb = 1024, count = 3) {
  lookahead = Math.min(5, Math.max(1, count));
  if (desktop && lastLimit !== mb) {
    lastLimit = mb;
    call("limit", String(mb)).catch(() => {
      lastLimit = undefined;
    });
  }
  enabled = flag;
  audioEnabled = audio;
}
export async function beginCache() {
  const tag = desktop
    ? await call("namespace").catch(() => "")
    : sessionStorage.getItem("mint.cache-id") || crypto.randomUUID();
  if (!desktop) sessionStorage.setItem("mint.cache-id", tag);
  if (tag !== session) {
    epoch++;
    ram.clear();
    cancelResolves();
    streams.clear();
    pending.clear();
    downloads.clear();
    owner = "";
    session = tag;
  }
  if (!tag) return null;
  const last = await readData(prefix + tag + ":profile").catch(() => null);
  if (last?.id) owner = last.id;
  return last;
}
export function bindCache(user) {
  if (!user?.id) return;
  if (owner && owner !== user.id) {
    epoch++;
    ram.clear();
    cancelResolves();
    streams.clear();
    pending.clear();
    downloads.clear();
  }
  owner = user.id;
  if (session) writeData(prefix + session + ":profile", user).catch(() => {});
}
export async function clearCache(logout = false) {
  resetWallCache();
  warmedCovers.clear();
  epoch++;
  ram.clear();
  cancelResolves();
  pending.clear();
  streams.clear();
  downloads.clear();
  if (logout) {
    session = "";
    owner = "";
    sessionStorage.removeItem("mint.cache-id");
  }
  await Promise.all([
    cacheKeys(prefix, true).catch(() => {}),
    desktop ? call("clear").catch(() => {}) : null,
  ]);
}
export async function storageStats() {
  const rows = await cacheKeys(prefix).catch(() => []);
  return {
    count: rows.length,
    ...wallStats(),
    size: desktop ? await call("size").catch(() => 0) : 0,
  };
}
export async function snapshot(name, maxAge = 7 * 86400000) {
  const id = key(name),
    stamp = stampFor(name);
  const entry =
    ram.get(id) || (session && (await readData(id).catch(() => null)));
  if (!entry || stampFor(name) !== stamp || Date.now() - entry.at > maxAge)
    return;
  putRam(id, entry);
  return entry.value;
}
let writes = 0;
export function saveSnapshot(name, value) {
  const record = { value, at: Date.now() },
    id = key(name);
  putRam(id, record);
  if (session && owner) {
    writeData(id, record).catch(() => {});
    if (++writes % 50 === 0) cacheKeys(prefix, false, 900).catch(() => {});
  }
}
export function cached(name, load, ttl = 300000, force = false) {
  const id = key(name),
    stamp = stampFor(name);
  if (pending.has(id)) return pending.get(id);
  const task = (async () => {
    const value = force ? undefined : await snapshot(name, ttl);
    if (stampFor(name) !== stamp) throw Error("账号已切换");
    if (value !== undefined) return value;
    const catalog = name.startsWith("service:bodian:pages2:");
    let result;
    try {
      result = await load();
    } catch (error) {
      if (!catalog || !error.retryable || stampFor(name) !== stamp) throw error;
      const prior = await snapshot(name, 24 * 3600000);
      if (
        stampFor(name) !== stamp ||
        !(prior?.music?.length || prior?.items?.length)
      )
        throw error;
      return {
        ...prior,
        stale: true,
        warnings: [
          ...(prior.warnings || []),
          "波点连接不稳定，已使用上次成功读取的内容",
        ],
      };
    }
    if (stampFor(name) !== stamp) throw Error("账号已切换");
    if (
      !catalog ||
      result?.music?.length ||
      (result?.items?.length && !result?.warnings?.length)
    )
      saveSnapshot(name, result);
    return result;
  })().finally(() => {
    if (pending.get(id) === task) pending.delete(id);
  });
  pending.set(id, task);
  return task;
}
export const getPlaylist = (item, source, force = false) =>
  cached(
    providerKey(source, "list:" + item.id + ":" + (item.ownerId || "")),
    () =>
      api("/v1/mobile/music/playlist", {
        playlist: { ...item, provider: source },
      }),
    600000,
    force,
  );
export const platformLibrary = (provider, force = false) =>
  cached(
    providerKey(provider, "library"),
    () => api("/v1/mobile/music/library?provider=" + provider),
    300000,
    force,
  );
export async function searchPage(source, q, page = 0, lists = false, signal) {
  const path = paths.search(source, q.trim(), page, lists);
  const name = providerKey(source, "search:" + path),
    stamp = stampFor(name);
  if (!signal) return cached(name, () => api(path), 120000);
  const hit = await snapshot(name, 120000);
  signal.throwIfAborted();
  if (stamp !== stampFor(name)) throw Error("账号已切换");
  if (hit !== undefined) return hit;
  const data = await api(path, undefined, "GET", signal);
  signal.throwIfAborted();
  if (stamp !== stampFor(name)) throw Error("账号已切换");
  saveSnapshot(name, data);
  return data;
}
export async function lyricText(track, force = false) {
  const custom = await readData("lyrics." + track.id).catch(() => null);
  if (sourceOf(track) === "bilibili") return custom || "";
  if (custom || track.lyrics || sourceOf(track) === "local")
    return custom || track.lyrics || "";
  const name = providerKey(sourceOf(track), "lrc2:" + track.id);
  const result = await cached(
    name,
    async () => {
      const { lyrics, translation } = await api("/v1/mobile/music/lyrics", {
        track: trackRequest(track),
      });
      return translation && lyrics
        ? { original: lyrics, translation }
        : lyrics || translation || "";
    },
    7 * 86400000,
    force,
  );
  if (!result) {
    ram.delete(key(name));
    deleteData(key(name)).catch(() => {});
  }
  return result;
}
const pool = new Map();
let priority = null;

function cancelResolves(keep) {
  if (!keep) siteCooldown.clear();
  for (const [id, job] of pool) {
    if (id === keep) continue;
    pool.delete(id);
    job.controller.abort();
  }
}

// 手动点歌接管同一首的预取请求，取消其他歌曲还没完成的解析。
export function focusPlayback(track) {
  const job = track ? { id: key(fileKey(track)) } : null;
  priority = job;
  cancelResolves(job?.id);
  return () => {
    if (priority === job) priority = null;
  };
}

// 仅传递服务端用于识别歌曲和核对版本的字段，避免附上整张歌单、歌词和图片数据。
export function trackRequest(track) {
  const {
    id,
    rid,
    mid,
    source,
    title,
    artist,
    album,
    albumId,
    albumAudioId,
    duration,
    freeSign,
    vip,
    cover,
  } = track;
  return {
    id,
    rid,
    mid,
    source,
    provider: sourceOf(track),
    ...(track.quality ? { quality: track.quality } : {}),
    title,
    artist,
    album,
    albumId,
    albumAudioId,
    duration,
    freeSign,
    vip,
    cover:
      typeof cover === "string" && cover.startsWith("https://")
        ? cover.slice(0, 2048)
        : undefined,
  };
}

export function cachedAudioUrl(url) {
  return desktop && /^(?:asset:|https?:\/\/asset\.localhost\/)/.test(url);
}
export function playbackSource(track, url) {
  if (cachedAudioUrl(url))
    return { ...track, cacheHit: true };
  const resolved = streams.get(key(fileKey(track)));
  if (resolved?.url !== url) return track;
  const row = resolved.playbackTrack?.id ? resolved.playbackTrack : track;
  return { ...row, localResolved: !!resolved.localResolved, streamQuality: resolved.quality };
}
export function invalidateStream(track) {
  streams.delete(key(fileKey(track)));
}
const siteCooldown = new Map();
function resolveTrack(track, force, signal) {
  const item = trackRequest(track);
  const { provider } = item;
  const request = (s) => api(resolvePath, {
    track: item,
    ...(force ? { refresh: true } : {}),
    ...(track.quality ? { quality: track.quality } : {}),
  }, "POST", s);
  // 仅官网登录的网易云已在平台层本机处理，不重复发起解析。
  if (provider === "netease" && usesLocalNetease())
    return request(signal).then(data => ({ ...data, localResolved: true }));
  const params = desktop && !force && owner && sitePlaybackRequest(item);
  if (!params || siteCooldown.get(provider) > Date.now() ||
      !load("site." + owner + "." + provider, null)?.checkedAt) return request(signal);
  return resolveLocalFirst(async (s) => {
    try {
      const data = await invoke(provider === "qq" ? "qq_resolve" : "netease_request", params);
      s.throwIfAborted();
      if (!/^http:\/\/mintstream\.localhost\/[a-f0-9]{32}$/.test(data?.url))
        throw Error("无效的本机播放地址");
      return data;
    } catch (error) {
      if (!s.aborted && !/权限|试听/.test(String(error)))
        siteCooldown.set(provider, Date.now() + 20000);
      throw error;
    }
  }, request, signal);
}
async function timedStream(track, force = false) {
  const id = key(fileKey(track)),
    stamp = epoch;
  const hit = streams.get(id);
  if (!force && hit && hit.expires > Date.now()) return hit.url;
  if (pool.has(id)) return pool.get(id).task;
  if (force) streams.delete(id);
  const controller = new AbortController();
  const task = (
    priority?.id === id
      ? Promise.resolve()
      : waitForRetry(30, controller.signal)
  )
    .then(() => resolveTrack(track, force, controller.signal))
    .then((data) => {
      controller.signal.throwIfAborted();
      if (stamp !== epoch) throw Error("账号已切换");
      const { url } = data;
      if (streams.size > 64) streams.delete(streams.keys().next().value);
      streams.set(id, {
        url,
        quality: data.quality,
        localResolved: data.localResolved,
        playbackTrack: data.playbackTrack,
        expires: Date.now() + 180000,
      });
      return url;
    })
    .finally(() => {
      if (pool.get(id)?.task === task) pool.delete(id);
    });
  pool.set(id, { task, controller });
  return task;
}
export async function playable(track, force = false, signal) {
  signal?.throwIfAborted();
  if (sourceOf(track) === "local") return track.url;
  const stamp = epoch;
  if (
    desktop &&
    audioEnabled &&
    !shouldSkipAudioCache(track) &&
    !(sourceOf(track) === "netease" && usesLocalNetease())
  ) {
    const path = await call(force ? "remove" : "get", track.id, track.quality).catch(
      () => null,
    );
    if (epoch !== stamp) throw Error("账号已切换");
    signal?.throwIfAborted();
    if (path && !force) return convertFileSrc(path);
  }
  if (priority && priority.id !== key(fileKey(track)))
    throw new DOMException("已切换歌曲", "AbortError");
  return timedStream(track, force);
}
export function storeAudio(track) {
  if (
    !desktop ||
    !audioEnabled ||
    (sourceOf(track) === "netease" && usesLocalNetease()) ||
    shouldSkipAudioCache(track) ||
    ["local", "bilibili"].includes(sourceOf(track))
  )
    return;
  const k = key(fileKey(track));
  if (streams.get(k)?.localResolved) return;
  if (downloads.has(k)) return downloads.get(k);
  if (downloads.size >= 2) return;
  const task = call("fill", track.id, track.quality)
    .catch(() => {})
    .finally(() => {
      if (downloads.get(k) === task) downloads.delete(k);
    });
  downloads.set(k, task);
  return task;
}
export function warmTrack(track, audio = true, intentOnly = false) {
  if (
    !enabled ||
    !track?.id ||
    ["local", "bilibili"].includes(sourceOf(track)) ||
    (priority && priority.id !== key(fileKey(track)))
  )
    return;
  const stamp = epoch;
  if (!intentOnly) lyricText(track).catch(() => {});
  // 授权可在内存中提前准备。受限歌曲仍不得写入磁盘。
  if (audio && audioEnabled)
    return playable(track)
      .then(() => {
        if (!intentOnly && epoch === stamp && !priority && !shouldSkipAudioCache(track))
          void storeAudio(track);
      })
      .catch(() => {});
}
const warmedCovers = new Map();
export function warmLists(db, statuses, source) {
  const stamp = epoch;
  let alive = true;
  const valid = () => alive && enabled && epoch === stamp;
  if (!valid()) return () => {};
  const queue = [],
    covers = [],
    seen = new Set();
  function include(item, provider) {
    if (!item?.id || item.ids || item.music?.length || !provider) return;
    const id = provider + ":" + item.id;
    if (!seen.has(id)) {
      seen.add(id);
      queue.push(() => getPlaylist(item, provider));
    }
  }
  for (const l of db.favoritePlaylists || []) include(l, l.provider);
  const providers = statuses
    .filter((s) => s.authenticated ?? s.connected)
    .map((s) => s.id)
    .sort((a, b) => Number(b === source) - Number(a === source));
  for (const id of providers.reverse())
    queue.unshift(async () => {
      const r = await platformLibrary(id);
      for (const l of r.items || []) include(l, id);
    });
  const ids = new Set([
    ...db.liked,
    ...db.history.slice(0, 20),
    ...db.playlists.flatMap((x) => x.ids),
  ]);
  const urls = [
    ...new Set(
      db.tracks
        .filter((t) => ids.has(t.id) && t.cover?.startsWith("https://"))
        .map((t) => t.cover),
    ),
  ];
  for (const url of urls
    .filter((url) => Date.now() - (warmedCovers.get(url) || 0) > 30 * 60 * 1000)
    .slice(0, 40 + lookahead * 32))
    covers.push(
      () =>
        new Promise((resolve) => {
          const img = new Image();
          img.fetchPriority = "low";
          const timeout = setTimeout(() => {
            img.removeAttribute("src");
            resolve();
          }, 4000);
          img.onload = () => {
            clearTimeout(timeout);
            warmedCovers.set(url, Date.now());
            if (warmedCovers.size > 500)
              warmedCovers.delete(warmedCovers.keys().next().value);
            resolve();
          };
          img.onerror = () => {
            clearTimeout(timeout);
            resolve();
          };
          img.src = url;
        }),
    );
  async function worker() {
    while (valid() && (queue.length || covers.length)) {
      if (
        priority ||
        document.hidden ||
        navigator.onLine === false ||
        navigator.connection?.saveData
      ) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      const fetchingList = queue.length > 0;
      const job = queue.shift() || covers.shift();
      try {
        await job();
      } catch (error) {
        if (error.status === 429 || error.status === 401 || error.retryable)
          return;
      }
      await new Promise((r) => setTimeout(r, fetchingList ? 600 : 65));
    }
  }
  const timer = setTimeout(() => {
    worker();
  }, 450);
  return () => {
    alive = false;
    clearTimeout(timer);
  };
}
