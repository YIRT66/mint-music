import { anySignal, timeoutSignal } from "./abortSignals.mjs";
import { isNativeAndroid, phone } from "./androidBridge.mjs";
import { invoke, isTauri, convertFileSrc } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  usesLocalNetease,
  setLocalNetease,
  neteaseRoute,
  localRequest,
} from "./netease";
import { load } from "./core.mjs";
import {
  requestLimits,
  resolvePath,
  responseError,
  transportEvent,
  waitForRetry,
} from "./network.mjs";

export const desktop = isTauri();
export const win = desktop ? getCurrentWindow() : null;
export const author = () => isNativeAndroid ? phone("external", {url:"https://space.bilibili.com/1247730173"}) :
  desktop
    ? invoke("open_author")
    : window.open(
        "https://space.bilibili.com/1247730173",
        "_blank",
        "noopener",
      );
export const hasSession = () => isNativeAndroid ? phone("session") :
  desktop
    ? invoke("has_session")
    : Promise.resolve(!!sessionStorage.getItem("mint.session"));
let sessionVersion = 0;
export async function clearSession() {
  sessionVersion++;
  setLocalNetease(false);
  if(isNativeAndroid) await phone("clear");
  else if (desktop) await invoke("forget_session");
  else sessionStorage.removeItem("mint.session");
}

async function send(path, method, body, timeoutMs, signal, fallback = false) {
  signal?.throwIfAborted();
  if(isNativeAndroid) {
    try {
      const data=await phone("api",{path,method,body,timeoutMs},signal);
      return {status:200,data};
    } catch(error) {
      signal?.throwIfAborted();
      return {status:error.status||0,data:{error:error.message},failure:error.status?undefined:"network"};
    }
  }
  if (desktop) {
    const requestId = signal ? crypto.randomUUID() : null;
    const cancel = () =>
      invoke("cancel_resolve", { requestId }).catch(() => {});
    if (requestId) signal.addEventListener("abort", cancel, { once: true });
    try {
      return await invoke("request", {
        path,
        method,
        body: body ?? null,
        timeoutMs,
        fallback,
        requestId,
      });
    } catch (e) {
      throw new Error(String(e));
    } finally {
      if (requestId) signal.removeEventListener("abort", cancel);
    }
  }
  const token =
    path === "/v1/mobile/stage/direct"
      ? null
      : sessionStorage.getItem("mint.session");
  const deadline = timeoutSignal(timeoutMs);
  let status = 0;
  try {
    const response = await fetch(path, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      signal: signal ? anySignal([deadline, signal]) : deadline,
    });
    status = response.status;
    const data = await response.json();
    return { status, data };
  } catch (e) {
    signal?.throwIfAborted();
    const failure = deadline.aborted
      ? "timeout"
      : e instanceof SyntaxError
        ? "invalid"
        : status
          ? "interrupted"
          : "network";
    return { status, failure };
  }
}

