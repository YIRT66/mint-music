import { android, isNativeAndroid, phone, androidBrowser } from "./androidBridge.mjs";
import { AndroidNav, PhoneLibrary, usePhoneRuntime } from "./AndroidUI";
import { webPlayer } from "./webMode.mjs";
import { LibraryView } from "./LibraryView.jsx";
import { useSmoothWheel } from "./useSmoothWheel";
import { usePlayerChrome } from "./usePlayerChrome";
import { preferred } from "./entitlements.mjs";
import { artworkTile } from "./ui";
import { getWallCache, resetWallCache } from "./wallCache.mjs";
import { usePlugins, PluginPanel, PluginHost } from "./Plugins.jsx";
import { Puzzle } from "lucide-react";
import { sidebarItems, SidebarToggle } from "./SidebarEditor";
import { PanelLeftDashed } from "lucide-react";
import { matches, nextSpeed } from "./shortcuts.mjs";
import { ShellArt } from "./RadioBackdrop";
import { useUpdates, UpdateMessage } from "./Updates";
import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import {
  ArrowDownToLine,
  Headphones,
  UsersRound,
  TvMinimalPlay,
  LayoutGrid,
  Orbit,
  Compass,
  Radio,
  Heart,
  History,
  FolderOpen,
  Plus,
  Settings2,
  Music2,
  ChevronLeft,
  ChevronRight,
  UserRound,
  Play,
  Pause,
  Trash2,
  LoaderCircle,
  PanelLeft,
  ListMusic,
} from "lucide-react";
import {
  useUI,
  Art,
  Brand,
  WindowButtons,
  SourceSelect,
  Icon,
  Dialog,
} from "./ui";
import { Login, Policy, Platforms } from "./Account";
import { useLyrics, useDesktopLyrics } from "./DesktopLyrics";
import { timedLyrics } from "./lyrics.mjs";
import { Community, AccountTools, Publish } from "./Social";
import { Tools, useKeys } from "./Tools";
import { Settings } from "./Settings";
import { ImportPage } from "./ImportPage";
import { useMini } from "./MiniPlayer";
import { win } from "./platform";
import { Listening } from "./Listening";
import { Features } from "./Features";
import { api, hasSession, clearSession, desktop, localFiles } from "./platform";
import {
  sourceOf,
  sources,
  localRadio,
  freshBatch,
  paths,
  unique,
  remember,
} from "./core.mjs";
import {
  beginCache,
  bindCache,
  clearCache,
  cached,
  providerKey,
  saveSnapshot,
  snapshot,
  setPreload,
  warmLists,
  platformLibrary,
  getPlaylist,
  warmTrack,
} from "./cache";
import { useLibrary } from "./useLibrary";
import { BiliPage, BiliListening } from "./BiliPage";
import { parseBili, isBili } from "./bili.mjs";
import { usePlayer } from "./usePlayer";
import { SearchField, Results } from "./Search";
import { useSearchIndex } from "./useSearch";
const emptyTracks = [];
import { TrackList, TrackActions, NewList, Home, Albums } from "./Library";
import { Bar, Queue, Lyrics } from "./Playback";
import { ArtistPage, AlbumPage, Browse } from "./Catalog";
import { shuffled } from "./core.mjs";
import { SongComments } from "./SongComments";
import { usePlatformActivity } from "./platformActivity";
import { useSongDownloads } from "./SongDownloads";
import { RadioPage } from "./Radio";
import {
  setLocalNetease,
  usesLocalNetease,
  checkNetease,
  neteaseMember,
  localRequest,
} from "./netease";
import { completePlaylist } from "./imports.mjs";
import { credits, asArtist } from "./catalogData.mjs";
import { invalidateProvider } from "./cache";
import { showSiteList } from "./MusicSite";
import { designStyle, designInk } from "./PlayerDesign";
import { usePlayerMotion } from "./usePlayerMotion";

const loadStage = () => import("./LyricStage");
const LyricStage = lazy(loadStage);

