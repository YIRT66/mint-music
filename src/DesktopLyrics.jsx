import { android } from "./androidBridge.mjs";
import { MobileOverlay } from "./AndroidUI";
import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  X,
  Lock,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Minus,
  Plus,
  Captions,
  Check,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { desktop, win } from "./platform";
import { lyricText } from "./cache";
import { defaults } from "./core.mjs";
import { listen } from "@tauri-apps/api/event";
import {
  parseLrc,
  lyricIndexAt,
  karaokeTokens,
  wordProgress,
} from "./lyrics.mjs";
import { useUI, Toggle } from "./ui";

const channelName = "mint-desktop-lyrics";
export function useLyrics(track, enabled) {
  const [data, setData] = useState({ lines: [], error: "", busy: false });
  const [revision, reload] = useState(null);
  const id = track.id;
  const lastRequest = useRef(null);
  useEffect(() => {
    if (!enabled) return;
    const force = revision?.track === track && lastRequest.current !== revision;
    lastRequest.current = revision;
    let alive = true;
    setData({ id, lines: [], error: "", busy: true });
    async function load() {
      const raw = await lyricText(track, force);
      if (alive)
        setData({ id, lines: parseLrc(raw || ""), error: "", busy: false });
    }
    load().catch((e) => {
      if (alive) setData({ id, lines: [], error: e.message, busy: false });
    });
    return () => {
      alive = false;
    };
  }, [track.id, enabled, revision]);
  return {
    ...(data.id === id ? data : { lines: [], busy: true, error: "" }),
    reload: () => reload({ track }),
  };
}

export function useDesktopLyrics(player, lines, notify) {
  const { prefs, update, reduced } = useUI();
  const {
    desktopLyrics: enabled,
    lyricsLocked: locked,
    lyricsTop: top,
  } = prefs;
  const latest = useRef();
  latest.current = { prefs, player, lines, reduced };
  useEffect(() => {
    if (!desktop) return;
    const sub = listen("mint-lyrics", ({ payload }) => {
      const prev = latest.current.prefs;
      update(
        payload
          ? { desktopLyrics: true, lyricsLocked: false }
          : { desktopLyrics: !prev.desktopLyrics },
      );
    });
    return () => {
      sub.then((unlisten) => unlisten()).catch(() => {});
    };
  }, [update]);
  useEffect(() => {
    if (!desktop) return;
    let live = true;
    invoke("desktop_lyrics", { enabled, locked, top }).catch((err) => {
      if (live && enabled) {
        update({ desktopLyrics: false });
        notify(String(err));
      }
    });
    return () => {
      live = false;
    };
  }, [enabled, locked, top, notify, update]);
  useEffect(
    () => () => {
      if (desktop)
        invoke("desktop_lyrics", {
          enabled: false,
          locked: false,
          top: false,
        }).catch(() => {});
    },
    [],
  );
  const bus = useRef(null);
  useEffect(() => {
    if (!enabled || !desktop) return;
    const channel = new BroadcastChannel(channelName);
    const audio = latest.current.player.audio;
    let key = "",
      last = 0,
      buffering = false;
    function send(force = false) {
      const { prefs, player, lines, reduced } = latest.current;
      const { current } = player;
      const time = audio.currentTime + prefs.lyricsOffset / 1000;
      const index = lyricIndexAt(lines, time),
        line = lines[index];
      const stamp = current.id + "|" + index;
      const now = Date.now(),
        running =
          player.playing && !audio.paused && !buffering && !audio.seeking;
      const tick = { time, at: now, speed: running ? audio.playbackRate : 0 };
      if (!force && key === stamp) {
        if (running && now - last >= 600) {
          channel.postMessage({ tick });
          last = now;
        }
        return;
      }
      key = stamp;
      last = now;
      const next = lines[index + 1];
      const end =
        next?.time ||
        Math.min(current.duration || Infinity, (line?.time || 0) + 7);
      channel.postMessage({
        key: stamp,
        tick,
        playing: player.playing,
        language: prefs.language,
        reduced,
        text: line?.text || current.title,
        subtitle:
          prefs.lyricsMode === "single"
            ? ""
            : !line
              ? current.artist
              : prefs.lyricsMode === "next"
                ? next?.text || ""
                : line.translation || next?.text || "",
        tokens:
          line && !reduced && prefs.lyricsProgress
            ? karaokeTokens(line, end)
            : [],
        size: prefs.lyricsSize,
        opacity: prefs.lyricsOpacity,
        color: prefs.lyricsColor,
        highlight: prefs.lyricsHighlight,
        align: prefs.lyricsAlign,
        backdrop: prefs.lyricsBackdrop,
        locked: prefs.lyricsLocked,
        mode: prefs.lyricsMode,
      });
    }
    bus.current = send;
    channel.onmessage = ({ data }) => {
      const { player, prefs } = latest.current;
      if (data === "ready") send(true);
      if (data === "close") update({ desktopLyrics: false });
      if (data === "lock") {
        update({ lyricsLocked: true });
        notify(
          prefs.language === "zh"
            ? "可从托盘菜单解锁桌面歌词"
            : "Unlock desktop lyrics from the tray menu",
        );
      }
      if (data === "toggle") player.toggle();
      if (data === "previous" || data === "next")
        player.skip(data === "next" ? 1 : -1);
      if (data === "larger" || data === "smaller")
        update({
          lyricsSize: Math.max(
            20,
            Math.min(56, prefs.lyricsSize + (data === "larger" ? 2 : -2)),
          ),
        });
      if (data === "lines")
        update({
          lyricsMode: prefs.lyricsMode === "single" ? "auto" : "single",
        });
    };
    function changed(e) {
      if (e.type === "waiting") buffering = true;
      if (e.type === "playing" || e.type === "seeked") buffering = false;
      send(true);
    }
    const events = [
      "playing",
      "pause",
      "seeked",
      "seeking",
      "waiting",
      "ratechange",
      "ended",
    ];
    for (const event of events) audio.addEventListener(event, changed);
    const timer = setInterval(() => send(), 85);
    send(true);
    return () => {
      for (const event of events) audio.removeEventListener(event, changed);
      clearInterval(timer);
      bus.current = null;
      channel.close();
    };
  }, [enabled, notify, update]);
  useEffect(() => {
    bus.current?.(true);
  }, [prefs, lines, player.current, player.playing, reduced]);
}

