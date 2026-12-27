import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { desktop } from "./platform";
import { Art, useUI } from "./ui";
import { formatTime } from "./lyrics.mjs";

const channelName = "mint-mini-player";
export function useMini(player, liked, like, notify, fullscreen) {
  const { prefs, update, reduced } = useUI();
  const [hidden, setHidden] = useState(false),
    [override, setOverride] = useState(null);
  const visible =
    (!fullscreen || hidden) &&
    (override ??
      (prefs.miniMode === "always" || (hidden && prefs.miniMode === "tray")));
  const ref = useRef();
  ref.current = { player, liked, like, visible, prefs, reduced };
  useEffect(() => {
    setOverride(null);
  }, [prefs.miniMode]);
  useEffect(() => {
    if (!desktop) return;
    invoke("tray_mode", { enabled: prefs.closeToTray }).catch((err) => {
      if (prefs.closeToTray && !String(err).includes("not found")) {
        notify(String(err));
        update({ closeToTray: false });
      }
    });
  }, [prefs.closeToTray, notify, update]);
  useEffect(() => {
    if (!desktop) return;
    const events = [
      listen("mint-hidden", (e) => {
        setHidden(e.payload);
        setOverride(null);
      }),
      listen("mint-tray", (e) => {
        const { player, visible } = ref.current;
        if (e.payload === 2) setOverride(!visible);
        else if (e.payload === 1) player.skip(1);
        else player.toggle();
      }),
    ];
    return () => {
      events.forEach((task) => task.then((off) => off()));
      invoke("tray_mode", { enabled: false }).catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (!desktop) return;
    let alive = true;
    const bus = new BroadcastChannel(channelName);
    let layout = { docked: false, light: true },
      laying = false;
    function send() {
      if (!alive || !visible) return;
      const {
        player: { current, audio, playing },
        liked,
        prefs,
      } = ref.current;
      const { id, title, artist, cover } = current;
      bus.postMessage({
        track: { id, title, artist, cover },
        playing,
        liked,
        duration: Number.isFinite(audio.duration)
          ? audio.duration
          : current.duration || 0,
        time: audio.currentTime,
        language: prefs.language,
        reduced: ref.current.reduced,
        theme:
          prefs.miniInk === "light"
            ? "dark"
            : prefs.miniInk === "dark"
              ? "light"
              : (prefs.miniInk === "system" ? layout.systemLight : layout.light)
                ? "light"
                : "dark",
        docked: layout.docked,
      });
    }
    bus.onmessage = ({ data }) => {
      if (!alive || !visible) return;
      const { player, like } = ref.current;
      if (data === "restore") {
        setOverride(null);
        invoke("mini_player", { action: "restore" }).catch((e) =>
          notify(String(e)),
        );
      } else if (data === "hide") setOverride(false);
      else if (data === "play") player.toggle();
      else if (data === "next" || data === "previous")
        player.skip(data === "next" ? 1 : -1);
      else if (data === "like" && player.current.id) like(player.current);
      else if (
        Number.isFinite(data?.seek) &&
        Number.isFinite(player.audio.duration)
      )
        player.audio.currentTime = Math.max(
          0,
          Math.min(player.audio.duration, data.seek),
        );
      send();
    };
    const timer = visible ? setInterval(send, 400) : null;
    async function place(action) {
      if (laying) return;
      laying = true;
      try {
        const result = await invoke("mini_player", { action });
        if (!alive && action === "show" && !ref.current.visible) {
          await invoke("mini_player", { action: "hide" });
          return;
        }
        if (result) layout = result;
        send();
      } catch (e) {
        if (alive && visible && action === "show") notify(String(e));
      } finally {
        laying = false;
      }
    }
    place(visible ? "show" : "hide");
    const watch = visible ? setInterval(() => place("layout"), 2500) : null;
    return () => {
      alive = false;
      clearInterval(watch);
      clearInterval(timer);
      bus.close();
    };
  }, [visible, notify]);
  useEffect(
    () => () => {
      if (desktop) invoke("mini_player", { action: "hide" }).catch(() => {});
    },
    [],
  );
  return { visible, toggle: () => setOverride(!visible) };
}
export function MiniPlayer() {
  const [data, set] = useState(null),
    bus = useRef();
  useEffect(() => {
    const channel = (bus.current = new BroadcastChannel(channelName));
    channel.onmessage = ({ data }) => {
      if (data?.track) {
        document.documentElement.dataset.theme = data.theme;
        document.documentElement.dataset.motion = data.reduced
          ? "reduced"
          : "full";
        set(data);
      }
    };
    channel.postMessage("ready");
    return () => channel.close();
  }, []);
  if (!data) return null;
  const { track, liked, playing, time, duration } = data;
  const t = (zh, en) => (data.language === "en" ? en : zh);
  const send = (message) => bus.current.postMessage(message);
  const action = (glyph, name, label, style = "") => (
    <button
      title={label}
      aria-label={label}
      className={style}
      onClick={() => send(name)}
    >
      <span aria-hidden="true">{glyph}</span>
    </button>
  );
  return (
    <main
      className={"task-music " + (data.docked ? "docked" : "raised")}
      onContextMenu={(e) => {
        e.preventDefault();
        send("hide");
      }}
    >
      <button
        className="task-cover"
        title={t("打开主窗口", "Show player")}
        aria-label={t("打开主窗口", "Show player")}
        onClick={() => send("restore")}
      >
        <Art track={track} />
      </button>
      <button
        className="mini-metadata"
        onClick={() => send("restore")}
        title={
          track.title +
          " · " +
          track.artist +
          "   " +
          formatTime(time) +
          " / " +
          formatTime(duration)
        }
      >
        <strong>{track.title}</strong>
        <span>{track.artist}</span>
      </button>
      <div className="mini-controls">
        {action("\uE892", "previous", t("上一首", "Previous"))}
        {action(
          playing ? "\uE769" : "\uE768",
          "play",
          playing ? t("暂停", "Pause") : t("播放", "Play"),
          "mini-play",
        )}
        {action("\uE893", "next", t("下一首", "Next"))}
        {action(
          liked ? "\uEB52" : "\uEB51",
          "like",
          liked ? t("取消喜欢", "Unlike") : t("喜欢", "Like"),
          liked ? "mini-liked" : "",
        )}
      </div>
      <input
        type="range"
        aria-label={t("播放进度", "Seek")}
        title={formatTime(time) + " / " + formatTime(duration)}
        style={{ "--played": (100 * time) / (duration || 1) + "%" }}
        value={Math.min(time, duration || 1)}
        min={0}
        step={0.1}
        max={duration || 1}
        disabled={!duration}
        onChange={(e) => send({ seek: Number(e.target.value) })}
      />
    </main>
  );
}
