// 只有官网会话可以在本机完成授权。输入中不接受 URL、Cookie 或请求头。
export function sitePlaybackRequest(track) {
  if (track.provider === "netease") {
    const id = String(track.rid || track.id || "").replace(/^ne-/, "");
    if (!/^\d{1,18}$/.test(id)) return;
    const quality = Number(track.quality);
    if (track.quality && ![128000, 192000, 320000, 999000].includes(quality))
      return;
    return { action: "resolve", id, ...(quality ? { quality } : {}) };
  }
  if (track.provider === "qq" && !track.quality) {
    const id = String(
      track.mid || (track.id?.startsWith("qq-") ? track.id.slice(3) : ""),
    );
    if (/^[a-zA-Z0-9]{1,32}$/.test(id)) return { id };
  }
}

// 给本地请求一个短暂的先手时间，避免正常播放同时请求两端。
// 本机响应慢时服务器可以先完成。任何一路失败都不会覆盖另一路的成功。
export async function resolveLocalFirst(local, remote, signal, delay = 450) {
  signal.throwIfAborted();
  const controller = new AbortController();
  return new Promise((resolve, reject) => {
    let settled = false,
      started = false,
      localDone = false,
      remoteError;
    const finish = (done, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      controller.abort();
      done(value);
    };
    const cancel = () =>
      finish(
        reject,
        signal.reason || new DOMException("已切换歌曲", "AbortError"),
      );
    const startServer = async () => {
      if (started || settled) return;
      started = true;
      try {
        const data = await remote(controller.signal);
        finish(resolve, data);
      } catch (error) {
        remoteError = error;
        if (localDone) finish(reject, error);
      }
    };
    const timer = setTimeout(startServer, delay);
    signal.addEventListener("abort", cancel, { once: true });
    Promise.resolve()
      .then(() => {
        signal.throwIfAborted();
        return local(controller.signal);
      })
      .then((data) => {
        if (data?.url) finish(resolve, { ...data, localResolved: true });
        else unavailable();
      }, unavailable);
    function unavailable() {
      localDone = true;
      if (remoteError) finish(reject, remoteError);
      else startServer();
    }
  });
}
