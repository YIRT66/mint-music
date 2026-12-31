import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowUpRight, ExternalLink, RefreshCw } from "lucide-react";
import { checkNetease } from "./netease";
import { invalidateProvider } from "./cache";
import { desktop } from "./platform";
import { load, save } from "./core.mjs";
import { useUI } from "./ui";

const address = {
  netease: "https://music.163.com/#/my/",
  qq: "https://y.qq.com/portal/profile.html",
};
const callSite = (provider, action, playlist = null) =>
  invoke("music_site", { provider, action, playlist });
export const siteKey = (owner, id) => "site." + owner + "." + id;
export async function showSiteList(item) {
  if (!address[item.provider] || !/^\d{1,20}$/.test(item.id))
    throw Error("无效的官网歌单");
  return callSite(item.provider, "open", item.id);
}

export function MusicSite({
  provider,
  owner,
  refresh,
  connected,
  onLists,
  notify,
  onClose,
  onChange,
}) {
  const { t, sourceLabel } = useUI();
  const key = siteKey(owner, provider);
  const [saved, setSaved] = useState(() => load(key, null));
  const [phase, setPhase] = useState("idle"),
    [error, setError] = useState(""),
    [syncing, setSyncing] = useState(false);
  const [reset, setReset] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const session = useRef(0);
  const active = ["checking", "waiting", "ready"].includes(phase);
  const name = sourceLabel(provider);
  function store(value) {
    if (!value || !load(key, null)) void invalidateProvider(provider);
    if (value) save(key, value);
    else localStorage.removeItem("mint2." + key);
    setSaved(value);
    onChange();
  }
  useEffect(
    () => () => {
      session.current++;
    },
    [],
  );
  async function open(action = "open") {
    if (!desktop) {
      window.open(address[provider], "_blank", "noopener,noreferrer");
      return;
    }
    const ticket = ++session.current;
    setError("");
    setReset(false);
    setPhase("opening");
    try {
      await callSite(provider, action);
      if (ticket === session.current) {
        setAttempt(ticket);
        setPhase("checking");
      }
    } catch (e) {
      if (ticket === session.current) {
        setError(String(e));
        setPhase("idle");
      }
    }
  }
  useEffect(() => {
    if (!active) return;
    let cancelled = false,
      timer,
      last = "",
      signedOut = 0;
    const ticket = session.current;
    const valid = () => !cancelled && session.current === ticket;
    const inspect = async () => {
      if (!valid()) return;
      try {
        const status = await callSite(provider, "inspect");
        if (!valid()) return;
        if (!status.open) {
          if (provider === "netease") await refresh(true);
          setPhase("idle");
          return;
        }
        if (provider === "netease") {
          status.signed = await checkNetease();
          if (!valid()) return;
          status.loggedOut = !status.signed;
        }
        if (status.signed) {
          signedOut = 0;
          const items = status.items.map(({ id, name }) => ({
            id,
            name,
            provider,
            site: true,
          }));
          const fingerprint = JSON.stringify(items);
          if (last !== fingerprint) {
            const prior = load(key, null);
            store({
              checkedAt: Date.now(),
              items: items.length ? items : prior?.items || [],
            });
            if (!last) {
              notify(name + t(" · 网页已登录", " · Signed in on this device"));
              refresh(provider === "netease");
            }
            last = fingerprint;
          }
          setPhase("ready");
        } else if (status.loggedOut) {
          if (++signedOut >= 2) {
            last = "";
            if (load(key, null)) {
              store(null);
              if (provider === "netease") refresh(true);
            }
            setPhase("waiting");
          }
        } else signedOut = 0;
        setError("");
        timer = setTimeout(inspect, status.signed ? 3000 : 1600);
      } catch (e) {
        if (valid()) {
          setError(String(e));
          setPhase("idle");
        }
      }
    };
    timer = setTimeout(inspect, 700);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, provider, key, attempt]);
  async function forget() {
    session.current++;
    setPhase("opening");
    setError("");
    try {
      await callSite(provider, "clear");
      store(null);
      if (provider === "netease") await refresh(true);
      setReset(false);
      notify(t("已清除本机网页登录", "Website data cleared"));
    } catch (e) {
      setError(String(e));
    } finally {
      setPhase("idle");
    }
  }
  async function sync() {
    setSyncing(true);
    setError("");
    try {
      const rows = await refresh();
      const status = rows?.find((r) => r.id === provider);
      if (status?.authenticated ?? status?.connected) {
        notify(
          status.localSite
            ? t("网易云已连接", "NetEase connected")
            : t("云端授权已同步", "Cloud connection refreshed"),
        );
        onClose();
      } else
        setError(
          provider === "netease"
            ? t(
                "未检测到有效登录，请在网易云官网完成登录后重试。",
                "Complete NetEase sign-in and retry.",
              )
            : t(
                "未找到云端授权，仍可在官网登录和听歌。",
                "No cloud connection. You can still use the official site.",
              ),
        );
    } catch (e) {
      setError(String(e));
    } finally {
      setSyncing(false);
    }
  }
  const waiting = phase === "checking" || phase === "waiting";
  return (
    <div className="site-panel">
      <strong role="status">
        {phase === "opening"
          ? t("正在打开…", "Opening…")
          : waiting
            ? t(
                "请在官网窗口完成登录",
                "Finish signing in on the official site",
              )
            : phase === "ready"
              ? t("已在本机登录", "Signed in on this device")
              : saved
                ? provider === "netease" && !connected
                  ? t("请验证本机登录", "Check sign-in")
                  : t("已保存本机网页登录", "Website session saved")
                : name + t("官网登录", " web sign-in")}
      </strong>
      <p>
        {desktop
          ? provider === "netease"
            ? t(
                "在网易云官网完成登录后，回到薄荷音乐即可使用发现、私人漫游和平台歌单。",
                "Sign in on NetEase, then return to use Discover, radio and playlists.",
              )
            : t(
                "在官网选择登录并扫码。登录保留在本机，打开“我的音乐”可同步页面上显示的歌单。",
                "Sign in on the official site and open My Music to sync visible playlists on this device.",
              )
          : t(
              "请用桌面版在独立窗口登录并同步歌单。",
              "Use the desktop app to sync website playlists.",
            )}
      </p>
      {!connected && provider !== "netease" && (
        <p>
          {t(
            "网页歌单在官网播放。主播放器使用单独的云端授权。",
            "Website playlists play on the official site. In-app playback requires a separate cloud connection.",
          )}
        </p>
      )}
      <div className="site-actions">
        <button
          className="primary"
          disabled={phase === "opening"}
          onClick={() => open()}
        >
          <ExternalLink size={15} />
          {active
            ? t("回到官网窗口", "Show window")
            : saved
              ? t("打开官网", "Open website")
              : t("打开官网登录", "Sign in on website")}
        </button>
        {desktop && (
          <button
            className="secondary"
            onClick={() => open("library")}
            disabled={phase === "opening"}
          >
            {t("我的音乐", "My music")}
          </button>
        )}
          {onLists && saved?.items?.length > 0 && (
          <button
            className="secondary"
            onClick={() =>
              onLists({
                name: name + " · " + t("网页歌单", "Website playlists"),
                items: saved.items,
              })
            }
          >
            {t("网页歌单", "Playlists")} · {saved.items.length}
            <ArrowUpRight size={15} />
          </button>
        )}
        {!connected && (
          <button className="link" disabled={syncing} onClick={sync}>
            <RefreshCw size={14} className={syncing ? "loading" : ""} />
            {provider === "netease"
              ? t("检查登录状态", "Check sign-in")
              : t("同步云端授权", "Sync cloud access")}
          </button>
        )}
        {desktop && (active || saved || phase === "idle") && (
          <button
            className="link"
            disabled={phase === "opening"}
            onClick={() => setReset(!reset)}
          >
            {t("清除网页登录", "Clear website data")}
          </button>
        )}
      </div>
      {reset && (
        <div className="site-actions">
          <span>
            {t(
              "清除这个平台在本机的网页登录和歌单？",
              "Clear this website session and playlists?",
            )}
          </span>
          <button className="secondary" onClick={() => setReset(false)}>
            {t("取消", "Cancel")}
          </button>
          <button className="secondary danger" onClick={forget}>
            {t("确认清除", "Clear")}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
