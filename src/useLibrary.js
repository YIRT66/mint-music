import { useRef, useState, useEffect } from "react";
import { api, readData, writeData } from "./platform";
import { emptyLibrary } from "./core.mjs";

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
    activeKey = useRef("");
  // 断网期间保留当前视图和待合并操作，重连后先取云端的新版本。
  const retryRead = () => setRetry((x) => x + 1);
  useEffect(() => {
    const version = ++sequence.current;
    setError("");
    const sameLibrary = activeKey.current === key;
    if (!sameLibrary || !authorized) {
      latest.current = null;
      edits.current = [];
      retries.current = 0;
    }
    activeKey.current = key;
    let timer;
    const reconnect = () => {
      if (sequence.current === version) retryRead();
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
    async function restore() {
      await chain.current;
      if (version !== sequence.current) return;
      if (online && !latest.current) {
        const saved = await snapshot("cloud");
        if (version !== sequence.current) return;
        if (saved) {
          const db = { ...emptyLibrary(), ...saved };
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
      latest.current = db;
      refreshing.current = false;
      if (online) saveSnapshot("cloud", db);
      setState({ key, db });
      if (online && pending.length) persist(db, version);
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
      window.removeEventListener("online", reconnect);
    };
  }, [key, online, authorized, retry]);
  const ready =
    state.key === key && !!latest.current && (!online || authorized);
  function change(fn) {
    if (!ready || !latest.current) return;
    const db = fn(latest.current);
    latest.current = db;
    setState({ key, db });
    if (online && refreshing.current) {
      edits.current.push(fn);
      return;
    }
    persist(db, sequence.current);
  }
  function persist(db, version) {
    chain.current = chain.current
      .then(async () => {
        if (online) {
          // 每次 PUT 都是完整曲库。跳过排队时已被更新内容取代的副本。
          if (sequence.current !== version || latest.current !== db) return;
          await api("/v1/library", db, "PUT");
          if (sequence.current === version) {
            setError("");
            saveSnapshot("cloud", db);
          }
        } else await writeData(storeKey, db);
      })
      .catch((e) => {
        if (sequence.current === version && latest.current === db) {
          setError(e.message);
          if (!online) notify(e.message);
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
    flush: () => chain.current,
  };
}
