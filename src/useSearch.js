import { useMemo, useEffect, useState } from "react";
import { buildSearch } from "./searchIndex.mjs";

// 联想、结果和歌单共用同一份索引。工作线程只接收检索字段，不传音频、封面或凭据。
function createEngine() {
  let worker,
    lookup,
    rows = [],
    songs = new Map(),
    sequence = 0;
  const pending = new Map();
  function fallback() {
    worker?.terminate();
    worker = null;
    lookup = buildSearch(rows);
    for (const request of pending.values())
      request.resolve(
        lookup(request.term, request.limit, request.fuzzy).map((x) =>
          songs.get(x.id),
        ),
      );
    pending.clear();
  }
  function cancel() {
    for (const task of pending.values()) task.resolve([]);
    pending.clear();
  }
  return {
    set(items) {
      const same =
        rows.length === items.length &&
        rows.every(
          (r, i) =>
            r.id === items[i].id &&
            r.title === items[i].title &&
            r.artist === items[i].artist &&
            r.album === items[i].album,
        );
      songs = new Map(items.map((row) => [row.id, row]));
      if (same && (worker || lookup)) return;
      cancel();
      rows = items.map(({ id, title, album, artist }) => ({
        id,
        title,
        album,
        artist,
      }));
      if (rows.length < 120) {
        fallback();
        return;
      }
      try {
        worker ??= new Worker(new URL("./search.worker.js", import.meta.url), {
          type: "module",
        });
        worker.onerror = (event) => {
          event.preventDefault();
          fallback();
        };
        worker.onmessage = ({ data: { id, ids } }) => {
          pending
            .get(id)
            ?.resolve(ids.map((key) => songs.get(key)).filter(Boolean));
          pending.delete(id);
        };
        worker.postMessage({ rows });
      } catch {
        fallback();
      }
    },
    find(term, limit = 5000, fuzzy = true) {
      if (!worker)
        return Promise.resolve(
          lookup?.(term, limit, fuzzy).map((row) => songs.get(row.id)) || [],
        );
      const id = ++sequence;
      return new Promise((resolve) => {
        pending.set(id, { resolve, term, limit, fuzzy });
        worker.postMessage({ id, term, limit, fuzzy });
      });
    },
    close() {
      cancel();
      worker?.terminate();
      worker = null;
      lookup = null;
    },
  };
}

export function useSearchIndex(tracks, lists, scope) {
  const engine = useMemo(() => createEngine(), [scope]);
  const [index, setIndex] = useState(null);
  useEffect(() => () => engine.close(), [engine]);
  useEffect(() => {
    engine.set(tracks);
    setIndex({ engine, find: engine.find });
  }, [tracks, engine]);
  const playlistSearch = useMemo(
    () =>
      buildSearch(
        lists.map((list) => ({ id: list.id, title: list.name, list })),
      ),
    [lists],
  );
  return useMemo(
    () => ({
      find: index?.engine === engine ? index.find : async () => [],
      lists: (text, limit) =>
        playlistSearch(text, limit).map((row) => row.list),
    }),
    [engine, index, playlistSearch],
  );
}