export function PlayerApp({ replay }) {
  const updates = useUpdates();
  const { t, prefs, update, sourceLabel, reduced } = useUI(),
    guest = !!prefs.guestMode,
    source = guest ? "local" : prefs.source,
    online = source !== "local";
  const [user, setUser] = useState(null),
    [policy, setPolicy] = useState(false),
    [auth, setAuth] = useState(false),
    [verified, setVerified] = useState(false),
    [connecting, setConnecting] = useState(true),
    [connectionError, setConnectionError] = useState(null),
    [statuses, setStatuses] = useState([]);
  const [siteState, setSiteState] = useState("checking");
  const [discoverError, setDiscoverError] = useState("");
  const [sourceRetry, retrySource] = useState(0);
  const playAfterCheck = useRef(null);
  const cloudRows = useRef([]);
  const selectedStatus = statuses.find((row) => row.id === source);
  const sourceConnected = !!(
    selectedStatus?.authenticated ?? selectedStatus?.connected
  );
  const netease = desktop && source === "netease";
  const checking = netease && siteState === "checking";
  const [nav, setNav] = useState([{ page: guest && !android ? "local" : "home" }]),
    [forward, setForward] = useState([]),
    [query, setQuery] = useState(""),
    [collapsed, collapse] = useState(!android && !!prefs.sidebarCollapsed),
    [phoneMenu, setPhoneMenu] = useState(false);
  const entry = nav.at(-1);
  const { page, data } = entry;
  const positions = useRef(new WeakMap());
  const [scanned, setScanned] = useState(false),
    [files, setFiles] = useState([]),
    [importing, setImporting] = useState(false),
    [importProgress, setImportProgress] = useState(null),
    [drawer, showQueue] = useState(false),
    [lyrics, setLyrics] = useState(false),
    [stageLanding, setStageLanding] = useState(null),
    [toast, setToast] = useState(""),
    [menu, setMenu] = useState(null),
    [create, setCreate] = useState(null),
    [zoom, setZoom] = useState(false),
    [deleting, setDeleting] = useState(false);
  const [homePreview, setHomePreview] = useState(null);
  const [discover, setDiscover] = useState(null),
    [radio, setRadio] = useState([]),
    [loading, setLoading] = useState(false),
    [failure, setFailure] = useState(""),
    [opening, setOpening] = useState(false);
  const noticeTimer = useRef(),
    main = useRef(),
    fileInput = useRef(),
    folderInput = useRef(),
    generation = useRef(0),
    round = useRef(0),
    loadId = useRef(0),
    filling = useRef(null),
    statusId = useRef(0),
    reconnectCount = useRef(0),
    statusRetry = useRef({ timer: null, attempt: 0 }),
    homeRetry = useRef(null),
    sessionId = useRef(0);
  const owner = user?.id || "guest";
  const navigation = sidebarItems(prefs, collapsed)
    .filter(([id]) => !webPlayer || id !== "bili")
    .filter(
      ([id]) =>
        !guest ||
        [
          "local",
          "home",
          "radio",
          "stage",
          "liked",
          "recent",
          "playlists",
          "library",
          "discover",
        ].includes(id),
    );
  if (guest && !navigation.some(([id]) => id === "local"))
    navigation.unshift(
      ...sidebarItems(
        { ...prefs, sidebarItems: ["local"], compactHidden: [] },
        collapsed,
      ),
    );
  // 缓存仅供预览。网络恢复前不从历史快照授权播放或写入曲库。
  useEffect(() => {
    let active = true;
    setHomePreview(null);
    if (!online || owner === "guest") return;
    Promise.all([
      snapshot(providerKey(source, "discover")),
      snapshot(providerKey(source, "radio")),
    ]).then(([data, mix]) => {
      if (active && (data || mix?.music?.length))
        setHomePreview({ owner, source, data, radio: mix?.music || [] });
    });
    return () => {
      active = false;
    };
  }, [online, owner, source]);
  const preview =
    homePreview?.owner === owner && homePreview.source === source
      ? homePreview
      : null;
  const notify = useCallback((msg) => {
    setToast(String(msg));
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setToast(""), 3800);
  }, []);
  useEffect(() => {
    const onError = (e) => notify(e.detail);
    window.addEventListener("mint-output-error", onError);
    return () => window.removeEventListener("mint-output-error", onError);
  }, [notify]);
  const bili = useLibrary(owner, false, true, notify, "bilibili." + owner);
  const [watch, setWatch] = useState(true);
  const [listenList, setListenList] = useState(true);
  const [biliQuery, setBiliQuery] = useState("");
  const local = useLibrary("local", false, true, notify);
  const cloud = useLibrary(owner, true, verified, notify);
  const library = online ? cloud : local;
  const { db, ready } = library;
  const localTracks = files;
  const available = useMemo(
    () =>
      !ready || (!online && !scanned)
        ? null
        : online
          ? db.tracks.filter((track) => sourceOf(track) === source)
          : localTracks,
    [ready, online, db.tracks, source, localTracks, scanned],
  );
  const tracks = available || emptyTracks;
  const search = useSearchIndex(
    tracks,
    ready ? db.playlists : emptyTracks,
    owner + "." + source,
  );
  const index = useMemo(
    () => new Map([...tracks, ...db.tracks].map((x) => [x.id, x])),
    [tracks, db.tracks],
  );
  const fromIds = (ids) => ids.map((id) => index.get(id)).filter(Boolean);
  const currentRows = useMemo(() => fromIds(db.history).filter(x => sourceOf(x) === source),[db.history,index,source]);
  const likes = useMemo(() => fromIds(db.liked).filter(x => sourceOf(x) === source),[db.liked,index,source]);
  useEffect(() => {
    resetWallCache();
    return resetWallCache;
  }, [owner, source, prefs.preload, prefs.wallMemory]);
  const player = usePlayer({
    statuses,
    prefs,
    t,
    notify,
    scope: online ? owner + "-" + source : "local",
    available,
    extend,
    onListen: (track) => record(track, false),
    onSkip: (track) => record(track, true),
  });
  const [discussion, discuss] = useState(null);
  const comments =
    verified && !guest
      ? (track) => {
          if (!track?.id || ["local", "bilibili"].includes(sourceOf(track)))
            return;
          if (commentTrack?.id === track.id) {
            discuss(null);
            return;
          }
          showQueue(false);
          setMenu(null);
          showLyrics(true);
          discuss({ track, follow: track.id === barTrack.id });
        }
      : null;
  const syncPlatform = usePlatformActivity({
    owner,
    verified,
    statuses,
    prefs,
    player,
    notify,
  });
  const downloads = useSongDownloads({
    importLocal: pick,
    verified,
    guest,
    statuses,
    localTracks,
  });
  const plugins = usePlugins({
    player,
    search,
    index,
    likes,
    like,
    prefs,
    go,
    update,
    notify,
  });
  const [deadline, setDeadline] = useState(0),
    [exiting, setExiting] = useState(false);
  const transition = useRef();
  const [fullscreen, setFullscreen] = useState(false);
  const changingScreen = useRef(false);
  const animateLayout = usePlayerMotion(
    reduced,
    fullscreen,
    lyrics,
    listenList,
    stageLanding ? "stage" : prefs.playerStyle,
    drawer,
  );
  const [roomContainer, setRoomContainer] = useState(null);
  async function toggleFullscreen(active = !fullscreen) {
    if (changingScreen.current) return;
    changingScreen.current = true;
    animateLayout();
    try {
      if (active && !lyrics) showLyrics(true);
      if (isNativeAndroid) await phone("fullscreen",{active});
      else if (win) await win.setFullscreen(active);
      else if (active) await document.documentElement.requestFullscreen();
      else if (document.fullscreenElement) await document.exitFullscreen();
      setFullscreen(active);
    } catch (e) {
      notify(e.message || String(e));
    } finally {
      changingScreen.current = false;
    }
  }
  useEffect(() => {
    const sync = () =>
      setFullscreen(document.fullscreenElement === document.documentElement);
    if (!win) document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
    };
  }, []);
  useSmoothWheel(
    main,
    page !== "settings" && prefs.smoothScroll && !reduced,
    entry,
  );

  function showLyrics(open) {
    if (!open) {discuss(null);if(isNativeAndroid)phone("rotate",{auto:true}).catch(()=>{});}
    if (!open && fullscreen) toggleFullscreen(false);
    clearTimeout(transition.current);
    if (!open && lyrics && !reduced) {
      setExiting(true);
      transition.current = setTimeout(() => {
        setLyrics(false);
        setStageLanding(null);
        setExiting(false);
      }, 260);
    } else {
      setExiting(false);
      setLyrics(open);
      if (!open) setStageLanding(null);
    }
  }
  useEffect(() => () => clearTimeout(transition.current), []);
  useEffect(() => {
    if (!deadline) return;
    const timer = setTimeout(
      () => {
        player.audio.pause();
        setDeadline(0);
        notify(t("已定时暂停", "Playback paused"));
      },
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [deadline, player.audio, t, notify]);
  function launch(feature) {
    if (feature === "rooms" && !verified) {
      connect();
      return;
    }
    go(feature === "discover" ? "browse" : feature);
  }
  useEffect(() => {
    setPreload(
      prefs.preload,
      prefs.preloadAudio,
      prefs.cacheMB,
      prefs.preloadCount,
    );
  }, [prefs.preload, prefs.preloadAudio, prefs.cacheMB, prefs.preloadCount]);
  const warmSignature =
    cloud.db.favoritePlaylists.map((p) => p.provider + ":" + p.id).join(",") +
    "|" +
    cloud.db.playlists.map((p) => p.id + "." + p.ids.length).join(",") +
    "|" +
    cloud.db.liked.length;
  useEffect(() => {
    if (!verified || !cloud.ready || !prefs.preload) return;
    return warmLists(cloud.db, statuses, source);
  }, [
    verified,
    cloud.ready,
    statuses,
    source,
    prefs.preload,
    owner,
    warmSignature,
    prefs.preloadCount,
  ]);
  const selected =
    online &&
    sourceOf(player.current) === "local" &&
    !player.queue.some(isBili);
  const localIdle = !online && !player.current.id;
  const [idleQueue,setIdleQueue] = useState(null);
  const localQueue = idleQueue?.library === localTracks ? idleQueue.rows : localTracks;
  useEffect(() => {
    setIdleQueue(null);
  }, [localTracks, localIdle]);
  const barTrack = localIdle
    ? localQueue[0] || {
        ...player.current,
        title: t("未在播放", "Nothing playing"),
        artist: t("导入本地音乐", "Import local music"),
      }
    : selected
      ? radio[0] || {
          id: "",
          title: sourceLabel(source),
          artist: t("选择歌曲", "Select a song"),
          provider: source,
        }
      : player.current;
  const barPlayer = localIdle
    ? {
        ...player,
        current: barTrack,
        queue: localQueue,
        changeQueue: rows => setIdleQueue({library:localTracks,rows}),
        toggle: () =>
          localQueue.length
            ? player.play(localQueue[0], localQueue)
            : pick(),
        skip: (delta) =>
          localQueue.length
            ? player.play(
                localQueue[delta < 0 ? localQueue.length - 1 : 0],
                localQueue,
              )
            : pick(),
      }
    : selected
      ? {
          ...player,
          current: barTrack,
          queue: radio,
          radio: true,
          pendingRadio: true,
          enqueue: (track) => setRadio((rows) => unique([...rows, track])),
          changeQueue: setRadio,
          toggle: playRadio,
          skip: (delta) =>
            radio.length
              ? player.play(
                  radio[delta > 0 ? 0 : radio.length - 1],
                  radio,
                  true,
                )
              : playRadio(),
        }
      : player;
  const rawLyrics = useLyrics(
    barTrack,
    !!barTrack.id && (lyrics || prefs.desktopLyrics),
  );
  useDesktopLyrics(barPlayer, rawLyrics.lines, notify);
  const lyricsData = {
    ...rawLyrics,
    lines: useMemo(
      () => timedLyrics(rawLyrics.lines, prefs.lyricsOffset),
      [rawLyrics.lines, prefs.lyricsOffset],
    ),
  };
  useKeys(barPlayer, notify);
  const libraryOf = (track) =>
    isBili(track) ? bili : sourceOf(track) === "local" ? local : cloud;
  const activeLib = libraryOf(barTrack);
  const commentTrack = discussion?.follow ? barTrack : discussion?.track;
  useEffect(() => {
    if (
      discussion &&
      (drawer ||
        !lyrics ||
        !verified ||
        isBili(barTrack) ||
        (discussion.follow && sourceOf(barTrack) === "local"))
    )
      discuss(null);
  }, [drawer, lyrics, barTrack.id, verified, discussion]);
  const onStage =
    lyrics && !discussion && (!!stageLanding || prefs.playerStyle === "stage");
  useEffect(() => {
    if (!prefs.preload || onStage || navigator.connection?.saveData) return;
    const timer = setTimeout(() => {
      if (document.hidden || navigator.onLine === false) return;
      loadStage().catch(() => {});
      getWallCache(prefs.wallMemory).warm(
        tracks
          .slice(0, Math.min(36, 8 + prefs.preloadCount * 6))
          .map((t) => [
            artworkTile(t),
            ["netease", "bilibili"].includes(t.provider),
          ]),
      );
    }, 2400);
    return () => clearTimeout(timer);
  }, [tracks, prefs.preloadCount, prefs.preload, prefs.wallMemory, onStage]);
  const listening = lyrics && !onStage && isBili(barTrack);
  const cinema = !android && lyrics && fullscreen && !onStage && !listening;
  usePlayerChrome(cinema && prefs.autoHidePlayer && barPlayer.playing && !drawer && !discussion && !exiting);
  function enterLyricStage(landing = "pv") {
    if (!online && !barTrack.id) {
      go("local");
      return;
    }
    if (landing !== "wall" && selected && !radio.length) {
      playRadio();
      return;
    }
    if (isBili(barTrack)) setWatch(false);
    showQueue(false);
    discuss(null);
    setStageLanding(landing);
    showLyrics(true);
  }
  function returnFromStage() {
    setStageLanding(null);
    if (prefs.playerStyle === "stage")
      update({
        playerStyle: ["cover", "vinyl", "focus"].includes(prefs.stageReturn)
          ? prefs.stageReturn
          : "cover",
      });
  }
  function listenFull(full) {
    setWatch(false);
    showQueue(false);
    showLyrics(true);
    if (full && !fullscreen) toggleFullscreen(true);
  }
  function watchVideo() {
    setWatch(true);
    showQueue(false);
    if (page === "bili") {
      showLyrics(false);
      openStage();
    } else go("bili", "", true);
  }
  function rememberScroll() {
    positions.current.set(entry, main.current?.scrollTop || 0);
  }
  function openStage() {
    if (entry.stage) {
      main.current?.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    rememberScroll();
    setForward([]);
    setNav((prev) => [...prev.slice(-45), { ...entry, stage: true }]);
  }
  const mini = useMini(
    barPlayer,
    activeLib.db.liked.includes(barTrack.id),
    like,
    notify,
    fullscreen,
  );
  const titles = {
    bili: t("哔哩哔哩", "Bilibili"),
    community: t("薄荷社区", "Community"),
    features: t("更多功能", "More features"),
    home: t("发现", "Discover"),
    radio: t("私人漫游", "Radio"),
    liked: t("我喜欢的", "Liked songs"),
    recent: t("最近播放", "Recently played"),
    local: t("本地音乐", "Local music"),
    settings: t("设置", "Settings"),
    account: t("账号与音源", "Account & services"),
    playlist: t("歌单", "Playlist"),
    saved: t("收藏歌单", "Saved playlists"),
  };
  const currentList =
    page === "playlist" ? db.playlists.find((l) => l.id === data) : null;
  function go(page, data, stage = false) {
    if(android) setPhoneMenu(false);
    if (
      (!verified || guest) &&
      [
        "bili",
        "saved",
        "community",
        "platform",
        "rooms",
        "browser",
        "ai",
        "plugin",
      ].includes(page)
    )
      return connect();
    if(android && (page==="bili"||page==="browser")){
      if(page==="bili")player.audio.pause();
      androidBrowser(page==="bili"? (data? "https://m.bilibili.com/search?keyword="+encodeURIComponent(data) : "https://m.bilibili.com/") : "https://www.bing.com/");
      return;
    }
    rememberScroll();
    loadId.current++;
    setOpening(false);
    setForward([]);
    setMenu(null);
    showQueue(false);
    showLyrics(false);
    if (page === "local") {
      changeSource("local");
      return;
    }
    const next =
      page === "bili"
        ? {
            page,
            data,
            stage: stage || !!parseBili(data),
            view: { key: crypto.randomUUID() },
          }
        : { page, data };
    setNav((prev) => [...prev.slice(-45), next]);
  }
  function navigateBack() {
    if (nav.length < 2) return;
    rememberScroll();
    setForward((v) => [nav.at(-1), ...v]);
    setNav(nav.slice(0, -1));
  }
  function navigateForward() {
    if (forward.length) {
      rememberScroll();
      setNav([...nav, forward[0]]);
      setForward(forward.slice(1));
    }
  }
  useLayoutEffect(() => {
    main.current?.scrollTo({
      top: positions.current.get(entry) || 0,
      behavior: "instant",
    });
    if (page === "bili") setBiliQuery(data || "");
  }, [entry]);
  function record(track, skipped) {
    const target = libraryOf(track);
    target.change((db) => {
      const old = db.listenStats?.[track.id] || {};
      const stats = {
        ...old,
        plays: (old.plays || 0) + (skipped ? 0 : 1),
        skips: (old.skips || 0) + (skipped ? 1 : 0),
        lastPlayed: Date.now(),
      };
      return remember(db, track, {
        history: [
          track.id,
          ...db.history.filter((id) => id !== track.id),
        ].slice(0, 500),
        listenStats: { ...db.listenStats, [track.id]: stats },
      });
    });
  }
  function like(track) {
    const target = libraryOf(track);
    if (!target.ready) {
      notify(t("曲库尚未就绪", "Library is not ready"));
      return;
    }
    const remove = target.db.liked.includes(track.id);
    syncPlatform(track, remove ? "unlike" : "like");
    target.change((db) =>
      remember(db, track, {
        liked: remove
          ? db.liked.filter((id) => id !== track.id)
          : [track.id, ...db.liked.filter((id) => id !== track.id)],
      }),
    );
  }
  function createList(track, name) {
    const list = {
      id: crypto.randomUUID(),
      name,
      ids: track ? [track.id] : [],
    };
    library.change((db) => {
      const patch = { playlists: [...db.playlists, list] };
      return track ? remember(db, track, patch) : { ...db, ...patch };
    });
    setCreate(null);
    if (!track) go("playlist", list.id);
    else notify(t("歌单已创建", "Playlist created"));
  }
  function add(list, track) {
    library.change((db) =>
      remember(db, track, {
        playlists: db.playlists.map((p) =>
          p.id === list.id
            ? { ...p, ids: [...new Set([...p.ids, track.id])] }
            : p,
        ),
      }),
    );
    setMenu(null);
    notify(t("已添加到歌单", "Added to playlist"));
  }
  const importLock = useRef(false);
  async function importMusic(
    files = [],
    remove = null,
    first = false,
    folder = false,
    dropped = false,
  ) {
    if (importLock.current) return;
    importLock.current = true;
    setImporting(true);
    setImportProgress(null);
    try {
      const items = await localFiles({
        pick: desktop && !first && !remove && !folder && !dropped,
        dropped,
        onProgress: (done,total) => { if (total >= 16) setImportProgress({done,total}); },
        folder,
        files,
        remove,
      });
      if (remove) {
        if (player.current.id === remove) player.stop();
        else player.changeQueue(player.queue.filter((x) => x.id !== remove));
        local.change((db) => ({
          ...db,
          liked: db.liked.filter((id) => id !== remove),
          history: db.history.filter((id) => id !== remove),
          playlists: db.playlists.map((p) => ({
            ...p,
            ids: p.ids.filter((id) => id !== remove),
          })),
        }));
      }
      if (folder && items.length > localTracks.length) {
        const n = items.length - localTracks.length;
        notify(
          t("新导入 " + n + " 首本地歌曲", "Added " + n + " local tracks"),
        );
      }
      if (!first && !folder && !remove && items.length > localTracks.length) {
        const count = items.length - localTracks.length;
        notify(
          t(
            "已添加到本地音乐 · " + count + " 首",
            "Added " + count + " local tracks",
          ),
        );
      }
      if (dropped && items.length === localTracks.length) notify(t("这些歌曲已经在曲库中", "These tracks are already in your library"));
      setFiles(items);
    } catch (e) {
      notify(e.message || e);
    } finally {
      importLock.current = false;
      setImportProgress(null);
      setImporting(false);
      setScanned(true);
    }
  }
  function pickFolder() {
    if (desktop) importMusic([], null, false, true);
    else folderInput.current.click();
  }
  function pick() {
    if (desktop) importMusic();
    else fileInput.current.click();
  }
  async function refresh(localOnly = false) {
    const retry = statusRetry.current;
    if (!localOnly) clearTimeout(retry.timer);
    const version = sessionId.current,
      request = ++statusId.current;
    const valid = () =>
      version === sessionId.current && request === statusId.current;
    let rows = cloudRows.current;
    if (!localOnly) {
      try {
        const result = await api("/v1/mobile/platforms");
        if (!valid()) return;
        if (!Array.isArray(result.platforms))
          throw Error(t("无法读取平台列表", "Invalid service list"));
        retry.attempt = 0;
        rows = cloudRows.current = result.platforms;
        saveSnapshot("platforms", rows);
      } catch (e) {
        if (!valid()) return;
        if (!rows.length) rows = (await snapshot("platforms")) || [];
        if (!valid()) return;
        rows = cloudRows.current = rows.map((row) => ({ ...row, stale: true }));
        if (!retry.attempt) notify(e.message);
        if (e.retryable && retry.attempt < 3) {
          retry.timer = setTimeout(
            () => {
              if (sessionId.current === version) refresh();
            },
            4000 * 3 ** retry.attempt++,
          );
        }
      }
    }
    const remote = rows.find((row) => row.id === "netease");
    const linked = remote?.authenticated ?? remote?.connected;
    let local = false,
      problem = "";
    if (desktop && !linked) {
      try {
        local = await checkNetease();
      } catch (e) {
        problem = e.message;
      }
    }
    if (!valid()) return;
    if (usesLocalNetease() !== local) {
      setLocalNetease(local);
      await invalidateProvider("netease");
      if (!valid()) return;
    }
    const result = local
      ? [
          ...rows.filter((row) => row.id !== "netease"),
          {
            id: "netease",
            localSite: true,
            vip: neteaseMember,
            authenticated: true,
            connected: true,
          },
        ]
      : rows;
    setStatuses(result);
    setSiteState(problem || "ready");
    return result;
  }
  useEffect(() => {
    if (!verified || !desktop) return;
    const check = () => {
      if (!usesLocalNetease() && siteState !== "checking") refresh(true);
    };
    const expired = () => {
      setSiteState("checking");
      refresh(true);
    };
    window.addEventListener("mint-netease-expired", expired);
    window.addEventListener("focus", check);
    return () => {
      window.removeEventListener("mint-netease-expired", expired);
      window.removeEventListener("focus", check);
    };
  }, [verified, owner, siteState]);
  function enterLocalMode() {
    update({
      guestMode: true,
      source: "local",
      sourceBeforeGuest: guest ? prefs.sourceBeforeGuest : prefs.source,
    });
  }
  function resumeSignedInMode() {
    const previous = prefs.sourceBeforeGuest;
    if (
      guest &&
      previous &&
      previous !== "local" &&
      Object.hasOwn(sources, previous)
    ) {
      player.stop();
      setNav([{ page: "home" }]);
      setForward([]);
      setQuery("");
      update({ guestMode: false, source: previous, sourceBeforeGuest: null });
    } else update({ guestMode: false, sourceBeforeGuest: null });
  }
  async function restoreSession(account) {
    const id = ++sessionId.current;
    cloudRows.current = [];
    clearTimeout(statusRetry.current.timer);
    statusRetry.current.attempt = 0;
    setSiteState("checking");
    setAuth(false);
    setConnectionError(null);
    setConnecting(true);
    try {
      if (!account && !(await hasSession())) {
        if (id === sessionId.current) {
          enterLocalMode();
          if (prefs.source !== "local") setNav([{ page: "local" }]);
        }
        return;
      }
      if (id !== sessionId.current) return;
      const last = await beginCache();
      if (id !== sessionId.current) return;
      if (account) {
        bindCache(account);
        setUser(account);
      } else if (last) {
        setUser(last);
        snapshot("platforms").then((saved) => {
          if (id === sessionId.current && saved && !cloudRows.current.length)
            setStatuses(saved.map((row) => ({ ...row, stale: true })));
        });
      }
      const [{ user: identity }, legal] = await Promise.all([
        account ? { user: account } : api("/v1/auth/me"),
        api("/v1/legal/status"),
      ]);
      if (id !== sessionId.current) return;
      reconnectCount.current = 0;
      bindCache(identity);
      setUser(identity);
      if (!legal.accepted) {
        setPolicy(true);
        return;
      }
      resumeSignedInMode();
      setVerified(true);
      refresh();
    } catch (e) {
      if (id !== sessionId.current) return;
      if (e.status === 401 && !e.failure) {
        await Promise.all([clearSession(), clearCache(true)]);
        if (id !== sessionId.current) return;
        setUser(null);
        enterLocalMode();
        setStatuses([]);
        setVerified(false);
        notify(e.message);
      } else setConnectionError(e);
    } finally {
      if (id === sessionId.current) setConnecting(false);
    }
  }
  async function logout() {
    setConnectionError(null);
    setConnecting(false);
    sessionId.current++;
    setPolicy(false);
    player.stop();
    await cloud.flush();
    setVerified(false);
    try {
      await api("/v1/auth/logout", {});
    } catch (e) {
      notify(e.message);
    }
    await clearCache(true);
    await clearSession();
    setUser(null);
    setStatuses([]);
    discuss(null);
    changeSource("local");
    enterLocalMode();
    setNav([{ page: "local" }]);
  }
  useEffect(() => {
    importMusic([], null, true);
    if (guest) setConnecting(false);
    else restoreSession();
    return () => {
      sessionId.current++;
      generation.current++;
      clearTimeout(noticeTimer.current);
      clearTimeout(statusRetry.current.timer);
      clearTimeout(homeRetry.current);
    };
  }, []);
  useEffect(() => {
    if (!webPlayer || connecting) return;
    const openRecovery = () => {
      if (location.hash !== "#reset-password") return;
      setAuth("recover");
      history.replaceState(history.state, "", location.pathname + location.search);
    };
    openRecovery();
    window.addEventListener("hashchange", openRecovery);
    return () => window.removeEventListener("hashchange", openRecovery);
  }, [connecting]);
  useEffect(() => {
    if (!connectionError?.retryable) return;
    const id = sessionId.current;
    function reconnect() {
      if (
        id === sessionId.current &&
        navigator.onLine !== false &&
        !document.hidden
      )
        restoreSession();
    }
    const delay = [3500, 10000, 30000, 60000][
      Math.min(3, reconnectCount.current++)
    ];
    const timer = setTimeout(reconnect, delay);
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", reconnect);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", reconnect);
    };
  }, [connectionError]);
  useEffect(() => {
    if (!verified) return;
    const generationAtLogin = sessionId.current;
    async function expired() {
      if (sessionId.current !== generationAtLogin) return;
      const id = ++sessionId.current;
      if (online || isBili(player.current)) player.stop();
      enterLocalMode();
      setVerified(false);
      setPolicy(false);
      setConnecting(true);
      setStatuses([]);
      setUser(null);
      setMenu(null);
      setNav([{ page: "home" }]);
      setForward([]);
      try {
        await Promise.all([clearSession(), clearCache(true)]);
      } catch (e) {
        notify(e.message || String(e));
      }
      if (id !== sessionId.current) return;
      setConnecting(false);
      setAuth(true);
      notify(
        t("登录已过期，请重新登录", "Session expired. Please sign in again."),
      );
    }
    window.addEventListener("mint-session-expired", expired);
    return () => window.removeEventListener("mint-session-expired", expired);
  }, [verified, online, owner, t]);
  function connect() {
    if (connecting) return;
    if (connectionError) {
      reconnectCount.current = 0;
      restoreSession();
    } else if (!user) setAuth(true);
    else if (verified) go("account");
  }
  function selectedNeteaseLinked() {
    return statuses.some(
      (row) => row.id === "netease" && (row.authenticated ?? row.connected),
    );
  }
  function retryRadio() {
    if (online && !verified) return connect();
    if (netease && !sourceConnected && verified) {
      setSiteState("checking");
      refresh();
    } else refreshRadio();
  }
  function changeSource(id) {
    if (!verified && id !== "local") return connect();
    playAfterCheck.current = null;
    if (id === "netease" && desktop && verified) {
      if (siteState !== "checking" && !selectedNeteaseLinked()) {
        setSiteState("checking");
        refresh(true);
      }
      if (id === source) retrySource((v) => v + 1);
    }
    loadId.current++;
    setOpening(false);
    setMenu(null);
    showLyrics(false);
    update({ source: id });
    setQuery("");
    if (id !== source || isBili(player.current)) player.stop();
    setNav(
      id === "local"
        ? [{ page: "home" }, { page: "local" }]
        : [{ page: "home" }],
    );
    main.current?.scrollTo(0, 0);
    setForward([]);
    setFailure("");
    showQueue(false);
  }
  async function refreshRadio(reset = false, recovery = 0) {
    clearTimeout(homeRetry.current);
    const version = ++generation.current;
    // 双请求共用一次恢复计时，已有内容保持可见。切换账号或音源即作废。
    let scheduled = false;
    const recover = (error) => {
      if (
        !error.retryable ||
        scheduled ||
        recovery >= 2 ||
        generation.current !== version
      )
        return;
      scheduled = true;
      homeRetry.current = setTimeout(
        () => {
          if (generation.current === version && navigator.onLine !== false)
            refreshRadio(false, recovery + 1);
        },
        recovery ? 18000 : 5000,
      );
    };
    filling.current = null;
    setDiscoverError("");
    setFailure("");
    if (reset) {
      setDiscover(null);
      setRadio([]);
      round.current = 0;
    } else if (!recovery) round.current++;
    if (!online) {
      setRadio(localRadio(localTracks, local.db, round.current));
      setLoading(false);
      return;
    }
    if (!verified) {
      setLoading(false);
      return;
    }
    if (checking) {
      setLoading(true);
      return;
    }
    if (netease && !sourceConnected) {
      playAfterCheck.current = null;
      setLoading(false);
      setFailure(
        siteState !== "ready"
          ? siteState
          : t(
              "请在账号与音源中登录网易云音乐",
              "Sign in to NetEase Music in Accounts",
            ),
      );
      return;
    }
    setLoading(true);
    const a = cached(
      providerKey(source, "discover"),
      () => api(paths.discover(source)),
      300000,
      false,
    ).then((d) => {
      if (generation.current === version) setDiscover(d);
    });
    const b = cached(
      providerKey(source, "radio"),
      () => api(paths.recommend(source, round.current)),
      120000,
      !reset && !recovery,
    ).then(({ music }) => {
      if (generation.current !== version) return;
      const next = freshBatch(music || [], reset ? [] : radio);
      const batch = next.length ? next : freshBatch(music || []);
      if (!batch.length) {
        setFailure(t("这个音源暂时没有漫游曲目", "No radio tracks available"));
        return;
      }
      setRadio(batch);
      if (playAfterCheck.current === source && batch.length) {
        playAfterCheck.current = null;
        player.play(batch[0], batch, true);
      }
      if (reset && prefs.preload && batch[0])
        warmTrack(preferred(batch[0], prefs));
      if (!music?.length)
        setFailure(t("这个音源暂时没有漫游曲目", "No radio tracks available"));
    });
    // 榜单独立刷新，网络慢时不阻塞漫游，也不覆盖歌曲的错误信息。
    a.catch((e) => {
      if (generation.current === version) setDiscoverError(e.message);
      recover(e);
    });
    try {
      await b;
    } catch (error) {
      if (generation.current === version) setFailure(error.message);
      recover(error);
    } finally {
      if (generation.current === version) {
        playAfterCheck.current = null;
        setLoading(false);
      }
    }
  }
  useEffect(() => {
    refreshRadio(true);
  }, [
    source,
    verified,
    online ? null : localTracks,
    owner,
    sourceConnected,
    selectedStatus?.localSite,
    netease ? siteState : null,
    sourceRetry,
  ]);
  useEffect(() => {
    loadId.current++;
    setOpening(false);
    discuss(null);
    if (sourceOf(player.current) !== source) player.stop();
    setMenu(null);
    setCreate(null);
  }, [source, owner]);
  // 先展示首批，再按需补充。不允许迟到的推荐覆盖已切换的队列。
  useEffect(() => {
    if (
      !verified ||
      !online ||
      loading ||
      page !== "radio" ||
      !radio.length ||
      radio.length >= 80 ||
      !ready
    )
      return;
    const version = generation.current,
      first = radio[0].id;
    let stopped = false;
    const timer = setTimeout(async () => {
      let list = radio;
      for (let i = 0; i < 4 && list.length < 80; i++) {
        if (stopped || generation.current !== version) return;
        try {
          const { music } = await api(paths.recommend(source, ++round.current));
          if (stopped || generation.current !== version || filling.current)
            return;
          const extra = freshBatch(music || [], list);
          if (!extra.length) continue;
          const addition =
            player.radio &&
            player.radioOrder === "shuffle" &&
            player.queueRef.current[0]?.id === first
              ? shuffled(extra)
              : extra;
          list = [...list, ...addition];
          const updated = list;
          setRadio((prev) =>
            prev[0]?.id === first && prev.length < updated.length
              ? updated
              : prev,
          );
          const queue = player.queueRef.current;
          if (player.radio && queue[0]?.id === first)
            player.changeQueue([...queue, ...freshBatch(addition, queue)]);
        } catch {
          return;
        }
      }
    }, 600);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [
    verified,
    online,
    loading,
    page,
    radio[0]?.id,
    source,
    ready,
    player.radioOrder,
    player.radio,
  ]);
  function extend(list) {
    if (!online || sourceOf(list[0]) !== source) return;
    if (filling.current) return filling.current;
    const id = generation.current,
      first = list[0]?.id;
    filling.current = (async () => {
      for (let i = 0; i < 2; i++) {
        const { music } = await api(paths.recommend(source, ++round.current));
        if (
          id !== generation.current ||
          first !== player.queueRef.current[0]?.id
        )
          return [];
        const batch = freshBatch(music || [], player.queueRef.current);
        if (batch.length) {
          const addition =
            player.orderRef.current === "shuffle" ? shuffled(batch) : batch;
          const next = [...player.queueRef.current, ...addition];
          player.changeQueue(next);
          setRadio(next);
          return addition;
        }
      }
      return [];
    })()
      .catch((e) => {
        if (id === generation.current) notify(e.message);
        return [];
      })
      .finally(() => {
        if (id === generation.current) filling.current = null;
      });
    return filling.current;
  }
  function openRandom() {
    if (!radio.length) return;
    const playing =
      player.radio && radio.some((x) => x.id === player.current.id);
    const next = shuffled(radio, playing ? player.current : null);
    player.setRadioOrder("shuffle");
    setRadio(next);
    showQueue(false);
    if (playing) {
      player.changeQueue(next);
      if (!player.playing && !player.busy) player.toggle();
    } else player.play(next[0], next, true);
    showLyrics(true);
  }
  function changeRadioOrder(order) {
    player.setRadioOrder(order);
    if (order !== "shuffle") return;
    const next = shuffled(player.queueRef.current, player.current);
    player.changeQueue(next);
    if (radio.some((row) => row.id === player.current.id)) setRadio(next);
  }
  function playRadio() {
    if (!online && !radio.length) {
      go("local");
      return;
    }
    if (online && verified && (checking || (loading && !radio.length))) {
      playAfterCheck.current = source;
      return;
    }
    if (netease && verified && !sourceConnected && siteState !== "ready") {
      playAfterCheck.current = source;
      retryRadio();
      return;
    }
    if (!verified && online) {
      connect();
      return;
    }
    if (!radio.length) {
      if (
        online &&
        verified &&
        !statuses.find(
          (item) =>
            item.id === source && (item.authenticated ?? item.connected),
        )
      ) {
        go("account");
        return;
      }
      playAfterCheck.current = source;
      refreshRadio();
      return;
    }
    if (player.radio && radio.some((t) => t.id === player.current.id)) {
      player.toggle();
      return;
    }
    player.play(radio[0], radio, true);
  }
  async function openList(item) {
    if (
      item.site &&
      !(item.provider === "netease" && selectedNeteaseLinked())
    ) {
      try {
        await showSiteList(item);
      } catch (e) {
        notify(e.message || String(e));
      }
      return;
    }
    if (item.ids) {
      go("playlist", item.id);
      return;
    }
    if (
      item.music?.length &&
      !(
        ["kugou", "kugou-concept"].includes(item.provider) &&
        item.id &&
        item.music.some((t) => !t.title || !t.duration)
      )
    ) {
      go("collection", item);
      return;
    }
    const id = ++loadId.current;
    setOpening(true);
    try {
      let result = await getPlaylist(item, item.provider || source);
      if (
        (item.provider || source) === "netease" &&
        usesLocalNetease() &&
        result.trackIds?.length
      ) {
        const valid = () => id === loadId.current;
        result = await completePlaylist(
          result,
          async (ids) => {
            try {
              return (
                await localRequest({ action: "details", id: ids.join(",") })
              ).data;
            } catch {
              return { music: [] };
            }
          },
          valid,
        );
        if (valid() && result.total > result.music.length)
          notify(
            t(
              "部分歌曲暂不可用，已读取 ",
              "Some tracks are unavailable. Loaded ",
            ) +
              result.music.length +
              " / " +
              result.total,
          );
      }
      if (id === loadId.current) {
        if (result.stale) notify("平台连接不稳定，正在显示上次成功载入的歌单");
        else if (
          (item.provider || source) === "bodian" &&
          result.total > result.music?.length
        )
          notify(
            "波点返回 " +
              result.music.length +
              " / " +
              result.total +
              " 首，部分曲目暂不可用",
          );
        go("collection", { ...item, music: result.music || [] });
      }
    } catch (e) {
      if (id === loadId.current) notify(e.message);
    } finally {
      if (id === loadId.current) setOpening(false);
    }
  }
  async function platformLists(provider) {
    const id = ++loadId.current;
    setOpening(true);
    try {
      const { items } = await platformLibrary(provider);
      if (id === loadId.current) {
        update({ source: provider });
        go("platform", { items, name: sourceLabel(provider) });
      }
    } catch (e) {
      notify(e.message);
    } finally {
      if (id === loadId.current) setOpening(false);
    }
  }
  function submit(term) {
    if (!webPlayer && !guest && (page === "bili" || parseBili(term))) {
      setBiliQuery(term);
      go("bili", term);
      return;
    }
    setQuery(term);
    go("search", term);
  }
  function openArtist(track) {
    if (isBili(track)) {
      setBiliQuery(track.artist);
      go("bili", track.artist);
      return;
    }
    if (track?.artist) {
      const artists = credits(track);
      go("artist", artists.length > 1 ? asArtist(track, artists[0]) : track);
    }
  }
  function openAlbum(item) {
    if (item?.name) go("album", item);
  }
  function renderTracks(rows, isRadio = false, playRows = rows) {
    return (
      <TrackList
        statuses={statuses}
        rows={rows}
        playRows={playRows}
        player={player}
        db={db}
        like={like}
        onMenu={setMenu}
        radio={isRadio}
        onArtist={openArtist}
        onAlbum={openAlbum}
      />
    );
  }
  useEffect(() => {
    function keydown(e) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.documentElement.hasAttribute("data-binding") ||
        document.querySelector("dialog[open],.track-popover") ||
        e.target.closest(
          "input,textarea,select,[contenteditable],[role=listbox],[role=combobox]",
        )
      )
        return;
      const hit = (id) => matches(e, prefs, id);
      const speedAction = ["faster", "slower", "normal"].find(hit);
      if (speedAction) {
        e.preventDefault();
        if (!e.repeat) {
          const speed = nextSpeed(prefs.speed, speedAction);
          update({ speed });
          notify(speed + " ×");
        }
        return;
      }
      if (!onStage && (hit("wall") || hit("pv"))) {
        const landing = hit("wall") ? "wall" : "pv";
        e.preventDefault();
        if (!e.repeat) enterLyricStage(landing);
        return;
      }
      if (document.fullscreenElement?.classList.contains("bili-picture")) {
        if (hit("back") || hit("full")) {
          e.preventDefault();
          document.exitFullscreen().catch(() => {});
        }
        if (
          hit("toggle") &&
          !e.repeat &&
          (e.code !== "Space" || !e.target.closest("button"))
        ) {
          e.preventDefault();
          player.toggle();
        }
        return;
      }
      if (hit("full")) {
        const movie = document.querySelector(".bili-picture video");
        if (movie && !lyrics) {
          e.preventDefault();
          movie.parentElement.requestFullscreen().catch(() => {});
          return;
        }
        e.preventDefault();
        if (isBili(barTrack) && !lyrics) listenFull(true);
        else toggleFullscreen();
        return;
      }
      if (hit("back")) {
        e.preventDefault();
        if (discussion) discuss(null);
        else if (drawer) showQueue(false);
        else if (fullscreen) toggleFullscreen(false);
        else if (lyrics) showLyrics(false);
        else navigateBack();
      }
      if (
        hit("toggle") &&
        !e.repeat &&
        (e.code !== "Space" || !e.target.closest("button"))
      ) {
        e.preventDefault();
        barPlayer.toggle();
      }
      if (hit("prev") || hit("next")) {
        const direction = hit("prev") ? -1 : 1;
        e.preventDefault();
        barPlayer.skip(direction);
      }
    }
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  });
  function navButton(id, I, count) {
    return (
      <button
        title={titles[id]}
        className={"nav-item " + (page === id ? "active" : "")}
        onClick={() => go(id)}
      >
        <I />
        <span>{titles[id]}</span>
        {!!count && <small>{count}</small>}
      </button>
    );
  }
  usePhoneRuntime({player:barPlayer,lines:lyricsData.lines,prefs,like,lyrics,closeLyrics:()=>showLyrics(false),back:()=>{
    if(menu)setMenu(null);
    else if(discussion)discuss(null);
    else if(drawer)showQueue(false);
    else if(phoneMenu)setPhoneMenu(false);
    else if(lyrics)showLyrics(false);
    else if(nav.length>1)navigateBack();
    else if(page!=="home")setNav([{page:"home"}]);
    else return false;
    return true;
  }});
  function content() {
    if(android && page==="mine")return <PhoneLibrary {...{user,connect,go,likes,files,db,tracks,pickFolder,guest}} history={currentRows} create={()=>ready?setCreate({}):connect()}/>;
    if (page === "bili" && verified && !guest)
      return (
        <BiliPage
          key={owner + entry.view.key}
          view={entry.view}
          stage={entry.stage}
          openStage={openStage}
          previous={nav.at(-2)}
          back={navigateBack}
          term={data || ""}
          {...{ player, like, bili, watch, setWatch, notify }}
          listenFull={listenFull}
          search={(v) => {
            setBiliQuery(v);
            go("bili", v);
          }}
        />
      );
    if (page === "artist")
      return (
        <ArtistPage
          key={[sourceOf(data), data.artistId, data.artist].join(":")}
          track={data}
          {...{ tracks, renderTracks, player, openAlbum, owner }}
        />
      );
    if (page === "album")
      return (
        <AlbumPage
          key={[data.provider, data.albumId, data.name].join(":")}
          item={data}
          {...{ tracks, renderTracks, player, openArtist }}
        />
      );
    if (page === "browse")
      return (
        <Browse
          {...{ tracks, owner, openArtist, openAlbum }}
          search={() => document.querySelector(".search input")?.focus()}
        />
      );
    if (page === "home")
      return (
        <Home
          pick={pick}
          pickFolder={pickFolder}
          {...{
            radio,
            online,
            playRadio,
            player,
            discover,
            renderTracks,
            openList,
            go,
            loading,
          }}
          preview={preview}
          reconnecting={connecting}
          verified={verified}
          refresh={retryRadio}
          pending={connecting || !!connectionError || !!user}
          problem={failure || discoverError}
          login={connect}
          homeRows={radio}
        />
      );
    if (page === "radio")
      return (
        <RadioPage
          tracks={radio}
          openRandom={openRandom}
          importLocal={!online ? () => go("local") : null}
          {...{
            player,
            db,
            like,
            loading,
            failure,
            connect,
            ready,
            renderTracks,
          }}
          refresh={retryRadio}
        />
      );
    if (page === "community")
      return (
        <Community
          initialAuthor={data?.author}
          ready={verified && cloud.ready}
          connect={connect}
          go={(page, item) => {
            if (item.music?.length && source === "local")
              update({ source: sourceOf(item.music[0]) });
            go(page, item);
          }}
        />
      );
    if (page === "plugin") return <PluginPanel plugins={plugins} id={data} />;
    if (page === "features") return <Features launch={launch} />;
    if (page === "library")
      return (
        <ImportPage
          key={owner + ":" + (data?.provider || "default")}
          initialProvider={data?.provider}
          initialScope={data?.scope}
          {...{
            library,
            cloud,
            go,
            verified,
            statuses,
            connect,
            notify,
            owner,
            pick,
            pickFolder,
            guest,
          }}
          tracks={unique([...tracks, ...db.tracks])}
          openImported={(provider, id) => {
            if (provider !== source) {
              player.stop();
              update({ source: provider });
            }
            go(id ? "playlist" : "liked", id);
          }}
        />
      );
    if (page === "rooms") return <div ref={setRoomContainer} />;
    if (page === "ai" || page === "browser")
      return <Tools tool={page} submit={submit} />;
    if (page === "account" || page === "settings") {
      const account = (
        <div className="account-page">
          <h1>{titles.account}</h1>
          <section>
            {user && verified ? (
              <Platforms
                {...{ user, logout, statuses, refresh, notify, changeSource }}
                onOpen={platformLists}
                onImport={(provider) =>
                  go("library", { provider, scope: "liked" })
                }
                onSiteLists={(data) => go("platform", data)}
              />
            ) : (
              <div className="account-guest">
                <img src="/mint.png" alt="" />
                <h2>{t("薄荷音乐", "Mint Music")}</h2>
                <p>
                  {t(
                    "登录后同步喜欢的歌曲、歌单和播放记录",
                    "Sign in to sync your library and history",
                  )}
                </p>
                <button
                  className="primary"
                  disabled={connecting}
                  onClick={connect}
                >
                  {connecting
                    ? t("正在连接…", "Connecting…")
                    : t("登录薄荷音乐", "Sign in")}
                </button>
              </div>
            )}
          </section>
          {verified && user && (
            <AccountTools
              initial={data}
              {...{ user, notify }}
              setUser={(value) => {
                bindCache(value);
                setUser(value);
              }}
            />
          )}
        </div>
      );
      return page === "account" ? (
        account
      ) : (
        <Settings
          refreshAccounts={verified ? refresh : null}
          plugins={plugins}
          go={go}
          updates={updates}
          key={data || "audio"}
          statuses={statuses}
          {...{
            account,
            deadline,
            setDeadline,
            notify,
            mini,
            replay,
            changeSource,
          }}
          player={barPlayer}
          initial={data}
          zoom={() => setZoom(true)}
          showLyrics={() => showLyrics(true)}
        />
      );
    }
    if (page === "search")
      return (
        <Results
          key={data}
          initialTab={entry.searchTab}
          onTab={(searchTab) =>
            setNav((prev) => [
              ...prev.slice(0, -1),
              { ...prev.at(-1), searchTab },
            ])
          }
          openMV={(id) => go("bili", id, true)}
          term={data}
          {...{ search, renderTracks, openList, ready, openArtist, openAlbum }}
          login={connect}
        />
      );
    if (page === "platform" || page === "saved") {
      const items =
        data?.items ||
        db.favoritePlaylists.filter((item) => item.provider === source);
      return (
        <>
          <h1 className="page-title">{data?.name || titles.saved}</h1>
          {items.length ? (
            <Albums items={items} open={openList} />
          ) : (
            <div className="empty">
              {t("还没有收藏歌单", "No saved playlists")}
            </div>
          )}
        </>
      );
    }
    const rows =
      page === "liked"
        ? likes
        : page === "recent"
          ? currentRows
          : page === "local"
            ? localTracks
            : page === "playlist"
              ? fromIds(currentList?.ids || [])
              : data?.music || [];
    const title = currentList?.name || data?.name || titles[page];
    const cover = data?.cover ? data : rows[0];
    const saved = db.favoritePlaylists.some(
      (p) => p.id === data?.id && p.provider === source,
    );
    return (
      <LibraryView
        entry={entry} tracks={rows} ready={ready || !online} progress={importProgress}
        {...{importing,importMusic,pick,pickFolder,connect,verified,notify}}
      >
        {(visibleRows, toolbar, durationText) => <>
        <div className="collection">
          {cover ? (
            <Art track={cover} />
          ) : (
            <div className="blank-art">
              <Music2 />
            </div>
          )}
          <div>
            <h1>{title}</h1>
            <p>
              {rows.length}
              {t(" 首歌曲", " tracks")}
              {durationText && <span className="list-duration">{durationText}</span>}
            </p>
            <div className="actions-line">
              {!!rows.length && (
                <button
                  className="primary"
                  disabled={!visibleRows.length}
                  onClick={() => player.play(visibleRows[0], visibleRows)}
                >
                  <Play size={16} fill="currentColor" />
                  {rows.length === visibleRows.length ? t("播放全部", "Play all") : t("播放筛选结果", "Play matches")}
                </button>
              )}
              {!!rows.length &&
                ["playlist", "collection", "liked", "local"].includes(page) && (
                  <button
                    className="secondary"
                    onClick={() => downloads.start(rows, title)}
                  >
                    <ArrowDownToLine size={16} />
                    {t("下载全部", "Download all")}
                  </button>
                )}
              {page === "liked" && verified && (
                <button
                  className="secondary"
                  onClick={() =>
                    go("library", {
                      provider: online ? source : undefined,
                      scope: "liked",
                    })
                  }
                >
                  <ArrowDownToLine size={16} />
                  {t("从平台导入", "Import from service")}
                </button>
              )}
              {page === "local" && (
                <button
                  className="secondary"
                  disabled={importing}
                  onClick={pick}
                >
                  <Plus size={17} />
                  {importing
                    ? t("正在导入", "Importing")
                    : t("导入音乐", "Import music")}
                </button>
              )}

              {page === "local" && (
                <button
                  className="secondary"
                  disabled={importing}
                  onClick={pickFolder}
                  title={t("包含所有子文件夹", "Includes subfolders")}
                >
                  <FolderOpen size={17} />
                  {t("导入文件夹", "Import folder")}
                </button>
              )}
              {currentList && (
                <Icon
                  label={t("删除歌单", "Delete playlist")}
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 />
                </Icon>
              )}
              {online && currentList && rows.length > 0 && (
                <Publish list={currentList} tracks={rows} notify={notify} />
              )}
              {data?.community && data.owned && (
                <Publish
                  list={data}
                  withdraw
                  notify={notify}
                  done={() => go("community")}
                />
              )}
              {data?.community && rows.length > 0 && (
                <button
                  className="secondary"
                  onClick={() => {
                    const list = {
                      id: crypto.randomUUID(),
                      name: data.name,
                      ids: rows.map((x) => x.id),
                    };
                    cloud.change((db) => ({
                      ...db,
                      playlists: [...db.playlists, list],
                      tracks: unique([...db.tracks, ...rows]),
                    }));
                    notify(t("已保存到我的歌单", "Saved to playlists"));
                  }}
                >
                  <Plus size={17} />
                  {t("保存为歌单", "Save a copy")}
                </button>
              )}
              {page === "collection" && data.id && !data.community && (
                <button
                  className="secondary"
                  onClick={() => {
                    syncPlatform(
                      { ...data, provider: source },
                      saved ? "unsave" : "save",
                    );
                    library.change((db) => ({
                      ...db,
                      favoritePlaylists: saved
                        ? db.favoritePlaylists.filter(
                            (p) => p.id !== data.id || p.provider !== source,
                          )
                        : [
                            ...db.favoritePlaylists,
                            { ...data, provider: source, music: undefined },
                          ],
                    }));
                  }}
                >
                  <Heart size={17} fill={saved ? "currentColor" : "none"} />
                  {saved ? t("已收藏", "Saved") : t("收藏", "Save")}
                </button>
              )}
            </div>
          </div>
        </div>

        {toolbar}
        {!ready && online ? (
          <div className="empty">
            <button className="primary" onClick={connect}>
              {t("登录并连接音源", "Sign in and connect")}
            </button>
          </div>
        ) : visibleRows.length ? (
          renderTracks(visibleRows)
        ) : rows.length ? (
          <div className="empty">{t("没有符合筛选条件的歌曲", "No matching tracks")}</div>
        ) : (
          <div className="empty">
            {loading || importing ? (
              <LoaderCircle className="loading" />
            ) : page === "local" ? (
              <div className="local-start">
                <Headphones size={32} />
                <h2>{t("添加你的音乐", "Add your music")}</h2>
                <p>
                  {t(
                    "导入文件或文件夹，音乐保留在原位置。",
                    "Import files or folders. The originals stay on your device.",
                  )}
                </p>
                {!verified && (
                  <button className="secondary" onClick={connect}>
                    {t("登录并关联音乐平台", "Sign in and connect services")}
                  </button>
                )}
              </div>
            ) : (
              t("这里还没有歌曲", "No tracks yet")
            )}
          </div>
        )}
      </>}
      </LibraryView>
    );
  }
  return (
    <main
      style={{ ...designStyle(prefs), "--shell-alpha": prefs.shellAlpha + "%" }}
      data-phone-menu={android && phoneMenu ? "open":undefined}
      data-phone-playing={android && lyrics ? "open":undefined}
      data-has-track={android && barTrack.id ? "yes":undefined}
      data-material={prefs.shellMaterial}
      data-player-ink={designInk(prefs)}
      data-line-align={prefs.lyricAlign}
      className={
        "shell " +
        (collapsed ? "collapsed" : "") +
        (fullscreen ? " theatre" : "") +
        (cinema ? " full-listen" : "")
      }
    >
      <ShellArt />
      {plugins.list
        .filter((x) => !webPlayer && x.enabled && !guest)
        .map((p) => (
          <PluginHost key={p.id} plugin={p} plugins={plugins} scope={owner} />
        ))}
      <UpdateMessage
        state={updates}
        quiet={!!(lyrics || fullscreen || auth || policy || drawer)}
      />
      {android && phoneMenu && <button className="phone-shade" aria-label={t("关闭菜单","Close menu")} onClick={()=>setPhoneMenu(false)}/>}
      {android && !lyrics && <AndroidNav page={page} go={go} stage={enterLyricStage} close={()=>setPhoneMenu(false)} />}
      <aside className="sidebar" inert={onStage || (android && !phoneMenu)} onClick={android ? e=>{if(e.target.closest("button"))setPhoneMenu(false)} : undefined}>
        <div className="side-top" data-tauri-drag-region="">
          <Brand />
          <button
            className="edit-side"
            aria-label={t("编辑侧栏", "Edit sidebar")}
            title={t("编辑侧栏", "Edit sidebar")}
            onClick={() => go("settings", "sidebar")}
          >
            <PanelLeftDashed size={17} />
          </button>
        </div>
        <nav>
          {navigation.map(([id, I, zh, en]) => {
            if (id === "playlists" && collapsed)
              return (
                <button
                  key={id}
                  className="nav-item"
                  title={t(zh, en)}
                  onClick={() => go("library")}
                >
                  <I />
                </button>
              );
            if (id === "playlists")
              return (
                <div className="side-playlists" key={id}>
                  {" "}
                  <h3>
                    {t("我的歌单", "Playlists")}
                    <Icon
                      className="push"
                      label={t("导入歌单", "Import playlists")}
                      onClick={() => go("library")}
                    >
                      <ArrowDownToLine />
                    </Icon>
                    <Icon
                      label={t("新建歌单", "New playlist")}
                      onClick={() => (ready ? setCreate({}) : connect())}
                    >
                      <Plus />
                    </Icon>
                  </h3>
                  {db.playlists.map((list) => (
                    <button
                      key={list.id}
                      className={
                        "nav-item " +
                        (currentList?.id === list.id ? "active" : "")
                      }
                      onClick={() => go("playlist", list.id)}
                    >
                      <Art
                        track={list.customCover ? list : index.get(list.ids[0])}
                      />
                      <span>{list.name}</span>
                    </button>
                  ))}
                  {!db.playlists.length && (
                    <button
                      className="nav-item new-list"
                      onClick={() => (ready ? setCreate({}) : connect())}
                    >
                      <Plus />
                      <span>{t("新建歌单", "New playlist")}</span>
                    </button>
                  )}
                </div>
              );

            const label = t(zh, en);
            return (
              <button
                key={id}
                title={label}
                onPointerEnter={
                  id === "stage" && prefs.preload
                    ? () => loadStage().catch(() => {})
                    : undefined
                }
                className={
                  "nav-item " +
                  (page === (id === "discover" ? "browse" : id) ? "active" : "")
                }
                onClick={() =>
                  id === "stage"
                    ? enterLyricStage("wall")
                    : id === "saved" && !online
                      ? connect()
                      : launch(id)
                }
              >
                <I />
                <span>{label}</span>
                {id === "liked" && likes.length > 0 && (
                  <small>{likes.length}</small>
                )}
              </button>
            );
          })}
          {plugins.list
            .filter(
              (p) =>
                !guest &&
                p.enabled &&
                plugins.panels[p.id] &&
                !prefs.hiddenPlugins?.includes(p.id),
            )
            .map((p) => (
              <button
                key={p.id}
                className={
                  "nav-item " +
                  (page === "plugin" && data === p.id ? "active" : "")
                }
                onClick={() => go("plugin", p.id)}
                title={p.name}
              >
                <Puzzle />
                <span>{p.name}</span>
              </button>
            ))}
        </nav>
        <div className="side-bottom">
          {navButton("settings", Settings2)}
          <button className="profile" onClick={connect}>
            {user?.avatar ? (
              <img src={user.avatar} alt="" />
            ) : (
              <div>
                <UserRound />
              </div>
            )}
            <span>
              {user?.displayName || user?.username || t("登录账号", "Sign in")}
            </span>
            <ChevronRight size={16} />
          </button>
        </div>
      </aside>
      <div className="workspace" inert={onStage}>
        <header className="topbar" data-tauri-drag-region="">
          {android && <button className="phone-mark" onClick={()=>setPhoneMenu(true)} aria-label={t("打开菜单","Menu")}><img alt="" src="/mint.png" /></button>}
          <Icon
            label={t("切换侧栏", "Toggle sidebar")}
            onClick={() => {
              if(android){setPhoneMenu(true);return;}
              collapse(!collapsed);
              update({ sidebarCollapsed: !collapsed });
            }}
          >
            <SidebarToggle prefs={prefs} />
          </Icon>
          <Icon
            label={t("后退", "Back")}
            disabled={nav.length < 2}
            onClick={navigateBack}
          >
            <ChevronLeft />
          </Icon>
          <Icon
            label={t("前进", "Forward")}
            disabled={!forward.length}
            onClick={navigateForward}
          >
            <ChevronRight />
          </Icon>
          <SearchField
            bili={page === "bili"}
            query={page === "bili" ? biliQuery : query}
            changeQuery={page === "bili" ? setBiliQuery : setQuery}
            submit={submit}
            tracks={tracks}
            search={search}
            recent={currentRows}
            play={player.play}
            openList={openList}
            owner={owner}
            enabled={verified && page !== "bili"}
          />
          <div className="grow" data-tauri-drag-region="" />
          {guest ? (
            <button
              aria-label={t("登录薄荷音乐", "Sign in")}
              className="secondary guest-login"
              onClick={connect}
            >
              <UserRound size={16} />
              {t("游客 · 登录", "Guest · Sign in")}
            </button>
          ) : (
            <SourceSelect
              value={page === "bili" ? "bilibili" : source}
              onChange={changeSource}
              onBili={webPlayer ? undefined : () => go("bili")}
            />
          )}
          {webPlayer && (
            <a
              href="/#downloads"
              className="web-desktop-link"
              title={t("下载 Windows 客户端", "Download Windows app")}
              target="_blank"
              rel="noopener"
            >
              <ArrowDownToLine size={16} />
              <span>{t("下载客户端", "Desktop app")}</span>
            </a>
          )}
          <WindowButtons />
        </header>
        <div className="viewport" data-view={page} ref={main}>
          <div
            key={
              page +
              String(data?.albumId || data?.name || data?.id || data || "") +
              source
            }
            className="page"
          >
            {connectionError && (
              <div className="failure">
                {connectionError.message}
                <button className="link" onClick={connect}>
                  {t("重新连接", "Reconnect")}
                </button>
              </div>
            )}
            {library.error && (
              <div className="failure">
                {library.error}
                <button className="link" onClick={library.retry}>
                  {t("重试", "Retry")}
                </button>
              </div>
            )}
            {content()}
          </div>
        </div>
      </div>
      {downloads.panel}
      {commentTrack?.id && lyrics && verified && !guest && (
        <SongComments
          key={commentTrack.id}
          track={commentTrack}
          play={
            commentTrack.id === barTrack.id
              ? null
              : () => {
                  player.play(commentTrack, [
                    commentTrack,
                    ...player.queueRef.current.filter(
                      (t) =>
                        t.id !== commentTrack.id &&
                        sourceOf(t) === sourceOf(commentTrack),
                    ),
                  ]);
                  discuss({ track: commentTrack, follow: true });
                }
          }
          close={() => discuss(null)}
          openUser={(author) => {
            discuss(null);
            go("community", { author });
          }}
        />
      )}
      {onStage ? (
        <Suspense
          fallback={<div className="immersive lyric-stage" aria-busy="true" />}
        >
          <LyricStage
            player={barPlayer}
            initialView={stageLanding || "pv"}
            returnFromStage={returnFromStage}
            collection={{
              tracks: isBili(barTrack) ? bili.db.tracks : tracks,
              radio: isBili(barTrack) ? emptyTracks : radio,
              liked: isBili(barTrack)
                ? bili.db.tracks.filter((s) => bili.db.liked.includes(s.id))
                : likes,
              recent: isBili(barTrack)
                ? bili.db.history
                    .map((id) => bili.db.tracks.find((s) => s.id === id))
                    .filter(Boolean)
                : currentRows,
            }}
            lyricsData={lyricsData}
            exiting={exiting}
            close={() => {
              showQueue(false);
              showLyrics(false);
            }}
            liked={activeLib.db.liked.includes(barTrack.id)}
            like={() => barTrack.id && like(barTrack)}
            queue={drawer}
            showQueue={() => showQueue(!drawer)}
            fullscreen={fullscreen}
            toggleFullscreen={() => toggleFullscreen()}
            openArtist={() => openArtist(barTrack)}
            watchVideo={isBili(barTrack) ? watchVideo : null}
          />
        </Suspense>
      ) : listening ? (
        <BiliListening
          player={barPlayer}
          close={() => showLyrics(false)}
          exiting={exiting}
          fullscreen={fullscreen}
          toggleFullscreen={() => toggleFullscreen()}
          list={listenList}
          toggleList={() => setListenList((v) => !v)}
          watchVideo={watchVideo}
        />
      ) : (
        lyrics && (
          <Lyrics
            onOpenDesign={() => {
              discuss(null);
              showQueue(false);
            }}
            enterStage={() => enterLyricStage("pv")}
            player={barPlayer}
            openArtist={openArtist}
            fullscreen={fullscreen}
            toggleFullscreen={() => toggleFullscreen()}
            lyricsData={lyricsData}
            exiting={exiting}
            close={() => showLyrics(false)}
          />
        )
      )}
      {drawer && <Queue player={barPlayer} close={() => showQueue(false)} />}
      {!onStage && (!android || !!barTrack.id || lyrics) && (
        <Bar
          commentsOpen={commentTrack?.id === barTrack.id}
          changeRadioOrder={changeRadioOrder}
          comments={comments}
          download={downloads.start}
          enterStage={() => enterLyricStage("pv")}
          player={barPlayer}
          openArtist={openArtist}
          liked={activeLib.db.liked.includes(barTrack.id)}
          like={(track) => (track.id ? like(track) : playRadio())}
          lyrics={lyrics}
          queue={listening ? listenList : drawer}
          watchVideo={watchVideo}
          showLyrics={() => {
            if (localIdle && !localTracks.length) return pick();
            if (isBili(barTrack)) {
              if (lyrics && !exiting) showLyrics(false);
              else listenFull(false);
              return;
            }
            if (selected) {
              playRadio();
              if (!radio.length) return;
            }
            showQueue(false);
            showLyrics(!lyrics || exiting);
          }}
          showQueue={() =>
            listening
              ? setListenList((v) => !v)
              : selected && !radio.length
                ? playRadio()
                : showQueue(!drawer)
          }
        />
      )}
      {verified && (
        <Listening
          key={owner}
          container={roomContainer}
          close={() => go("rooms")}
          {...{ player, notify, source, changeSource, owner }}
        />
      )}
      {auth && (
        <Login initialForgot={auth === "recover"} onClose={() => setAuth(false)} onSuccess={restoreSession} />
      )}
      {policy && (
        <Policy
          close={logout}
          accept={async (proof) => {
            await api("/v1/legal/accept", proof);
            resumeSignedInMode();
            setVerified(true);
            setPolicy(false);
            refresh();
          }}
        />
      )}
      {menu && (
        <TrackActions
          comments={comments}
          download={downloads.start}
          {...menu}
          db={db}
          player={player}
          like={like}
          close={() => setMenu(null)}
          add={add}
          create={createList}
          remove={(track) => importMusic([], track.id)}
          fromList={currentList}
          removeFromList={(track) =>
            library.change((db) => ({
              ...db,
              playlists: db.playlists.map((l) =>
                l.id === currentList.id
                  ? { ...l, ids: l.ids.filter((id) => id !== track.id) }
                  : l,
              ),
            }))
          }
        />
      )}
      {create && (
        <NewList
          onClose={() => setCreate(null)}
          onSave={(name) => createList(create.track, name)}
        />
      )}
      {deleting && currentList && (
        <Dialog
          title={t("删除歌单？", "Delete playlist?")}
          onClose={() => setDeleting(false)}
        >
          <p>{currentList.name}</p>
          <button
            className="primary"
            onClick={() => {
              library.change((db) => ({
                ...db,
                playlists: db.playlists.filter((l) => l.id !== currentList.id),
              }));
              setDeleting(false);
              go("home");
            }}
          >
            {t("删除", "Delete")}
          </button>
        </Dialog>
      )}
      {zoom && (
        <Dialog
          className="zoom"
          title={t("版本截图", "Screenshot")}
          onClose={() => setZoom(false)}
        >
          <img src="/art/desktop.webp" alt="Mint Music 2.3" />
        </Dialog>
      )}
      {opening && (
        <div className="toast">
          <LoaderCircle className="loading" />
        </div>
      )}
      {(toast || player.problem) && (
        <div role="status" className="toast">
          {toast || player.problem}
          {!toast && player.problem && (
            <button onClick={player.toggle}>{t("重试", "Retry")}</button>
          )}
        </div>
      )}
      <input
        ref={folderInput}
        type="file"
        multiple
        webkitdirectory={isNativeAndroid ? undefined : ""}
        accept={isNativeAndroid ? "application/x-mint-tree" : undefined}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files);
          if (files.length) importMusic(files, null, false, true);
          e.target.value = "";
        }}
      />
      <input
        ref={fileInput}
        hidden
        type="file"
        accept="audio/*,.flac,.m4a,.opus"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files);
          if (files.length) importMusic(files);
          e.target.value = "";
        }}
      />
    </main>
  );
}