function LyricsText({ info, clock }) {
  const words = useRef(null),
    body = useRef(null);
  useLayoutEffect(() => {
    const line = words.current,
      box = body.current;
    const chars = Array.from(line.children);
    let frame,
      previous = -1,
      overflow = 0;
    function measure() {
      overflow = Math.max(0, line.scrollWidth - box.clientWidth);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(line);
    measure();
    function draw() {
      const tick = clock.current;
      if (!tick) return;
      const now =
        tick.time + (Math.max(0, Date.now() - tick.at) * tick.speed) / 1000;
      const tokens = info.tokens;
      let current = 0;
      while (
        current < tokens.length &&
        tokens[current].start + tokens[current].duration <= now
      )
        current++;
      if (current !== previous) {
        for (let i = 0; i < chars.length; i++)
          chars[i].style.setProperty("--sung", i < current ? "100%" : "0%");
        previous = current;
      }
      const active = tokens[current];
      const progress = active
        ? wordProgress(now, active.start, active.duration)
        : 0;
      if (chars[current])
        chars[current].style.setProperty(
          "--sung",
          Math.round(progress * 100) + "%",
        );
      const fraction = tokens.length ? (current + progress) / tokens.length : 0;
      const shift = overflow
        ? Math.max(
            0,
            Math.min(
              overflow,
              line.scrollWidth * fraction - box.clientWidth * 0.48,
            ),
          )
        : 0;
      line.style.transform = "translate3d(" + -shift + "px,0,0)";
      if (tick.speed && current < tokens.length)
        frame = requestAnimationFrame(draw);
    }
    draw();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [info, clock]);
  return (
    <div
      className={"caption-copy " + info.align}
      style={{
        "--caption-color": info.color,
        "--caption-accent": info.highlight,
        fontSize: info.size,
        opacity: info.opacity / 100,
      }}
    >
      <div ref={body} className="caption-clip">
        <strong ref={words} className={info.tokens.length ? "timed" : ""}>
          {info.tokens.length
            ? info.tokens.map((token, i) => <b key={i}>{token.text}</b>)
            : info.text}
        </strong>
      </div>
      {info.subtitle && <span className="caption-sub">{info.subtitle}</span>}
    </div>
  );
}
const palette = [
  "#ffffff",
  "#72f5cc",
  "#ffda87",
  "#a1d5ff",
  "#f5b1d2",
  "#c6baff",
  "#171717",
];
export function LyricsSettings() {
  const { prefs, update, t } = useUI();
  const [problem, setProblem] = useState("");
  const choice = (label, field, items) => (
    <div className="setting-line" key={field}>
      {label}
      <SlidingGroup className="line-choices push">
        {items.map(([value, name]) => (
          <button
            key={value}
            aria-pressed={prefs[field] === value}
            onClick={() => update({ [field]: value })}
          >
            {name}
          </button>
        ))}
      </SlidingGroup>
    </div>
  );
  const colors = (label, field) => (
    <div className="color-line lyric-palette">
      <span>{label}</span>
      <div>
        {palette.map((color, i) => (
          <button
            key={color}
            style={{
              backgroundColor: color,
              color: i === 6 ? "white" : "#242424",
            }}
            aria-label={
              label +
              " " +
              t(
                ["白色", "薄荷色", "暖黄", "天蓝", "浅粉", "浅紫", "黑色"][i],
                ["White", "Mint", "Amber", "Blue", "Pink", "Lilac", "Black"][i],
              )
            }
            aria-pressed={prefs[field] === color}
            onClick={() => update({ [field]: color })}
          >
            {prefs[field] === color && <Check size={14} />}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <section className="lyric-settings">
      <h2 data-section="desktop">{t("桌面歌词", "Desktop lyrics")}</h2>
      <div
        className="caption-demo"
        style={{
          textAlign: prefs.lyricsAlign,
          "--backdrop": prefs.lyricsBackdrop / 100,
        }}
      >
        <div
          style={{
            opacity: prefs.lyricsOpacity / 100,
            color: prefs.lyricsColor,
            fontSize: Math.min(34, prefs.lyricsSize * 0.73),
          }}
        >
          <strong
            style={{
              "--demo-color": prefs.lyricsProgress
                ? prefs.lyricsHighlight
                : prefs.lyricsColor,
            }}
          >
            {t("晚风轻轻穿过海岸", "A breeze along the shore")}
          </strong>
          {prefs.lyricsMode !== "single" && (
            <span>
              {prefs.lyricsMode === "next"
                ? t("灯火依次亮起", "Lights come on, one by one")
                : t("A breeze along the shore", "晚风轻轻穿过海岸")}
            </span>
          )}
        </div>
      </div>
      <div className="prefs-block caption-layout">
        {android ? <MobileOverlay/> : desktop ? (
          <>
            <Toggle
              field="desktopLyrics"
              label={t("显示桌面歌词", "Show desktop lyrics")}
            />
            {prefs.desktopLyrics && (
              <>
                <Toggle
                  field="lyricsLocked"
                  label={t("锁定位置并允许鼠标穿透", "Lock and click through")}
                />
                <Toggle
                  field="lyricsTop"
                  label={t("保持置顶", "Always on top")}
                />
                <div className="setting-line">
                  {t("窗口位置", "Window position")}
                  <button
                    className="link push"
                    onClick={() =>
                      invoke("desktop_lyrics", {
                        enabled: true,
                        locked: prefs.lyricsLocked,
                        top: prefs.lyricsTop,
                        reset: true,
                      }).catch((e) => setProblem(String(e)))
                    }
                  >
                    {t("恢复默认位置", "Reset position")}
                  </button>
                </div>
                {problem && <p className="error">{problem}</p>}
              </>
            )}
          </>
        ) : (
          <p className="muted">
            {t(
              "在桌面版或实时预览 CMD 中打开浮窗。",
              "Use the desktop player to open the overlay.",
            )}
          </p>
        )}
        {choice(t("歌词行数", "Lines"), "lyricsMode", [
          ["single", t("单行", "Single")],
          ["next", t("下一句", "Next")],
          ["auto", t("优先译文", "Translation")],
        ])}
        {choice(t("对齐方式", "Alignment"), "lyricsAlign", [
          ["left", t("居左", "Left")],
          ["center", t("居中", "Center")],
          ["right", t("居右", "Right")],
        ])}
      </div>
      <div className="prefs-block caption-colors">
        <Toggle
          field="lyricsProgress"
          label={t("逐字高亮", "Highlight words")}
        />
        {colors(t("文字颜色", "Text color"), "lyricsColor")}
        {prefs.lyricsProgress &&
          colors(t("高亮颜色", "Highlight color"), "lyricsHighlight")}
      </div>
      <div className="prefs-block caption-sliders">
        {[
          ["lyricsSize", t("字号", "Text size"), 20, 56, 1, "px"],
          ["lyricsOpacity", t("不透明度", "Opacity"), 25, 100, 1, "%"],
          ["lyricsBackdrop", t("背景深浅", "Background"), 0, 85, 1, "%"],
          [
            "lyricsOffset",
            t("歌词提前量", "Timing offset"),
            -3000,
            3000,
            100,
            "ms",
          ],
        ].map(([key, label, min, max, step, unit]) => (
          <label className="setting-line volume-line" key={key}>
            {label}
            <input
              type="range"
              aria-label={label}
              min={min}
              max={max}
              step={step}
              value={prefs[key]}
              aria-valuetext={prefs[key] + unit}
              data-centered={(min < 0 && -min === max) || undefined}
              style={{
                "--played": ((prefs[key] - min) / (max - min)) * 100 + "%",
              }}
              onChange={(e) => update({ [key]: Number(e.target.value) })}
            />
            <small>
              {prefs[key]}
              {unit}
            </small>
          </label>
        ))}
      </div>
      <button
        className="link caption-reset"
        onClick={() =>
          update(
            Object.fromEntries(
              Object.entries(defaults).filter(
                ([key]) =>
                  key.startsWith("lyrics") &&
                  !["lyricsTop", "lyricsLocked"].includes(key),
              ),
            ),
          )
        }
      >
        {t("重置歌词样式", "Reset appearance")}
      </button>
    </section>
  );
}

export function DesktopLyrics() {
  const [info, set] = useState(null);
  const bus = useRef(null),
    clock = useRef(null);
  useEffect(() => {
    const channel = (bus.current = new BroadcastChannel(channelName));
    channel.onmessage = ({ data }) => {
      if (data?.tick) clock.current = data.tick;
      if (data?.text) set(data);
    };
    channel.postMessage("ready");
    return () => channel.close();
  }, []);
  if (!info) return null;
  const t = (a, b) => (info.language === "en" ? b : a);
  return (
    <main
      className={
        "floating-lyrics" +
        (info.locked ? " locked" : "") +
        (info.reduced ? " still" : "")
      }
      style={{ "--backdrop": info.backdrop / 100 }}
      onMouseDown={(e) => {
        if (e.button === 0 && !info.locked && !e.target.closest("button"))
          win?.startDragging();
      }}
    >
      <div className="floating-tools">
        {[
          [SkipBack, "previous", t("上一首", "Previous")],
          [
            info.playing ? Pause : Play,
            "toggle",
            t("播放或暂停", "Play or pause"),
          ],
          [SkipForward, "next", t("下一首", "Next")],
          [Minus, "smaller", t("减小字号", "Smaller text")],
          [Plus, "larger", t("增大字号", "Larger text")],
          [Captions, "lines", t("切换单行或双行", "Toggle lines")],
          [Lock, "lock", t("锁定", "Lock")],
          [X, "close", t("关闭", "Close")],
        ].map(([I, key, label]) => (
          <button
            key={key}
            title={label}
            aria-label={label}
            onClick={() => bus.current.postMessage(key)}
          >
            <I size={16} />
          </button>
        ))}
      </div>
      <div className="floating-line" key={info.key}>
        <LyricsText info={info} clock={clock} />
      </div>
    </main>
  );
}