export async function api(
  path,
  body,
  method = body === undefined ? "GET" : "POST",
  signal,
) {
  const version = sessionVersion;
  const limits = requestLimits(path, method);
  let recovery = false;
  const record = (detail) =>
    window.dispatchEvent(new CustomEvent("mint-network", { detail }));
  const auth = /^\/v1\/auth\/(login|register)$/.test(path);
  for (let attempt = 0; attempt < limits.length; attempt++) {
    if (attempt) await waitForRetry(250 + Math.random() * 200, signal);
    if (version !== sessionVersion) throw Error("账号已切换");
    const local = usesLocalNetease() && neteaseRoute(path, body, method);
    const reply = local
      ? await localRequest(local, signal)
      : await send(path, method, body, limits[attempt], signal, recovery);
    signal?.throwIfAborted();
    if (version !== sessionVersion) throw Error("账号已切换");
    const error = responseError(reply, path === resolvePath, desktop);
    if (error) {
      if (
        error.status === 401 &&
        !error.failure &&
        !auth &&
        path !== "/v1/mobile/stage/direct" &&
        path !== "/v1/auth/logout"
      ) {
        // 音源返回 401 时单独核对主账号，避免误清除仍有效的薄荷登录。
        const identity = path.startsWith("/v1/mobile/music/")
          ? await send("/v1/auth/me", "GET", undefined, 7000, signal)
          : null;
        if (
          version === sessionVersion &&
          (!identity || (identity.status === 401 && !identity.failure))
        )
          window.dispatchEvent(new CustomEvent("mint-session-expired"));
      }
      const event = !local && transportEvent(error);
      if (event) record(event);
      if (
        path === resolvePath &&
        body?.track?.provider === "qishui" &&
        attempt === 1 &&
        error.status === 502 &&
        error.failure === "invalid"
      )
        limits.push(9000);
      if (error.retryable && attempt + 1 < limits.length) {
        recovery = !!event;
        continue;
      }
      throw error;
    }
    if (recovery) record("net_recovered");
    if (auth) {
      if (!reply.data.user?.id || (!desktop && !isNativeAndroid && !reply.data.token))
        throw Error("服务器返回的登录信息不完整，请重新登录");
      sessionVersion++;
      setLocalNetease(false);
      if (!desktop && !isNativeAndroid && reply.data.token) {
        sessionStorage.setItem("mint.session", reply.data.token);
        delete reply.data.token;
      }
    }
    return reply.data;
  }
}
let connection;
function store(action, mode = 'readwrite') {
  connection ??= new Promise((resolve, reject) => {
    const open = indexedDB.open("mint2", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("media");
    open.onsuccess = () => {
      const db = open.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      db.onclose = () => { connection = undefined; };
      resolve(db);
    };
    open.onerror = () => { connection = undefined; reject(open.error); };
  });
  return connection.then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction("media", mode);
        const req = action(tx.objectStore("media"));
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx.error);
      }),
  );
}
export const readData = (key) => store((s) => s.get(key), "readonly");
export const writeData = (key, data) => store((s) => s.put(data, key));
export const deleteData = (key) => store((s) => s.delete(key));
export async function cacheKeys(prefix, clear = false, limit = 0) {
  const range = IDBKeyRange.bound(prefix, prefix + "\uffff");
  if (clear) {
    await store((s) => s.delete(range));
    return [];
  }
  const keys = await store((s) => s.getAllKeys(range), "readonly");
  if (!limit || keys.length <= limit) return keys;
  // 每批在同一个只读事务里只取一次元数据，避免逐条开启数百个事务。
  const candidates = keys.filter(k => !k.endsWith(":profile") && !k.endsWith(":cloud"));
  const old = [];
  for (let i = 0; i < candidates.length; i += 40) {
    const batch = candidates.slice(i, i + 40);
    await store(s => {
      let req;
      for (const k of batch) {
        const read = s.get(k);
        read.onsuccess = () => {
          const value = read.result;
          if (value) old.push([value.at || 0, k]);
        };
        req = read;
      }
      return req;
    }, "readonly");
  }
  old.sort((a, b) => a[0] - b[0]);
  const stale = old.slice(0, keys.length - limit);
  const removed = new Set();
  if (stale.length) await store(s => {
    let last;
    for (const [at,key] of stale) {
      const read = s.get(key);
      read.onsuccess = () => {
        // 清理过程中可能有歌曲刚被刷新，保留新记录。
        if (read.result && (read.result.at || 0) === at) {
          s.delete(key);
          removed.add(key);
        }
      };
      last = read;
    }
    return last;
  });
  return keys.filter(k => !removed.has(k));
}
const urls = new Map();
function blobUrl(key, blob) {
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(blob));
  return urls.get(key);
}
export async function localFiles({
  pick = false,
  folder = false,
  remove = null,
  files = [],
  dropped = false,
  onProgress,
} = {}) {
  let entries;
  if (desktop) {
    entries = await invoke("local_files", { pick, folder, remove, dropped });
    entries.forEach((t) => {
      t.url = convertFileSrc(t.path);
    });
  } else {
    let rows = (await readData("browser-files")) || [];
    rows = rows.filter((t) => t.id !== remove);
    const seen = new Set(rows.map((row) => row.id));
    for (const file of files) {
      if (!/\.(mp3|m4a|aac|flac|ogg|opus|wav|webm)$/i.test(file.name)) continue;
      const id =
        "file-" +
        (file.webkitRelativePath || file.name) +
        "-" +
        file.size +
        "-" +
        file.lastModified;
      if (seen.has(id)) continue;
      seen.add(id);
      rows.push({
        filename: file.name,
        name: file.name.replace(/\.[^.]+$/, ""),
        file,
        id,
      });
    }
    if (remove || files.length) await writeData("browser-files", rows);
    entries = rows.map((t) => ({ ...t, url: blobUrl(t.id, t.file) }));
  }
  onProgress?.(0, entries.length);
  const cache = (await readData("metadata")) || {};
  if (remove) {
    delete cache[remove];
    for (const key of [remove, remove + "-art"]) {
      if (urls.has(key)) {
        URL.revokeObjectURL(urls.get(key));
        urls.delete(key);
      }
    }
  }
  const songs = new Array(entries.length);
  let cursor = 0,
    completed = 0,
    lastReport = performance.now(),
    changed = !!remove;
  // 限制并发，避免整张专辑同时解码封面；按原目录顺序返回。
  async function readNext() {
    while (cursor < entries.length) {
      const i = cursor++;
      const { id, url, name, file } = entries[i];
      if (!cache[id]) {
        const info = { title: name, artist: "", album: "", duration: 0 };
        try {
          const { parseBlob } = await import("music-metadata");
          const blob =
            file ||
            (await fetch(url, { headers: { Range: "bytes=0-2097151" } }).then(
              (r) => r.blob(),
            ));
          const { common, format } = await parseBlob(blob, { duration: true });
          info.title = common.title || name;
          info.artist = common.artist || "";
          info.album = common.album || "";
          info.duration = Math.round(format.duration || 0);
          const pic = common.picture?.[0];
          if (pic?.data && pic.data.length < 5e6)
            info.art = new Blob([pic.data], { type: pic.format });
          if (common.lyrics?.[0]?.text) info.lyrics = common.lyrics[0].text;
        } catch {
          /* 缺少标签时仍可按文件名播放 */
        }
        changed = true;
        cache[id] = info;
      }
      const { art, ...info } = cache[id];
      songs[i] = {
        filename: file?.name || entries[i].path?.split(/[\\/]/).pop(),
        ...info,
        id,
        url,
        provider: "local",
        source: "本地",
        cover: art
          ? blobUrl(id + "-art", art)
          : "/art/album-" + (i % 6) + ".webp",
      };
      completed++;
      if (onProgress && (completed === entries.length || performance.now() - lastReport >= 160)) {
        lastReport = performance.now();
        onProgress(completed, entries.length);
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(3, entries.length) }, readNext),
  );
  if (changed) await writeData("metadata", cache);
  return songs;
}
export function savedPrefs(defaults) {
  const v = { ...defaults, ...load("preferences", {}) };
  // 旧版会把默认的 system 自动写入配置。迁移时保留已经关闭动效的选择。
  if (v.reduce || v.motion === "reduced") v.motion = "reduced";
  else if (v.motion !== "system" || !v.motionChosen) v.motion = "full";
  v.reduce = v.motion === "reduced";
  if (v.guestMode) v.source = "local";
  if (!["zh", "en"].includes(v.language)) v.language = "zh";
  return v;
}
