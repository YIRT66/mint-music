import { RotateButton } from "./AndroidUI";
import { PlaybackQuality } from "./PlaybackQuality";
import { android } from "./androidBridge.mjs";
import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useLayoutEffect, useRef, useState, useMemo, useDeferredValue } from "react";
import { filterTracks } from "./libraryView.mjs";
import { useWindowedRows } from "./useWindowedRows";
import "./playQueue.css";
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
  Pin,
  PinOff,
  Search,
  Undo2,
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
  const [position, setPosition] = useState(0);
  const [length, setLength] = useState(0);
  const [draft, setDraft] = useState(null);
  const drag = useRef(null), tip = useRef(null);
  useLayoutEffect(() => {
    drag.current = null;
    setDraft(null);
    if (tip.current) tip.current.hidden = true;
    function time() {
      if (!drag.current) setPosition(audio.currentTime || 0);
      setLength(Number.isFinite(audio.duration) ? audio.duration : 0);
    }
    time();
    const events = ["timeupdate","seeking","seeked","durationchange","loadedmetadata","emptied"];
    events.forEach(k => audio.addEventListener(k, time));
    return () => events.forEach(k => audio.removeEventListener(k, time));
  }, [audio,current.id]);
  const max = length || current.duration || 1;
  const at = Math.min(max,Math.max(0,draft ?? position));
  function preview(e) {
    const node=tip.current;
    if (!node || !length || android) return;
    const slider=e.currentTarget, rect=slider.getBoundingClientRect();
    const ratio=Math.max(0,Math.min(1,(e.clientX-rect.left)/Math.max(1,rect.width)));
    const value=drag.current?.value ?? length*ratio;
    node.textContent=formatTime(value);
    node.style.left=(slider.offsetLeft + Math.min(rect.width-8,Math.max(8,rect.width*value/length)))+"px";
    node.hidden=false;
  }
  function seek(value) {
    if (!length) return;
    const next = Math.min(length,Math.max(0,value));
    setPosition(next);
    audio.currentTime=next;
  }
  function finish(e,cancel) {
    if (tip.current) tip.current.hidden = true;
    const pending = drag.current;
    if (!pending || (e.pointerId != null && pending.id !== e.pointerId)) return;
    drag.current = null;
    setDraft(null);
    if (!cancel && pending.value != null) seek(pending.value);
    else setPosition(audio.currentTime || 0);
  }
  return (
    <div className="timeline" data-scrub={draft!=null ? "true" : undefined}>
      <small>{formatTime(at)}</small>
      <input
        aria-label={t("播放进度", "Seek")}
        aria-valuetext={formatTime(at) + " / " + formatTime(length || current.duration || 0)}
        type="range" step=".1" min="0" max={max} value={at} disabled={!length}
        style={{ "--played": (at / max) * 100 + "%" }}
        onPointerDown={e=>{
          if (e.button !== 0 || !e.isPrimary) return;
          drag.current = {id:e.pointerId,value:null};
          e.currentTarget.setPointerCapture?.(e.pointerId);
          preview(e);
        }}
        onPointerMove={preview}
        onPointerLeave={()=>{if(!drag.current && tip.current) tip.current.hidden=true;}}
        onPointerUp={e=>finish(e,false)}
        onPointerCancel={e=>finish(e,true)}
        onLostPointerCapture={e=>finish(e,true)}
        onBlur={e=>finish(e,true)}
        onKeyDown={e=>{
          if(e.key==="Escape" && drag.current){e.preventDefault();e.stopPropagation();finish(e,true);}
        }}
        onChange={e=>{
          const next=+e.currentTarget.value;
          if (!drag.current) {seek(next);return;}
          drag.current.value=next;
          if (tip.current) tip.current.textContent=formatTime(next);
          setDraft(next);
        }}
      />
      <small>{formatTime(length || current.duration || 0)}</small>
      {!android && <output hidden aria-hidden="true" className="seek-time" ref={tip}/>}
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
        <PlaybackQuality player={p} />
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
        <Icon label={lyrics ? t("收起播放器", "Collapse player") : t("展开播放器", "Expand player")} onClick={showLyrics}>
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
  const manualTimer = useRef(null);
  useEffect(() => () => clearTimeout(manualTimer.current),[current.id]);
  function browseLyrics() {
    setManual(true);
    clearTimeout(manualTimer.current);
    manualTimer.current = setTimeout(()=>setManual(false),5200);
  }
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
      const rowChanged = i !== last;
      if (rowChanged) {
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
      // 暂停拖动时新行要等 React 挂载字词后再刷新一次。
      if (timed && (!audio.paused || (rowChanged && i >= 0))) frame = requestAnimationFrame(draw);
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
      data-playing={p.playing ? "yes" : "no"}
      style={{ "--lyric-scale": prefs.lyricScale / 100 }}
    >
      <Backdrop track={current} />
      <div className="lyric-top" data-tauri-drag-region="">
        <Icon label={t("收起", "Collapse")} onClick={close}>
          <ChevronDown />
        </Icon>
        <SlidingGroup className="layout-switch" aria-label={t("播放样式","Player layout")}>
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
              {fullscreen && !android && <span>{id==="cover"?t("封面","Artwork"):id==="vinyl"?t("黑胶","Vinyl"):t("歌词","Lyrics")}</span>}
            </Icon>
          ))}
          <Icon label={t("舞台模式", "Stage mode")} onClick={enterStage}>
            <Orbit />
            {fullscreen && !android && <span>{t("舞台","Stage")}</span>}
          </Icon>
        </SlidingGroup>
        <div className="lyric-tools">
          <DesignButton track={current} onOpen={onOpenDesign} />
          {fullscreen && !android && (
            <Icon aria-pressed={!prefs.autoHidePlayer} label={prefs.autoHidePlayer ? t("固定播放控件","Pin controls") : t("自动隐藏控件","Auto-hide controls")} onClick={()=>update({autoHidePlayer:!prefs.autoHidePlayer})}>
              {prefs.autoHidePlayer ? <Pin /> : <PinOff />}
            </Icon>
          )}
          <RotateButton />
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
        </div>
        {!fullscreen && <WindowButtons />}
      </div>
      <div className="lyric-body" key={"now:" + current.id}>
        <div className="sleeve">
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
              onWheel={browseLyrics}
              onTouchMove={browseLyrics}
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
  const { t } = useUI();
  const [query,setQuery] = useState("");
  const [undo,setUndo] = useState(null);
  const [locate,setLocate] = useState(0);
  const input = useRef(null);
  const deferred = useDeferredValue(query);
  const rows = useMemo(() => filterTracks(p.queue,deferred), [p.queue,deferred]);
  const index = useMemo(() => rows.findIndex(track => track.id === p.current.id),[rows,p.current.id]);
  const {ref,start,end,before,after,center} = useWindowedRows(rows.length,true);
  const last = useRef({});

  useLayoutEffect(() => {
    const previous = last.current;
    if (query !== deferred) return;
    if (!deferred && (previous.id !== p.current.id || previous.locate !== locate || previous.query))
      center(index);
    else if (previous.query !== deferred && ref.current) ref.current.scrollTop = 0;
    last.current = {id:p.current.id,locate,query:deferred};
  }, [locate,p.current.id,deferred,query,center,index,ref]);

  useEffect(() => {
    if (!undo) return;
    if (p.queue !== undo.after) {
      setUndo(null);
      return;
    }
    const timer = setTimeout(()=>setUndo(null),6500);
    return () => clearTimeout(timer);
  },[undo,p.queue]);

  function change(after) {
    setUndo({before:p.queue,after});
    p.changeQueue(after);
  }
  function goCurrent() {
    setQuery("");
    setLocate(n=>n+1);
  }

  return (
    <>
      <button className="scrim" aria-label={t("收起队列", "Hide queue")} onClick={close} />
      <aside className="drawer music-queue" aria-label={t("播放队列","Play queue")}>
        <header>
          <h2>{t("播放队列", "Queue")} <small>{deferred ? rows.length + " / " : ""}{p.queue.length}</small></h2>
          {undo && p.queue === undo.after ?
            <button className="link push" onClick={()=>{p.changeQueue(undo.before);setUndo(null);}}><Undo2 size={15}/>{t("撤销", "Undo")}</button> :
            <button className="link push" disabled={p.queue.length<2 || !p.current.id}
              onClick={()=>change([p.current])}>{t("清空其他", "Clear others")}</button>}
          <Icon label={t("关闭", "Close")} onClick={close}><X /></Icon>
        </header>
        <section className="queue-tools">
          <label className="library-find">
            <Search size={16}/>
            <input ref={input} value={query} maxLength={160} placeholder={t("搜索播放队列","Search queue")}
              aria-label={t("搜索播放队列","Search queue")} onChange={e=>setQuery(e.target.value)}
              onKeyDown={e=>{
                if(e.nativeEvent.isComposing || e.key!=="Escape")return;
                e.preventDefault(); e.stopPropagation();
                if(query)setQuery("");else close();
              }}/>
            {query && <Icon label={t("清除搜索","Clear search")} onClick={()=>{setQuery("");input.current?.focus();}}><X size={15}/></Icon>}
          </label>
          <Icon label={t("定位当前歌曲","Locate current track")} disabled={!p.current.id} onClick={goCurrent}><LocateFixed size={18}/></Icon>
        </section>
        <div className="queue-scroll" ref={ref} role="list">
          {before>0 && <div aria-hidden="true" style={{height:before}}/>}
          {rows.slice(start,end).map((track,i)=>{
            const active = p.current.id === track.id;
            return <div key={track.id} role="listitem" aria-posinset={start+i+1} aria-setsize={rows.length}
              className={"queue-row " + (active ? "selected" : "")}>
              <button aria-current={active?"true":undefined} title={track.title}
                onClick={()=>active ? p.toggle() : p.play(track,p.queue,p.radio)}>
                <Art track={track} />
                <span className="details"><strong>{track.title}</strong><small>{track.artist}</small></span>
                {active && <span className="queue-now" data-playing={p.playing} aria-label={p.playing?t("正在播放","Playing"):t("已暂停","Paused")}><i/><i/><i/></span>}
              </button>
              {!active && <Icon label={t("移出队列", "Remove from queue")}
                onClick={()=>change(p.queue.filter(v=>v.id!==track.id))}><X size={16}/></Icon>}
            </div>;
          })}
          {after>0 && <div aria-hidden="true" style={{height:after}}/>}
          {!rows.length && <p className="queue-empty" role="status">{query?t("队列中没有匹配的歌曲","No matches in this queue"):t("播放队列为空","Your queue is empty")}</p>}
        </div>
      </aside>
    </>
  );
}
