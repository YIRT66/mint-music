export { buildSearch } from "./searchIndex.mjs";

export const sources = {
  local: "本地音乐",
  bodian: "波点音乐",
  qq: "QQ 音乐",
  netease: "网易云音乐",
  kugou: "酷狗音乐",
  "kugou-concept": "酷狗概念版",
  qishui: "汽水音乐",
};
export const sourceOf = (t) =>
  t?.provider ||
  (t?.source === "波点"
    ? "bodian"
    : Object.keys(sources).find((k) => sources[k] === t?.source)) ||
  "local";
export const defaults = {
  guestMode: false,
  platformSync: true,
  captureWindow: false,
  cacheMB: 1024,
  preloadCount: 3,
  preferLocalAudio: true,
  wallMemory: 96,
  globalQuality: "auto",
  musicQuality: {},
  memberRouting: true,
  autoUpdates: true,
  shellMaterial: "classic",
  shellAlpha: 32,
  homeScene: "auto",
  homeRevision: 0,
  homeY: 50,
  language: "zh",
  theme: "light",
  accent: "ink",
  reduce: false,
  uiFont: "mint",
  startupMotion: true,
  autoHidePlayer: true,
  volume: 0.55,
  mode: "list",
  source: "local",
  resume: true,
  preload: true,
  compact: false,
  desktopLyrics: false,
  globalKeys: false,
  shortcuts: {},
  closeToTray: true,
  miniMode: "tray",
  miniInk: "adaptive",
  playerStyle: "cover",
  stageEngine: "folia",
  foliaMode: "auto",
  foliaBackground: "latent",
  foliaTone: "dark",
  foliaEdition: 0,
  stageScene: "auto",
  stageDirector: "cloud",
  stageArtwork: "auto",
  stageFace: "auto",
  stageLayout: "auto",
  stageEffects: {},
  stageEditions: {},
  stageInterlude: "auto",
  stageCamera: "auto",
  stageRoute: "auto",
  stageDistance: "auto",
  stageMotion: "auto",
  stageCameraStrength: 100,
  stageStrength: 100,
  stagePalette: "midnight",
  stageParticles: true,
  stageHide: true,
  stageReturn: "cover",
  lyricScale: 100,
  translation: true,
  karaoke: true,
  smoothScroll: true,
  motion: "full",
  motionChosen: false,
  preloadAudio: true,
  lyricsLocked: false,
  lyricsTop: true,
  lyricsSize: 35,
  lyricsOpacity: 100,
  lyricsMode: "auto",
  lyricsAlign: "center",
  lyricsHighlight: "#72f5cc",
  lyricsProgress: true,
  lyricsBackdrop: 0,
  lyricsOffset: 0,
  lyricsColor: "#ffffff",
  speed: 1,
  output: "",
};
export const emptyTrack = Object.freeze({
  id: "",
  title: "",
  artist: "",
  album: "",
  duration: 0,
  provider: "local",
});
export const clean = (value) =>
  String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, "");
export const unique = (tracks) =>
  Array.from(
    new Map(tracks.filter((t) => t?.id).map((t) => [t.id, t])).values(),
  );
export function freshBatch(batch, previous = [], skip = []) {
  const family = (t) => clean(t.title) + "|" + clean(t.artist);
  const ids = new Set([...previous.map((t) => t.id), ...skip]),
    seen = new Set(previous.map(family));
  return batch.filter((t) => {
    if (!t?.id || !t.title || ids.has(t.id) || seen.has(family(t)))
      return false;
    ids.add(t.id);
    seen.add(family(t));
    return true;
  });
}
export function localRadio(tracks, library, round) {
  const liked = new Set(library.liked),
    recent = new Set(
      library.history.slice(0, Math.min(8, Math.floor(tracks.length / 2))),
    );
  const artists = new Set(
    tracks.filter((t) => liked.has(t.id)).map((t) => t.artist),
  );
  const score = (t) =>
    (liked.has(t.id) ? 1.5 : 0) +
    (artists.has(t.artist) ? 0.7 : 0) -
    (recent.has(t.id) ? 4 : 0) -
    Math.min(library.listenStats?.[t.id]?.skips || 0, 3);
  return tracks
    .map((t, i) => ({
      t,
      weight: score(t) + (round ? Math.random() * 3 : -i * 0.0001),
    }))
    .sort((a, b) => b.weight - a.weight)
    .map((v) => v.t);
}
export function shuffled(rows, current) {
  const list = rows.filter((t) => t.id !== current?.id);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return current ? [current, ...list] : list;
}

export function nextIndex(mode, count, index, delta, random = Math.random) {
  if (count < 2) return 0;
  if (mode === "shuffle")
    return (index + 1 + Math.floor(random() * (count - 1))) % count;
  return (index + delta + count) % count;
}
export const emptyLibrary = () => ({
  tracks: [],
  liked: [],
  history: [],
  playlists: [],
  favoritePlaylists: [],
  listenStats: {},
});
export const load = (key, fallback) => {
  try {
    return (
      JSON.parse(localStorage.getItem("mint2." + key) ?? "null") ?? fallback
    );
  } catch {
    return fallback;
  }
};
export const save = (key, value) =>
  localStorage.setItem("mint2." + key, JSON.stringify(value));
export function remember(db, track, patch) {
  const tracks =
    sourceOf(track) === "local" ? db.tracks : unique([...db.tracks, track]);
  return { ...db, ...patch, tracks };
}
export const paths = {
  suggest: (s, q) =>
    "/v1/mobile/music/suggest?provider=" + s + "&q=" + encodeURIComponent(q),
  search: (s, q, page = 0, lists = false) =>
    "/v1/mobile/music/" +
    (lists ? "playlists" : "search") +
    "?provider=" +
    s +
    "&q=" +
    encodeURIComponent(q) +
    "&page=" +
    page,
  recommend: (s, n) =>
    "/v1/mobile/music/recommend?provider=" + s + "&round=" + n,
  discover: (s) => "/v1/mobile/music/discover?provider=" + s,
};
