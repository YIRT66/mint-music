import { useRef, useState, useEffect } from "react";
import { api, readData, writeData } from "./platform";
import { emptyLibrary } from "./core.mjs";
import { mergePlayback } from "./playbackHistory.mjs";

import { snapshot, saveSnapshot } from "./cache";
// 优先显示快照。刷新期间把用户操作记录下来，合并到最新远端数据后再写回。
export function useLibrary(
  owner,
  online,
  authorized,
  notify,
  storeKey = "local",
) {
  const key = online ? "cloud." + owner : storeKey;
  const [state, setState] = useState({ key: "", db: emptyLibrary() }),
    [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const sequence = useRef(0),
    chain = useRef(Promise.resolve()),
    latest = useRef(null),
    refreshing = useRef(false),
    edits = useRef([]),
    retries = useRef(0),
    listens = useRef(new Map()),
    delayed = useRef(null),
    attempts = useRef(0),
    offlinePlayback = useRef(false),
    activeKey = useRef("");
  // 断网期间保留当前视图和待合并操作，重连后先取云端的新版本。
  const retryRead = () => setRetry((x) => x + 1);
  useEffect(() => {
    const version = ++sequence.current;
    setError("");
    const sameLibrary = activeKey.current === key;
    if (!sameLibrary || !authorized) {
      latest.current = null;
      listens.current.clear();
      attempts.current = 0;
      offlinePlayback.current = false;
      edits.current = [];
      retries.current = 0;
    }
    activeKey.current = key;
    let timer;
    const reconnect = () => {
      if (sequence.current === version) retryRead();
    };
    const syncListens = () => {
      if (
        offlinePlayback.current &&
        !refreshing.current &&
        listens.current.size
      ) {
        offlinePlayback.current = false;
        reconnect();
      }
    };
    if (online && !authorized) {
      if (owner !== "guest")
        snapshot("cloud").then((saved) => {
          if (saved && version === sequence.current)
            setState({ key, db: { ...emptyLibrary(), ...saved } });
        });
      return;
    }
    refreshing.current = online;
    if (online) window.addEventListener("online", syncListens);
    async function restore() {
      await chain.current;
      if (version !== sequence.current) return;
      if (online && !latest.current) {
        const [saved, backlog] = await Promise.all([
          snapshot("cloud"),
          snapshot("pending-listens"),
        ]);
        if (version !== sequence.current) return;
        if (Array.isArray(backlog)) {
          for (const entry of backlog) {
            if (entry?.track?.id && entry.stats)
              listens.current.set(entry.track.id, entry);
          }
        }
        if (saved) {
          const db = mergePlayback({ ...emptyLibrary(), ...saved }, [
            ...listens.current.values(),
          ]);
          latest.current = db;
          setState({ key, db });
        }
      }
      const saved = online
        ? (await api("/v1/library")).library
        : await readData(storeKey);
      if (version !== sequence.current) return;
      retries.current = 0;
      let db = { ...emptyLibrary(), ...saved };
      if (key === "local") {
        const real = (id) => !/^mint-[0-5]$/.test(id);
        db.tracks = db.tracks.filter((t) => real(t.id));
        db.history = db.history.filter(real);
        db.liked = db.liked.filter(real);
        db.playlists = db.playlists.map((p) => ({
          ...p,
          ids: (p.ids || []).filter(real),
        }));
        db.listenStats = Object.fromEntries(
          Object.entries(db.listenStats || {}).filter(([id]) => real(id)),
        );
      }
      const pending = edits.current.splice(0);
      for (const edit of pending) db = edit(db);
      if (online && listens.current.size)
        db = mergePlayback(db, [...listens.current.values()]);
      latest.current = db;
      refreshing.current = false;
      if (online) saveSnapshot("cloud", db);
      setState({ key, db });
      if (online && (pending.length || listens.current.size))
        persist(db, version);
    }
    restore().catch((e) => {
      if (version !== sequence.current) return;
      setError(e.message);
      if (online && e.retryable) {
        window.addEventListener("online", reconnect, { once: true });
        if (retries.current < 3)
          timer = setTimeout(reconnect, 5000 * 3 ** retries.current++);
      }
    });
    return () => {
      sequence.current++;
      clearTimeout(timer);
      clearTimeout(delayed.current);
      delayed.current = null;
      window.removeEventListener("online", reconnect);
      window.removeEventListener("online", syncListens);
    };
  }, [key, online, authorized, retry]);
  const ready =
    state.key === key && !!latest.current && (!online || authorized);
  function change(fn, { playback } = {}) {
    if (!ready || !latest.current) return;
    const db = fn(latest.current);
    latest.current = db;
    setState({ key, db });
    if (online && playback) {
      // 只写原平台曲目信息，不把本机音频地址带到云端。
      const { url, path, file, ...track } = playback;
      listens.current.set(track.id, { track, stats: db.listenStats[track.id] });
      saveSnapshot("pending-listens", [...listens.current.values()]);
    }
    if (online && refreshing.current) {
      edits.current.push(fn);
      return;
    }
    if (online && playback) {
      if (navigator.onLine === false) {
        clearTimeout(delayed.current);
        delayed.current = null;
        offlinePlayback.current = true;
        return;
      }
      schedule(sequence.current, 1800);
      return;
    }
    persist(db, sequence.current);
  }
  function schedule(version, delay) {
    clearTimeout(delayed.current);
    delayed.current = setTimeout(() => {
      if (version === sequence.current && !refreshing.current)
        persist(latest.current, version);
    }, delay);
  }
  function persist(db, version) {
    clearTimeout(delayed.current);
    delayed.current = null;
    chain.current = chain.current
      .then(async () => {
        if (online) {
          // 每次 PUT 都是完整曲库。跳过排队时已被更新内容取代的副本。
          if (sequence.current !== version || latest.current !== db) return;
          const batch = [...listens.current];
          await api("/v1/library", db, "PUT");
          if (sequence.current === version) {
            attempts.current = 0;
            offlinePlayback.current = false;
            for (const [id, entry] of batch)
              if (listens.current.get(id) === entry) listens.current.delete(id);
            if (batch.length)
              saveSnapshot("pending-listens", [...listens.current.values()]);
            setError("");
            saveSnapshot("cloud", db);
          }
        } else await writeData(storeKey, db);
      })
      .catch((e) => {
        if (sequence.current === version && latest.current === db) {
          setError(e.message);
          if (!online) notify(e.message);
          else if (listens.current.size && e.retryable) {
            if (navigator.onLine === false) offlinePlayback.current = true;
            else if (attempts.current < 3)
              schedule(version, 3500 * 3 ** attempts.current++);
          }
        }
      });
  }
  return {
    reload: () => {
      if (!error && authorized) setRetry((x) => x + 1);
    },
    db: state.key === key ? state.db : emptyLibrary(),
    ready,
    change,
    error,
    retry: () => {
      if (ready && !refreshing.current) {
        setError("");
        change((db) => db);
      } else {
        retries.current = 0;
        retryRead();
      }
    },
    flush() {
      if (delayed.current && latest.current && !refreshing.current)
        persist(latest.current, sequence.current);
      return chain.current;
    },
  };
}
