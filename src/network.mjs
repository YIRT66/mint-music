export const resolvePath = "/v1/mobile/music/resolve";
const safeReads = new Set([
  "/v1/auth/me",
  "/v1/legal/status",
  "/v1/mobile/platforms",
  "/v1/library",
  "/v1/mobile/music/library",
  "/v1/mobile/music/search",
  "/v1/mobile/music/playlists",
  "/v1/mobile/music/recommend",
  "/v1/mobile/music/discover",
]);
const gateway = new Set([408, 502, 503, 504, 520, 521, 522, 523, 524]);
const transientMessage =
  /超时|未响应|无响应|没有响应|连接失败|连接中断|连接被重置|网关错误|网关异常|网络异常|upstream (?:error|connect)|gateway timeout|服务暂不可用|接口暂不可用|timeout|timed out|fetch failed|ECONNRESET|bad gateway|service unavailable/i;
const permanentMessage =
  /权限|授权|版权|会员|登录|付费|试听|不可播放|无效|不支持|已下架|过于频繁|已切换/;

// 只有明确只读的接口能重试。平台有时也用 502 表示歌曲不可播放。
export function requestLimits(path, method) {
  const route = path.split("?")[0];
  if (route === "/v1/mobile/stage/direct") return [5200];
  if (method === "POST" && route === resolvePath) return [14000, 23000];
  if (method === "POST" && route === "/v1/mobile/music/lyrics")
    return [12000, 18000];
  if (method === "POST" && route === "/v1/mobile/music/playlist")
    return [14000, 23000];
  if (method === "GET" && route === "/v1/mobile/music/suggest")
    return [2300, 3600];
  if (method === "GET" && safeReads.has(route)) {
    if (route === "/v1/auth/me" || route === "/v1/legal/status")
      return [7000, 11000];
    return [16000, 23000];
  }
  return [40000];
}

function isStreamUrl(value, desktop) {
  if (typeof value !== "string") return false;
  // Rust 已验证上游 HTTPS 地址。WebView2 收到的是本机协议和临时句柄。
  if (desktop)
    return /^http:\/\/mintstream\.localhost\/[0-9a-f]{32}$/.test(value);
  if (!/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function responseError(
  { status = 0, failure, data },
  resolving,
  desktop = false,
) {
  const ok = status >= 200 && status < 300;
  const detail = typeof data?.error === "string" ? data.error.trim() : "";
  if (
    ok &&
    !failure &&
    data != null &&
    (!resolving || isStreamUrl(data?.url, desktop))
  )
    return null;
  if (failure === "cancelled")
    return new DOMException("已切换歌曲", "AbortError");
  const code = status ? "（HTTP " + status + "）" : "";
  let text = detail;
  if (!text) {
    if (status === 429) text = "请求过于频繁，请稍后再试";
    else if (status === 401) text = "登录已过期，请重新登录";
    else if (status === 403) text = "服务器拒绝了请求";
    else if (status === 413) text = "请求内容过大";
    else if (
      failure === "timeout" ||
      status === 408 ||
      status === 504 ||
      status === 524
    )
      text = resolving ? "获取播放地址超时" : "服务器响应超时";
    else if (failure === "connect")
      text = "未能建立服务器连接，请检查网络或代理设置";
    else if (failure === "network") text = "无法连接薄荷音乐服务器，请检查网络";
    else if (failure === "interrupted") text = "接收数据时连接中断";
    else if (status === 502 && failure === "invalid")
      text = "网关暂时无法连接上游服务";
    else if (gateway.has(status))
      text = resolving ? "播放服务暂时不可用" : "服务暂时不可用";
    else if (ok && failure === "invalid" && resolving)
      text = "播放服务返回的数据不完整或格式异常";
    else if (ok && resolving) text = "音源未返回有效的播放地址";
    else text = ok ? "服务器返回的数据格式异常" : "服务请求失败";
    if (!ok) text += code;
  }
  const retryable =
    !permanentMessage.test(detail) &&
    ((!status &&
      ["timeout", "connect", "network", "interrupted"].includes(failure)) ||
      (ok && (!detail || transientMessage.test(detail))) ||
      (gateway.has(status) && (!detail || transientMessage.test(detail))) ||
      (status === 500 && transientMessage.test(detail)));
  return Object.assign(new Error(text), { status, retryable, failure });
}

export function transportEvent(error) {
  if (error?.name === "AbortError" || !error?.retryable) return;
  if (error.failure === "timeout" || [408, 504, 524].includes(error.status))
    return "net_timeout";
  if (!error.status) return "net_connect";
  if (gateway.has(error.status)) return "net_gateway";
}

export function waitForRetry(ms, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const finish = () => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal?.addEventListener("abort", cancel, { once: true });
  });
}
