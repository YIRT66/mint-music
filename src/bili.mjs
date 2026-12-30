import { invoke, isTauri } from "@tauri-apps/api/core";
export const isBili = (track) => track?.provider === "bilibili";
export const idPattern = /^(?:BV[a-zA-Z0-9]{10}|av\d{1,18})$/;
export const asTrack = (row, part = row.part || 1, startAt = 0) => {
  const item = row.pages?.[part - 1];
  return {
    id: "bili-" + row.bvid + "-" + part,
    bvid: row.bvid,
    part,
    startAt,
    provider: "bilibili",
    source: "哔哩哔哩",
    title: row.pages?.length > 1 && item?.title ? item.title : row.title,
    album: row.pages?.length > 1 ? row.title : "哔哩哔哩",
    artist: row.artist || "",
    cover: row.cover || "",
    duration: String(item?.duration || row.duration || 0)
      .split(":")
      .reduce((total, x) => total * 60 + (Number(x) || 0), 0),
  };
};
export function parseBili(raw) {
  const input = String(raw || "").trim();
  const direct = /^(BV[a-zA-Z0-9]{10}|av\d{1,18})(?:[?&]p=(\d+))?$/i.exec(
    input,
  );
  if (direct)
    return {
      id: direct[1].replace(/^bv/i, "BV").replace(/^av/i, "av"),
      part: Math.min(1000, Number(direct[2]) || 1),
      time: 0,
    };
  const match = input.match(
    /(?:https?:\/\/)?(?:www\.|m\.|player\.)?bilibili\.com\/[^\s<>，。】）]+|(?:https?:\/\/)?b23\.tv\/[^\s<>，。】）]+/i,
  );
  if (!match || (match.index > 0 && /[\w./@-]/.test(input[match.index - 1])))
    return null;
  try {
    const u = new URL(
      /^https?:/i.test(match[0]) ? match[0] : "https://" + match[0],
    );
    if (u.username || u.password || u.port) return null;
    let id = u.pathname.match(
      /^\/video\/(BV[a-zA-Z0-9]{10}|av\d{1,18})\/?$/,
    )?.[1];
    if (u.hostname === "b23.tv") {
      const code = u.pathname.match(/^\/([a-zA-Z0-9]{1,32})\/?$/)?.[1];
      return code ? { id: "short:" + code, part: 1, time: 0 } : null;
    }
    if (u.hostname === "player.bilibili.com" && u.pathname === "/player.html")
      id = u.searchParams.get("bvid") || "av" + u.searchParams.get("aid");
    if (!idPattern.test(id)) return null;
    const number = (field, max) =>
      Math.min(
        max,
        Math.max(0, Math.floor(Number(u.searchParams.get(field))) || 0),
      );
    return { id, part: number("p", 1000) || 1, time: number("t", 86400) };
  } catch {
    return null;
  }
}
export const siteUrl = (item) =>
  item?.bvid && idPattern.test(item.bvid)
    ? "https://www.bilibili.com/video/" + item.bvid + "/?p=" + (item.part || 1)
    : "https://www.bilibili.com/";
const cache = new Map();
export async function biliRequest(action, query = "", page = 1, force = false) {
  if (!isTauri()) throw Error("请从桌面版或实时预览 CMD 打开哔哩哔哩");
  const key = JSON.stringify([action, query, page]);
  const prior = cache.get(key);
  if (!force && prior?.expires > Date.now()) return prior.value;
  const data = await invoke("bili", { action, query, page }).catch((error) => {
    throw Error(String(error));
  });
  if (["music", "search", "detail"].includes(action)) {
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    cache.set(key, {
      value: data,
      expires: Date.now() + (action === "music" ? 600000 : 180000),
    });
  }
  return data;
}
