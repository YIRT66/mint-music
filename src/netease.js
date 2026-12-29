import { invoke, isTauri } from "@tauri-apps/api/core";

let local = false,
  revision = 0;
export const usesLocalNetease = () => local;
export function setLocalNetease(value) {
  if (local === value) return;
  local = value;
  revision++;
}
export let neteaseMember = null;
export async function checkNetease() {
  if (!isTauri()) return false;
  try {
    const result = await invoke("netease_request", { action: "status" });
    neteaseMember = result.vip ?? null;
    return result.signed === true;
  } catch (e) {
    if (String(e).includes("网易云登录已失效")) return false;
    throw new Error(String(e));
  }
}
export function neteaseRoute(path, body, method) {
  const [route, params] = path.split("?");
  const action = route.match(/^\/v1\/mobile\/music\/(\w+)$/)?.[1];
  if (
    method === "GET" &&
    [
      "discover",
      "recommend",
      "library",
      "search",
      "playlists",
      "suggest",
    ].includes(action)
  ) {
    const query = new URLSearchParams(params);
    if (query.get("provider") === "netease")
      return {
        action,
        query: query.get("q") || "",
        page: Number(query.get("page") || 0),
      };
  }
  if (method === "POST" && ["playlist", "resolve", "lyrics"].includes(action)) {
    const item = action === "playlist" ? body?.playlist : body?.track;
    if (item?.provider === "netease")
      return {
        action,
        ...(action === "resolve" && item.quality
          ? { quality: Number(item.quality) }
          : {}),
        id: String(item.rid || item.id).replace(/^ne-/, ""),
      };
  }
}
export async function localRequest(args, signal) {
  const start = revision;
  signal?.throwIfAborted();
  try {
    const result = await invoke("netease_request", args);
    signal?.throwIfAborted();
    if (start !== revision) throw Error("账号已切换");
    return { status: 200, data: result };
  } catch (e) {
    signal?.throwIfAborted();
    if (start === revision && String(e).includes("网易云登录已失效"))
      window.dispatchEvent(new Event("mint-netease-expired"));
    throw e instanceof Error ? e : new Error(String(e));
  }
}
