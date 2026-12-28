// 只保留邻近封面的解码结果。已离开预取范围的任务不再启动。
export function createWallCache(
  makeImage = () => new Image(),
  budget = 48 * 1024 * 1024,
) {
  const images = new Map(),
    running = new Set();
  let pending = [],
    bytes = 0,
    closed = false,
    scheduled = false;
  function schedule() {
    if (scheduled || closed || !pending.length || running.size >= 3) return;
    scheduled = true;
    const run = () => {
      scheduled = false;
      while (!closed && running.size < 3 && pending.length) {
        const [url, privateReferrer] = pending.shift();
        if (running.has(url) || images.has(url)) continue;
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
            images.set(url, { img, size });
            bytes += size;
            while (bytes > budget || images.size > 88) {
              const key = images.keys().next().value;
              bytes -= images.get(key).size;
              images.delete(key);
            }
          })
          .catch(() => {})
          .finally(() => {
            running.delete(url);
            schedule();
          });
      }
    };
    if (typeof requestIdleCallback === "function")
      requestIdleCallback(run, { timeout: 140 });
    else setTimeout(run, 16);
  }
  return {
    warm(entries) {
      if (closed) return;
      const unique = new Map(entries);
      pending = [];
      for (const [url, policy] of unique) {
        if (!url || running.has(url)) continue;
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
