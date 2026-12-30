import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useRef, useState, useMemo } from "react";
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Repeat,
  Repeat1,
  Shuffle,
  Volume2,
  VolumeX,
  Heart,
  ListMusic,
  ChevronUp,
  ChevronDown,
  Maximize2,
  Maximize,
  Minimize,
  Image as ImageIcon,
  Disc3,
  AlignCenter,
  Minimize2,
  LoaderCircle,
  X,
  LocateFixed,
  FilePlus2,
  Mic2,
  MonitorPlay,
  MessageCircle,
  Download,
  Orbit,
} from "lucide-react";
import { Icon, Art, useUI, WindowButtons } from "./ui";
import {
  formatTime,
  parseLrc,
  lyricIndexAt,
  karaokeTokens,
  wordProgress,
} from "./lyrics.mjs";
import { writeData } from "./platform";
import { Backdrop, DesignButton } from "./PlayerDesign";

export function Timeline({ audio, current }) {
  const { t } = useUI();
  const [position, setPosition] = useState(0),
    [length, setLength] = useState(0);
  useEffect(() => {
    function time() {
      setPosition(audio.currentTime || 0);
      setLength(Number.isFinite(audio.duration) ? audio.duration : 0);
    }
    time();
    const events = [
      "timeupdate",
      "durationchange",
      "loadedmetadata",
      "emptied",
    ];
    events.forEach((k) => audio.addEventListener(k, time));
    return () => events.forEach((k) => audio.removeEventListener(k, time));
  }, [audio, current]);
  const max = length || current.duration || 1;
  return (
    <div className="timeline">
      <small>{formatTime(position)}</small>
      <input
        aria-label={t("播放进度", "Seek")}
        type="range"
        step=".1"
        min="0"
        max={max}
        value={Math.min(max, position)}
        disabled={!length}
        style={{ "--played": (position / max) * 100 + "%" }}
        onChange={(e) => (audio.currentTime = +e.currentTarget.value)}
      />
      <small>{formatTime(length || current.duration || 0)}</small>
    </div>
  );
}
export function Bar({
  commentsOpen,
  changeRadioOrder,
  comments,
  download,
  player: p,
  openArtist,
  liked,
  like,
  showQueue,
  showLyrics,
  watchVideo,
  lyrics,
  queue,
  enterStage,
}) {
  const { t, prefs, update } = useUI();
  const { current, playing, audio, busy } = p;
  const modes = {
    list: [Repeat, t("列表循环", "Repeat all")],
    one: [Repeat1, t("单曲循环", "Repeat one")],
    shuffle: [Shuffle, t("随机播放", "Shuffle")],
  };
  const isRadio = p.radio && !p.pendingRadio && !!changeRadioOrder;
  const mode = isRadio ? p.radioOrder : prefs.mode;
  const [Mode, modeLabel] = modes[mode];
  const lastVolume = useRef(0.55);
  return (
    <footer className="playerbar">
      <div className="track-info">
        <button
          className="now-art"
          aria-label={t("正在聆听", "Now playing")}
          onClick={showLyrics}
        >
          {current.id ? (
            <Art track={current} />
          ) : (
            <span className="idle-art">
              <Disc3 size={27} />
            </span>
          )}
          <ChevronUp />
        </button>
        <div className="details">
          <button
            className="now-title"
            title={current.title}
            onClick={showLyrics}
          >
            {current.title}
          </button>
          <button
            className="now-artist"
            title={current.artist}
            disabled={!current.artist || !current.id}
            onClick={() => openArtist(current)}
          >
            {current.artist || t("未知歌手", "Unknown artist")}
          </button>
        </div>
        <Icon
          label={liked ? t("取消喜欢", "Unlike") : t("喜欢", "Like")}
          disabled={!current.id}
          className={liked ? "love" : ""}
          onClick={() => like(current)}
        >
          <Heart />
        </Icon>
        {current.id &&
          comments &&
          current.provider !== "local" &&
          current.provider !== "bilibili" && (
            <Icon
              label={t("歌曲评论", "Comments")}
              aria-expanded={!!commentsOpen}
              aria-controls={commentsOpen ? "song-discussion" : undefined}
              className={commentsOpen ? "mode selected" : ""}
              onClick={() => comments(current)}
            >
              <MessageCircle />
            </Icon>
          )}
        {current.id && download && current.provider !== "bilibili" && (
          <Icon
            label={t("下载歌曲", "Download song")}
            onClick={() => download([current])}
          >
            <Download />
          </Icon>
        )}
      </div>
      <div className="transport">
        <div className="controls">
          <Icon
            label={modeLabel}
            className={"mode " + (mode !== "list" ? "selected" : "")}
            onClick={() => {
              const next = { list: "shuffle", shuffle: "one", one: "list" }[
                mode
              ];
              if (isRadio) changeRadioOrder(next);
              else update({ mode: next });
            }}
          >
            <Mode />
          </Icon>
          <Icon label={t("上一首", "Previous")} onClick={() => p.skip(-1)}>
            <SkipBack />
          </Icon>
          <button
            className="play"
            aria-label={playing ? t("暂停", "Pause") : t("播放", "Play")}
            onClick={p.toggle}
            disabled={busy}
          >
            {busy ? (
              <LoaderCircle className="loading" />
            ) : playing ? (
              <Pause />
            ) : (
              <Play />
            )}
          </button>
          <Icon label={t("下一首", "Next")} onClick={() => p.skip(1)}>
            <SkipForward />
          </Icon>
          <Icon
            label={
              current.provider === "bilibili"
                ? t("返回视频", "Return to video")
                : t("歌词", "Lyrics")
            }
            className={"mode " + (lyrics ? "selected" : "")}
            onClick={current.provider === "bilibili" ? watchVideo : showLyrics}
          >
            {current.provider === "bilibili" ? <MonitorPlay /> : <Mic2 />}
          </Icon>
        </div>
        <Timeline audio={audio} current={current} />
      </div>
      <div className="extras">
        <Icon
          label={prefs.volume ? t("静音", "Mute") : t("取消静音", "Unmute")}
          onClick={() => {
            if (prefs.volume) lastVolume.current = prefs.volume;
            update({ volume: prefs.volume ? 0 : lastVolume.current });
          }}
        >
          {prefs.volume ? <Volume2 /> : <VolumeX />}
        </Icon>
        <input
          aria-label={t("调节音量", "Volume slider")}
          type="range"
          min="0"
          max="1"
          step=".01"
          value={prefs.volume}
          style={{ "--played": prefs.volume * 100 + "%" }}
          onChange={(e) => update({ volume: +e.target.value })}
        />
        <button
          className={"queue-button " + (queue ? "selected" : "")}
          aria-label={t("播放队列", "Queue")}
          onClick={showQueue}
        >
          <ListMusic size={21} />
          {p.queue.length}
        </button>
        <Icon
          className="stage-entry"
          label={t("舞台模式", "Stage mode")}
          onClick={enterStage}
        >
          <Orbit />
        </Icon>
        <Icon label={t("展开播放器", "Expand player")} onClick={showLyrics}>
          {lyrics ? <Minimize2 /> : <Maximize2 />}
        </Icon>
      </div>
    </footer>
  );
}
export function Lyrics({
  enterStage,
  onOpenDesign,
  player: p,
  close,
  lyricsData,
  exiting,
  openArtist,
  fullscreen,
  toggleFullscreen,
}) {
  const { t, reduced, prefs, update } = useUI();
  const { current, audio } = p;
  const layout =
    prefs.playerStyle === "stage"
      ? prefs.stageReturn || "cover"
      : prefs.playerStyle;
  const { lines, busy, error, reload } = lyricsData;
  const [active, setActive] = useState(-1),
    [manual, setManual] = useState(false),
    [fileError, setFileError] = useState("");
  const scroll = useRef(null),
    input = useRef(null);
  useEffect(() => {
    setManual(false);
    setFileError("");
  }, [current]);
  const tokens = useMemo(
    () =>
      lines.map((l, i) =>
        karaokeTokens(l, lines[i + 1]?.time || current.duration),
      ),
    [lines, current],
  );
  useEffect(() => {
    let frame,
      last = -2,
      row,
      spans,
      lastTick = -1,
      fills = [];
    const timed = !reduced && prefs.karaoke && lines.length > 0;
    const draw = () => {
      const now = audio.currentTime;
      if (document.hidden) return;
      const tick = Math.floor(now * 60);
      if (timed && !audio.paused && tick === lastTick && spans?.length) {
        frame = requestAnimationFrame(draw);
        return;
      }
      lastTick = tick;
      const i = lyricIndexAt(lines, now);
      if (i !== last) {
        last = i;
        setActive(i);
      }
      if (i >= 0 && timed) {
        const currentRow = scroll.current?.children[i];
        if (row !== currentRow || !spans?.length) {
          row = currentRow;
          spans = row?.querySelectorAll("[data-syllable]");
          fills = [];
        }
        spans?.forEach((span, k) => {
          const token = tokens[i][k];
          if (!token) return;
          const fill =
            Math.round(wordProgress(now, token.start, token.duration) * 100) +
            "%";
          if (fills[k] !== fill) {
            fills[k] = fill;
            span.style.setProperty("--fill", fill);
          }
        });
      }
      if (timed && !audio.paused) frame = requestAnimationFrame(draw);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      draw();
    };
    start();
    document.addEventListener("visibilitychange", start);
    if (!timed) audio.addEventListener("timeupdate", start);
    audio.addEventListener("playing", start);
    audio.addEventListener("seeked", start);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", start);
      audio.removeEventListener("timeupdate", start);
      audio.removeEventListener("playing", start);
      audio.removeEventListener("seeked", start);
    };
  }, [audio, lines, tokens, reduced, prefs.karaoke]);
  useEffect(() => {
    const box = scroll.current,
      row = box?.children[active];
    if (!row || manual) return;
    function center(behavior) {
      box.scrollTo({
        top: row.offsetTop - (box.clientHeight - row.offsetHeight) / 2,
        behavior,
      });
    }
    center(reduced ? "instant" : "smooth");
    // 缩放窗口、展开队列和歌词换行后，重新按可见区域定位。
    let width = box.clientWidth,
      height = box.clientHeight,
      rowHeight = row.offsetHeight;
    const observer = new ResizeObserver(() => {
      if (
        box.clientWidth === width &&
        box.clientHeight === height &&
        row.offsetHeight === rowHeight
      )
        return;
      width = box.clientWidth;
      height = box.clientHeight;
      rowHeight = row.offsetHeight;
      center("instant");
    });
    observer.observe(box);
    observer.observe(row);
    return () => observer.disconnect();
  }, [
    active,
    manual,
    lines,
    reduced,
    prefs.lyricScale,
    prefs.lineGap,
    prefs.lyricWeight,
    layout,
    fullscreen,
    prefs.translation,
  ]);
  return (
    <div
      className={"immersive style-" + layout + (exiting ? " exiting" : "")}
      style={{ "--lyric-scale": prefs.lyricScale / 100 }}
    >
      <Backdrop track={current} />
      <div className="lyric-top" data-tauri-drag-region="">
        <Icon label={t("收起", "Collapse")} onClick={close}>
          <ChevronDown />
        </Icon>
        <SlidingGroup className="layout-switch">
          {[
            ["cover", ImageIcon, t("封面模式", "Artwork")],
            ["vinyl", Disc3, t("黑胶模式", "Vinyl")],
            ["focus", AlignCenter, t("纯歌词模式", "Lyrics only")],
          ].map(([id, I, label]) => (
            <Icon
              label={label}
              key={id}
              aria-pressed={layout === id}
              onClick={() => update({ playerStyle: id })}
            >
              <I />
            </Icon>
          ))}
          <Icon label={t("舞台模式", "Stage mode")} onClick={enterStage}>
            <Orbit />
          </Icon>
          <DesignButton track={current} onOpen={onOpenDesign} />
          <Icon
            label={
              fullscreen
                ? t("退出全屏", "Exit full screen")
                : t("全屏播放", "Full screen")
            }
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize /> : <Maximize />}
          </Icon>
        </SlidingGroup>
        {!fullscreen && <WindowButtons />}
      </div>
      <div className="lyric-body">
        <div className="sleeve" key={current.id}>
          {layout === "vinyl" ? (
            <div
              className="record-disc"
              style={{ animationPlayState: p.playing ? "running" : "paused" }}
            >
              <Art track={current} />
            </div>
          ) : (
            <Art track={current} />
          )}
          <h1 title={current.title}>{current.title}</h1>
          <button
            className="sleeve-artist"
            title={current.artist}
            onClick={() => openArtist(current)}
          >
            {current.artist}
          </button>
        </div>
        <div className="lyric-content">
          {lines.length ? (
            <div
              ref={scroll}
              className="verse"
              onWheel={() => setManual(true)}
              onTouchMove={() => setManual(true)}
            >
              {lines.map((l, i) => (
                <button
                  className={i === active ? "active" : ""}
                  key={i}
                  onClick={() => {
                    if (audio.src) {
                      audio.currentTime = Math.max(0, l.time);
                      setManual(false);
                    }
                  }}
                >
                  <span>
                    {i === active &&
                    tokens[i].length &&
                    !reduced &&
                    prefs.karaoke
                      ? tokens[i].map((w, k) => (
                          <span data-syllable="" key={k}>
                            {w.text}
                          </span>
                        ))
                      : l.text}
                  </span>
                  {prefs.translation && l.translation && (
                    <small>{l.translation}</small>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="no-lyrics">
              <Mic2 />
              <p>
                {busy
                  ? t("正在读取歌词…", "Loading lyrics…")
                  : fileError ||
                    error ||
                    t("暂无同步歌词", "No synchronized lyrics")}
              </p>
              {error && (
                <button className="link" onClick={() => reload()}>
                  {t("重新加载", "Retry")}
                </button>
              )}
              <button
                className="secondary"
                onClick={() => input.current.click()}
              >
                <FilePlus2 size={17} />
                {t("导入 LRC 歌词", "Import LRC")}
              </button>
              <input
                hidden
                ref={input}
                type="file"
                accept=".lrc,.lrcx,.txt"
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  const raw = await file.text();
                  if (!parseLrc(raw).length) {
                    setFileError(
                      t("文件中没有时间标签", "No timestamps found"),
                    );
                    return;
                  }
                  await writeData("lyrics." + current.id, raw);
                  reload();
                }}
              />
            </div>
          )}
          {manual && (
            <button
              className="secondary follow"
              onClick={() => setManual(false)}
            >
              <LocateFixed size={16} />
              {t("回到当前歌词", "Follow lyrics")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function Queue({ player: p, close }) {
  const list = useRef(null);
  useEffect(() => {
    const node = list.current?.querySelector(".selected");
    if (node) node.scrollIntoView({ block: "center" });
  }, [p.current.id]);
  const { t } = useUI();
  return (
    <>
      <button
        className="scrim"
        aria-label={t("收起队列", "Hide queue")}
        onClick={close}
      />
      <aside className="drawer">
        <header>
          <h2>
            {t("播放队列", "Queue")} <small>{p.queue.length}</small>
          </h2>
          <button
            className="link push"
            onClick={() => p.changeQueue([p.current])}
          >
            {t("清空其他", "Clear others")}
          </button>
          <Icon label={t("关闭", "Close")} onClick={close}>
            <X />
          </Icon>
        </header>
        <div ref={list}>
          {p.queue.map((track) => (
            <div
              key={track.id}
              className={
                "queue-row " + (p.current.id === track.id ? "selected" : "")
              }
            >
              <button onClick={() => p.play(track, p.queue, p.radio)}>
                <Art track={track} />
                <span className="details">
                  <strong>{track.title}</strong>
                  <small>{track.artist}</small>
                </span>
              </button>
              {p.current.id !== track.id && (
                <Icon
                  label={t("移出队列", "Remove from queue")}
                  onClick={() =>
                    p.changeQueue(p.queue.filter((v) => v.id !== track.id))
                  }
                >
                  <X size={16} />
                </Icon>
              )}
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}
