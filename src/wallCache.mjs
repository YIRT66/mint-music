// 只保留邻近封面的解码结果。已离开预取范围的任务不再启动。
export function createWallCache(
  makeImage = () => new Image(),
  budget = 48 * 1024 * 1024,
) {
  const concurrency = Math.max(
    3,
    Math.min(6, Math.ceil(budget / (24 * 1024 * 1024))),
  );
  const failures = new Map(),
    decoded = new Map();
  const images = new Map(),
    running = new Set();
  let rank = new Map(),
    pending = [],
    bytes = 0,
    closed = false,
    scheduled = false;
  function schedule() {
    if (scheduled || closed || !pending.length || running.size >= concurrency)
      return;
    scheduled = true;
    const run = () => {
      scheduled = false;
      while (!closed && running.size < concurrency && pending.length) {
        const [url, privateReferrer] = pending.shift();
        if (running.has(url) || images.has(url)) continue;
        if (
          decoded.has(url) &&
          bytes + decoded.get(url) > budget &&
          ![...images.keys()].some(
            (key) => (rank.get(key) ?? Infinity) > rank.get(url),
          )
        ) {
          continue;
        }
        running.add(url);
        const img = makeImage();
        img.decoding = "async";
        img.fetchPriority = "low";
        if (privateReferrer) img.referrerPolicy = "no-referrer";
        img.src = url;
        img
          .decode()
          .then(() => {
            const size = 4 * img.naturalWidth * img.naturalHeight;
            if (closed || !size || size > budget / 3) return;
            decoded.set(url, size);
            if (decoded.size > 512) decoded.delete(decoded.keys().next().value);
            images.set(url, { img, size });
            bytes += size;
            while (bytes > budget || images.size > 240) {
              let key,
                furthest = -1;
              for (const candidate of images.keys()) {
                const distance = rank.get(candidate) ?? Infinity;
                if (distance > furthest) {
                  furthest = distance;
                  key = candidate;
                }
                if (!Number.isFinite(distance)) break;
              }
              bytes -= images.get(key).size;
              images.delete(key);
            }
          })
          .catch(() => {
            if (!closed) {
              failures.set(url, Date.now() + 30000);
              if (failures.size > 256)
                failures.delete(failures.keys().next().value);
            }
          })
          .finally(() => {
            running.delete(url);
            schedule();
          });
      }
    };
    if (typeof requestIdleCallback === "function")
      requestIdleCallback(run, { timeout: 65 });
    else setTimeout(run, 16);
  }
  return {
    warm(entries) {
      if (closed) return;
      const unique = new Map(entries);
      rank = new Map([...unique.keys()].map((url, i) => [url, i]));
      pending = [];
      for (const [url, policy] of unique) {
        if (!url || failures.get(url) > Date.now() || running.has(url))
          continue;
        if (images.has(url)) {
          const record = images.get(url);
          images.delete(url);
          images.set(url, record);
        } else pending.push([url, policy]);
      }
      schedule();
    },
    clear() {
      closed = true;
      images.clear();
      failures.clear();
      decoded.clear();
      rank.clear();
      bytes = 0;
      pending = [];
    },
    get bytes() {
      return bytes;
    },
    get size() {
      return images.size;
    },
  };
}
let shared, capacity;
export function getWallCache(mb = 96) {
  const size = Math.min(256, Math.max(48, Number(mb) || 96)) * 1024 * 1024;
  if (!shared || capacity !== size) {
    resetWallCache();
    capacity = size;
    shared = createWallCache(undefined, size);
  }
  return shared;
}
export function wallStats() {
  return { wallBytes: shared?.bytes ?? 0, wallCount: shared?.size ?? 0 };
}
export function resetWallCache() {
  shared?.clear();
  shared = undefined;
}
