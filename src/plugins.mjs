export const permissions = {
  playback: "播放控制",
  metadata: "当前歌曲与播放事件",
  queue: "读取和编辑队列",
  library: "查询曲库和收藏",
  favorites: "修改收藏",
  search: "搜索当前音源",
  navigation: "页面跳转",
  settings: "音量、倍速和播放顺序",
  storage: "插件独立存储",
  ui: "自定义面板与通知",
};
export function decodePlugin(input) {
  if (typeof input !== "string" || input.length > 512 * 1024)
    throw Error("插件不能超过 512 KB");
  let p;
  try {
    p = JSON.parse(input.replace(/^\uFEFF/, ""));
  } catch {
    throw Error("请选择有效的 .mint.json 插件文件");
  }
  if (
    p?.api !== 1 ||
    typeof p.id !== "string" ||
    !/^([a-z][a-z0-9-]{1,31}\.)+[a-z][a-z0-9-]{1,31}$/.test(p.id) ||
    p.id.length > 95 ||
    typeof p.name !== "string" ||
    !p.name.trim() ||
    p.name.length > 48 ||
    typeof p.code !== "string" ||
    !p.code.trim() ||
    typeof p.version !== "string" ||
    p.version.length > 24
  )
    throw Error("插件格式或接口版本不受支持");
  if (
    !Array.isArray(p.permissions) ||
    p.permissions.some(
      (x) => typeof x !== "string" || !Object.hasOwn(permissions, x),
    )
  )
    throw Error("插件声明了未知权限");
  return {
    id: p.id,
    name: p.name.trim(),
    version: p.version,
    api: 1,
    permissions: [...new Set(p.permissions)],
    code: p.code,
    description: String(p.description || "").slice(0, 200),
    enabled: false,
  };
}
export function metadata(track) {
  if (!track) return null;
  const { id, title, artist, album, duration, provider } = track;
  return {
    id,
    title,
    artist,
    album: typeof album === "string" ? album : "",
    duration,
    provider,
  };
}
export const methods = {
  state: "metadata",
  toggle: "playback",
  next: "playback",
  previous: "playback",
  seek: "playback",
  play: "playback",
  queue: "queue",
  enqueue: "queue",
  find: "library",
  favorites: "library",
  like: "favorites",
  search: "search",
  navigate: "navigation",
  configure: "settings",
  get: "storage",
  set: "storage",
  render: "ui",
  notify: "ui",
};
export function checkCall(plugin, msg) {
  if (
    !Number.isSafeInteger(msg?.id) ||
    !Array.isArray(msg.args) ||
    typeof msg.method !== "string" ||
    !Object.hasOwn(methods, msg.method) ||
    !plugin.permissions.includes(methods[msg.method])
  )
    throw Error("未授予此权限");
  if (JSON.stringify(msg.args).length > 65536) throw Error("参数过长");
}
