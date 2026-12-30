import { useEffect, useState, useRef } from "react";
import {
  LogOut,
  RefreshCw,
  FolderHeart,
  LoaderCircle,
  Headphones,
  MonitorPlay,
  UserRound,
} from "lucide-react";
import { useUI, Icon } from "./ui";
import { Picker } from "./Picker";
import { asTrack, biliRequest } from "./bili.mjs";
import { unique } from "./core.mjs";

export function BiliFavorites({ view, play, render }) {
  const { t } = useUI();
  const [account, setAccount] = useState(null),
    [folders, setFolders] = useState([]),
    [folder, setFolder] = useState(""),
    [tracks, setTracks] = useState([]),
    [more, setMore] = useState(false),
    [page, setPage] = useState(0),
    [busy, setBusy] = useState("account"),
    [error, setError] = useState(""),
    [waiting, setWaiting] = useState(false);
  const epoch = useRef(0);
  const active = folders.find((x) => x.id === folder);
  function reset() {
    setTracks([]);
    setPage(0);
    setMore(false);
    setFolder("");
    setFolders([]);
  }
  function fail(id, e) {
    if (epoch.current === id) {
      setBusy("");
      setError(e.message || String(e));
      setWaiting(false);
    }
  }
  async function inspect(poll = false) {
    const id = ++epoch.current;
    setError("");
    if (!poll) setBusy("account");
    try {
      const who = await biliRequest("account");
      if (epoch.current !== id) return;
      if (!who.signed) {
        reset();
        setAccount(null);
        setBusy("");
        setWaiting(!!who.open);
        return;
      }
      setWaiting(false);
      setAccount(who);
      setBusy("folders");
      const list = await biliRequest("folders");
      if (epoch.current !== id) return;
      setFolders(list);
      const next = list.find((x) => x.id === view.folder)?.id || list[0]?.id;
      if (next) await choose(next);
      else {
        reset();
        setBusy("");
      }
    } catch (e) {
      fail(id, e);
    }
  }
  useEffect(() => {
    inspect();
    return () => {
      epoch.current++;
    };
  }, []);
  useEffect(() => {
    if (!waiting) return;
    let stopped = false,
      timer;
    const tick = async () => {
      await inspect(true);
      if (!stopped) timer = setTimeout(tick, 1800);
    };
    timer = setTimeout(tick, 1600);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [waiting]);
  async function auth(action) {
    const id = ++epoch.current;
    setBusy(action);
    setError("");
    setWaiting(false);
    try {
      await biliRequest(action);
      if (id !== epoch.current) return;
      if (action === "login") setWaiting(true);
      else {
        reset();
        setAccount(null);
        delete view.folder;
      }
      setBusy("");
    } catch (e) {
      fail(id, e);
    }
  }
  async function choose(value) {
    view.folder = value;
    setFolder(value);
    setPage(0);
    setTracks([]);
    setMore(false);
    await fetchVideos(value, 0, [], false);
  }
  async function fetchVideos(value, n, rows, all, watch = false) {
    const id = ++epoch.current;
    setBusy(all ? "all" : "page");
    setError("");
    try {
      let next = true,
        previousPage = "";
      do {
        const data = await biliRequest("favorites", value, n + 1);
        if (epoch.current !== id) return;
        const fingerprint = data.items.map((x) => x.bvid).join(",");
        if (data.more && fingerprint && previousPage === fingerprint)
          throw Error(
            t(
              "平台重复返回同一页，请稍后重试",
              "Duplicate page returned. Please try again later.",
            ),
          );
        previousPage = fingerprint;
        n++;
        rows = unique([...rows, ...data.items.map((v) => asTrack(v))]);
        next = !!data.more;
        setTracks(rows);
        setMore(next);
        setPage(n);
        if (n >= 1000 && next)
          throw Error(t("收藏夹超过单次载入上限", "Folder exceeds page limit"));
      } while (all && next);
      setBusy("");
      if (all && rows.length) play(rows[0], watch, rows);
    } catch (e) {
      fail(id, e);
    }
  }
  function playFolder(watch) {
    if (!more) return play(tracks[0], watch, tracks);
    fetchVideos(folder, page, tracks, true, watch);
  }
  return (
    <section className="bili-collections">
      <div className="bili-user-row">
        <div className="bili-identity">
          <UserRound size={18} />
          <strong>
            {account?.name || t("哔哩哔哩账号", "Bilibili account")}
          </strong>
        </div>
        {account ? (
          <>
            <Icon
              disabled={!!busy}
              label={t("刷新收藏夹", "Refresh folders")}
              onClick={() => inspect()}
            >
              <RefreshCw size={17} />
            </Icon>
            <button
              className="secondary"
              onClick={() => auth("logout")}
              disabled={!!busy}
            >
              <LogOut size={15} />
              {t("退出 B 站", "Sign out")}
            </button>
          </>
        ) : (
          <button
            className="primary"
            disabled={!!busy}
            onClick={() => (waiting ? inspect() : auth("login"))}
          >
            {waiting
              ? t("已登录，刷新", "Check login")
              : t("登录哔哩哔哩", "Sign in to Bilibili")}
          </button>
        )}
      </div>
      {!account && (
        <p className="bili-hint">
          {waiting
            ? t(
                "在已打开的 B 站官网完成登录，收藏夹会自动显示。",
                "Complete sign-in in the Bilibili window.",
              )
            : t(
                "登录后可查看自己的 B 站收藏夹。登录信息仅保存在本机。",
                "Sign in to open your folders. Your session stays on this device.",
              )}
        </p>
      )}
      {!!folders.length && (
        <div className="bili-folder-row">
          <FolderHeart size={19} />
          <Picker
            label={t("选择收藏夹", "Favorite folder")}
            value={folder}
            onChange={choose}
            options={folders.map((f) => ({
              value: f.id,
              label: f.name + " · " + f.count,
            }))}
          />
          <div className="grow" />
          <button
            className="secondary"
            disabled={!!busy || (!more && !tracks.length)}
            onClick={() => playFolder(true)}
          >
            <MonitorPlay size={16} />
            {t("全部看", "Watch all")}
          </button>
          <button
            className="primary"
            disabled={!!busy || (!more && !tracks.length)}
            onClick={() => playFolder(false)}
          >
            <Headphones size={16} />
            {t("全部听", "Play all")}
          </button>
        </div>
      )}
      {busy && (
        <div className="bili-queue-status" role="status">
          <LoaderCircle className="loading" size={17} />
          {busy === "all"
            ? t("正在加入队列", "Building queue") +
              " · " +
              tracks.length +
              " / " +
              (active?.count || "…")
            : t("正在加载", "Loading")}
          {busy === "all" && (
            <button
              className="link"
              onClick={() => {
                epoch.current++;
                setBusy("");
              }}
            >
              {t("取消", "Cancel")}
            </button>
          )}
        </div>
      )}
      {error && (
        <div className="bili-error" role="alert">
          {error}
          <button className="link" onClick={() => inspect()}>
            {t("重试", "Retry")}
          </button>
        </div>
      )}
      {account && !error && !busy && !tracks.length && !more && (
        <div className="empty">
          {folders.length
            ? t(
                "这个收藏夹还没有可用视频",
                "No available videos in this folder",
              )
            : t("暂无收藏夹", "No folders yet")}
        </div>
      )}
      {render(tracks)}
      {more && !busy && (
        <button
          className="secondary bili-more"
          onClick={() => fetchVideos(folder, page, tracks, false)}
        >
          {t("更多视频", "Load more")}
        </button>
      )}
    </section>
  );
}
