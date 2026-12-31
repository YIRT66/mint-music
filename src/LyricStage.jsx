import { RotateButton } from "./AndroidUI";
import { PlaybackQuality } from "./PlaybackQuality";
import { SlidingGroup } from "./SlidingGroup";
import { matches } from "./shortcuts.mjs";
import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import {
  ChevronDown,
  Grid2X2,
  Clapperboard,
  GalleryHorizontalEnd,
  Scan,
  WandSparkles,
  Sun,
  ArrowUpRight,
  Sunrise,
  Orbit,
  Maximize,
  Minimize,
  Heart,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  LoaderCircle,
  ListMusic,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Captions,
  X,
  FilePlus2,
  Repeat,
  Repeat1,
  Shuffle,
  PanelsTopLeft,
  MonitorPlay,
  Waves,
  Sparkles,
  Layers,
  Pin,
  PinOff,
  RotateCw,
} from "lucide-react";
import { useUI, Icon, WindowButtons, Art } from "./ui";
import { Timeline } from "./Playback";
import { Backdrop } from "./PlayerDesign";
import { CoverWall } from "./CoverWall";
import { posterFor, returnCover, snapshotArt } from "./coverFlight";
import { Sky } from "./StageSky";
import { useDirection } from "./StageDirector";
import { StageSettings } from "./StageSettings";
import { FoliaStage, useFoliaSong } from "./FoliaStage";
import { foliaMode, foliaModes } from "./foliaBridge.mjs";
import { MotionPrint } from "./MotionPrint";
import { printModes } from "./stageProgram.mjs";
import {
  formatTime,
  lyricIndexAt,
  karaokeTokens,
  wordProgress,
  parseLrc,
} from "./lyrics.mjs";
import { writeData } from "./platform";

const scenes = [
  ["auto", "自动分镜", "Auto cuts", Clapperboard],
  ["lumen", "绘光", "Prism", Sparkles],
  ["letterpress", "商籁", "Letterpress", WandSparkles],
  ["festival", "花火", "Fireworks", Sun],
  ["cutout", "凝彩", "Cutout", Scan],
  ["coast", "潮汐灯塔", "Lighthouse", Waves],
  ["snow", "雪夜极光", "Northern lights", Sparkles],
  ["rail", "黄昏列车", "Sunset train", Sunrise],
  ["eclipse", "日蚀", "Eclipse", Orbit],
  ["gallery", "光影相册", "Contact sheets", Layers],
  ["tunnel", "光隧", "Tunnel", Orbit],
  ["ripple", "声潮", "Sound tide", Waves],
  ["prismfield", "折光", "Refraction", Scan],
  ["kinetic", "追字", "Kinetic", Scan],
  ["clockwork", "时轮", "Clockwork", Orbit],
  ["noir", "留白", "Nocturne", Layers],
  ["silk", "云纱", "Silk", Waves],
  ["mesh", "浮域", "Drift field", Scan],
  ["beam", "光幕", "Beams", Sunrise],
  ["orbit", "星盘", "Orrery", Orbit],
  ["drift", "浮光", "Drift", Waves],
  ["scatter", "星落", "Stardust", Sparkles],
  ["echo", "回声", "Echo", Layers],
];
const palettes = [
  ["midnight", "夜航", "Midnight", "#81bff2"],
  ["pine", "松影", "Forest", "#7ed9b5"],
  ["wine", "暮色", "Dusk", "#f7a889"],
  ["custom", "播放背景", "Player background", null],
];

function useStageTime(root, player, lines, scene) {
  const { prefs, reduced } = useUI();
  const { audio, current } = player;
  const [active, setActive] = useState(-1);
  const redrawStage = useRef(null);
  const tokens = useMemo(
    () =>
      lines.map((l, i) =>
        karaokeTokens(l, lines[i + 1]?.time || current.duration),
      ),
    [lines, current.duration],
  );
  useLayoutEffect(() => {
    const panel = root.current;
    const print = scene === "auto" || printModes.includes(scene);
    const beams = Array.from(panel.querySelectorAll(".mw-beams i"));
    const hand = scene === "orbit" ? panel.querySelector(".ast-hand") : null;
    const moon = scene === "orbit" ? panel.querySelector(".ast-satellite") : null;
    let raf = 0,
      last = -2,
      lastTime = -1,
      els = [],
      hot = -1,
      fill = -1;
    const draw = () => {
      cancelAnimationFrame(raf);
      if (document.hidden) return;
      const now = audio.currentTime || 0;
      if (
        !reduced &&
        !audio.paused &&
        scene !== "wall" &&
        !print &&
        (scene === "orbit" || beams.length || (prefs.karaoke && lines.length))
      )
        raf = requestAnimationFrame(draw);
      if (now === lastTime && (els.length || scene === "wall" || print)) return;
      lastTime = now;
      if (!reduced && beams.length)
        beams.forEach((beam, i) => {
          beam.style.transform =
            "rotate(" +
            Math.sin(now * (0.32 + i * 0.044) + i * 2.1) * 22 +
            "deg)";
        });
      const row = lyricIndexAt(lines, now);
      if (row !== last) {
        last = row;
        setActive(row);
        els = [];
        hot = -1;
      }
      if (scene === "orbit") {
        if (hand) hand.style.transform = "rotate(" + (now * 6 + 35) + "deg)";
        if (moon)
          moon.style.transform =
            "rotate(" +
            ((now * 360) / (audio.duration || current.duration || 200) + 69) +
            "deg)";
      }
      if (
        scene === "wall" ||
        print ||
        row < 0 ||
        !prefs.karaoke ||
        reduced ||
        !tokens[row]?.length
      )
        return;
      if (!els.length)
        els = Array.from(
          panel.querySelectorAll('[data-stage-line="' + row + '"] [data-note]'),
        );
      if (!els.length) return;
      const words = tokens[row];
      let k = hot >= 0 && now >= words[hot]?.start ? hot : 0;
      while (k < words.length - 1 && now >= words[k + 1].start) k++;
      if (hot !== k) {
        hot = k;
        fill = -1;
        els.forEach((el, i) => {
          el.classList.toggle("sung", i < k);
          el.classList.toggle("lit", i === k);
        });
      }
      const word = words[k];
      const progress = Math.round(wordProgress(now, word.start, word.duration) * 100);
      if (fill !== progress) {
        fill = progress;
        els[k]?.style.setProperty("--inked", progress + "%");
      }
    };
    const events = [
      "timeupdate",
      "playing",
      "pause",
      "seeked",
      "loadedmetadata",
      "seeking",
    ];
    const refresh = () => {
      lastTime = -1;
      draw();
    };
    redrawStage.current = refresh;
    events.forEach((e) => audio.addEventListener(e, refresh));
    document.addEventListener("visibilitychange", refresh);
    draw();
    return () => {
      cancelAnimationFrame(raf);
      redrawStage.current = null;
      events.forEach((e) => audio.removeEventListener(e, refresh));
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [
    audio,
    lines,
    tokens,
    scene,
    reduced,
    prefs.karaoke,
    current.id,
    current.duration,
    root,
  ]);
  // 暂停状态下没有下一帧，等新歌词节点提交后对齐到拖动位置。
  useLayoutEffect(() => {
    if (audio.paused) redrawStage.current?.();
  }, [active, audio]);
  return { active, tokens };
}

function Words({ line, words, index, scene }) {
  const { prefs, reduced } = useUI();
  const n = Array.from(line.text).length;
  const block = useRef(null);
  // 按实际排版测量，长句和大字号都保留在安全区域内。
  useLayoutEffect(() => {
    const el = block.current,
      field = el.closest(".ast-field, .mw-portrait");
    if (!field) return;
    const fit = () => {
      el.style.removeProperty("zoom");
      const limit =
        field.clientHeight * (scene === "single" ? 0.18 : n > 18 ? 0.66 : 0.82);
      if (el.offsetHeight > limit)
        el.style.zoom = String(Math.sqrt(limit / el.offsetHeight) * 0.92);
      if (el.offsetHeight * Number(el.style.zoom || 1) > limit)
        el.style.zoom = String(limit / el.offsetHeight);
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(field);
    return () => resize.disconnect();
  }, [
    n,
    prefs.lyricScale,
    prefs.translation,
    line.text,
    line.translation,
    scene,
    prefs.karaoke,
    reduced,
  ]);
  const scattered = scene === "scatter" && n <= 18;
  const size =
    n > 65 ? 0.45 : n > 36 ? 0.59 : n > 22 ? 0.74 : n > 14 ? 0.86 : 1;
  return (
    <div
      className="ast-words"
      ref={block}
      data-long={n > 18 ? "" : undefined}
      data-stage-line={index}
      style={{ "--fit": size }}
    >
      <div className="ast-line" aria-label={line.text}>
        {words?.length && !reduced && prefs.karaoke
          ? words.map((w, i) => {
              const wave =
                scene === "drift"
                  ? Math.sin(i * 0.7) * 0.22
                  : scattered
                    ? Math.sin(i * 4.4 + index) * 0.71
                    : 0;
              return (
                <span
                  key={i}
                  data-note=""
                  aria-hidden="true"
                  style={{
                    "--lift": wave + "em",
                    "--twist":
                      (scattered
                        ? Math.sin(i * 13.4 + index) * 12
                        : scene === "drift"
                          ? Math.cos(i * 0.7) * 5
                          : 0) + "deg",
                    "--wait": Math.min(i * 22, 280) + "ms",
                  }}
                >
                  {w.text}
                </span>
              );
            })
          : line.text}
      </div>
      {prefs.translation && line.translation && (
        <div className="ast-translation">{line.translation}</div>
      )}
    </div>
  );
}

function Transcript({ lines, active, seek, busy, error, reload, current }) {
  const { t } = useUI(),
    input = useRef(null),
    list = useRef(null);
  const [issue, setIssue] = useState("");
  useLayoutEffect(() => {
    list.current?.querySelector(".here")?.scrollIntoView({ block: "center" });
  }, [lines]);
  async function readFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const raw = await file.text();
      if (!parseLrc(raw).length) {
        setIssue(t("歌词缺少时间标签", "No timestamps found"));
        return;
      }
      await writeData("lyrics." + current.id, raw);
      setIssue("");
      reload();
    } catch {
      setIssue(t("无法读取歌词文件", "Could not read the lyric file"));
    }
  }
  return (
    <>
      <div className="ast-script" ref={list}>
        {lines.length ? (
          lines.map((line, i) => (
            <button
              key={i}
              className={i === active ? "here" : ""}
              onClick={() => seek(line.time)}
            >
              <time>{formatTime(line.time)}</time>
              <span>{line.text}</span>
            </button>
          ))
        ) : (
          <p>
            {busy
              ? t("正在读取歌词…", "Loading lyrics…")
              : error || t("暂无同步歌词", "No synchronized lyrics")}
          </p>
        )}
      </div>
      {issue && <p role="alert">{issue}</p>}
      <div className="ast-import">
        <button disabled={!current.id} onClick={() => input.current.click()}>
          <FilePlus2 size={17} />
          {t("导入 LRC 歌词", "Import LRC")}
        </button>
        <input
          hidden
          type="file"
          accept=".lrc,.lrcx,.txt"
          ref={input}
          onChange={readFile}
        />
        <Icon label={t("重新加载", "Retry")} onClick={reload}>
          <RotateCw />
        </Icon>
      </div>
    </>
  );
}
function Portrait({
  player: p,
  selectPoster,
  children,
  openArtist,
  go,
  lines,
  active,
  seek,
}) {
  const { t } = useUI();
  const { current, queue } = p;
  const position = Math.max(
    0,
    queue.findIndex((song) => song.id === current.id),
  );
  const nearby = useMemo(() => {
    const out = [[], []],
      used = new Set([current.id]);
    for (let step = 1; step <= Math.min(6, queue.length); step++) {
      for (const side of [1, 0]) {
        const i =
          (position + (side ? step : -step) + queue.length) % queue.length;
        const song = queue[i];
        if (out[side].length < 3 && !used.has(song.id)) {
          used.add(song.id);
          out[side].push([song, i]);
        }
      }
    }
    return out;
  }, [position, queue, current.id]);
  return (
    <div className="mw-portrait" key={current.id}>
      <div className="mw-halo">
        <Art track={current} />
      </div>
      {nearby.map((items, side) => (
        <div key={side} className={"record-wing wing-" + side}>
          {items.map(([song, i]) => (
            <button
              key={song.id}
              title={song.title}
              onClick={(e) => selectPoster(song, e.currentTarget)}
            >
              <Art track={song} />
              <span>{String(i + 1).padStart(2, "0")}</span>
              <strong>{song.title}</strong>
            </button>
          ))}
        </div>
      ))}
      <div className="mw-photo">
        <Art track={current} />
        <button
          className="mw-return"
          aria-label={t("返回封面墙", "Return to wall")}
          onClick={() => go("wall")}
        />
        <div className="mw-copy">
          <div className="mw-track-mark">
            <span>{String(position + 1).padStart(2, "0")}</span>
            <i />
            {String(queue.length || 1).padStart(2, "0")}
            <button
              className="mw-to-pv"
              onClick={() => go("pv")}
              aria-label={t("进入 PV", "Play PV")}
            >
              <Clapperboard size={16} />
              PV
              <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="record-lines">
            {children}
            {children && lines[active + 1] && (
              <button
                className="record-next"
                onClick={() => seek(lines[active + 1].time)}
              >
                {lines[active + 1].text}
              </button>
            )}
          </div>
          <div className="record-credit">
            <h1
              style={{
                "--headline":
                  Array.from(current.title).length > 20
                    ? 0.48
                    : Array.from(current.title).length > 10
                      ? 0.7
                      : 1,
              }}
            >
              {current.title}
            </h1>
            <button onClick={openArtist} disabled={!current.artist}>
              {current.artist}
            </button>
            {current.album && current.album !== current.title && (
              <p>{current.album}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LyricStage({
  initialView,
  returnFromStage,
  collection,
  player: p,
  lyricsData,
  close,
  exiting,
  liked,
  like,
  queue,
  showQueue,
  openArtist,
  fullscreen,
  toggleFullscreen,
  watchVideo,
}) {
  const { prefs, update, t, reduced } = useUI();
  const { current, audio, playing, busy } = p;
  const root = useRef(null),
    idle = useRef(null),
    lastVolume = useRef(0.55);
  const [panel, setPanel] = useState(""),
    [hidden, hide] = useState(false);
  const [view, setView] = useState(initialView || "wall");
  const [visited, setVisited] = useState(view === "wall");
  const origin = useRef(null);
  const wallTile = useRef(null),
    returning = useRef(null);
  function go(next, from, tile) {
    if (next === view) return;
    if (view === "wall")
      wallTile.current = tile || posterFor(root.current, current.id);
    if (next === "wall" && view === "single" && !reduced)
      returning.current = snapshotArt(root.current.querySelector(".mw-photo"));
    if (!reduced && next === "single" && !from)
      from = [...root.current.querySelectorAll(".mw-poster.now,.print-art")]
        .map((node) => node.getBoundingClientRect())
        .find(
          (rect) =>
            rect.width > 0 &&
            rect.right > 0 &&
            rect.left < innerWidth &&
            rect.bottom > 0 &&
            rect.top < innerHeight,
        );
    if (
      from &&
      (from.right < 0 ||
        from.bottom < 0 ||
        from.left > innerWidth ||
        from.top > innerHeight)
    )
      from = null;
    origin.current = next === "single" && !reduced ? from : null;
    setPanel("");
    if (next === "wall") setVisited(true);
    setView(next);
    wake();
  }
  function selectPoster(song, button) {
    if (!reduced) origin.current = button.getBoundingClientRect();
    p.play(song, p.queue, p.radio);
  }
  const selected = scenes.find((s) => s[0] === prefs.stageScene) || scenes[0];
  const { lines } = lyricsData;
  const [foliaError, setFoliaError] = useState(false);
  const useOriginal =
    __FOLIA_AVAILABLE__ && prefs.stageEngine === "folia" && !foliaError;
  const rows = useFoliaSong(lines, current, useOriginal && view === "pv");
  const folia = useOriginal
    ? foliaMode(prefs.foliaMode, rows.length > 0)
    : null;
  const direction = useDirection(current, lines, view === "pv" && !folia);
  const automatic = view === "pv" && (!!folia || selected[0] === "auto");
  const scene = view === "pv" ? (folia ? "auto" : selected[0]) : view;
  const print = automatic || printModes.includes(scene);
  const { active, tokens } = useStageTime(root, p, lines, scene);
  useLayoutEffect(() => {
    if (view === "wall" && returning.current) {
      const image = returning.current;
      returning.current = null;
      return returnCover(
        root.current,
        image,
        posterFor(root.current, current.id, wallTile.current),
      );
    }
    const from = origin.current,
      photo = root.current.querySelector(".mw-photo");
    if (!from || !photo || view !== "single" || !from.width) return;
    origin.current = null;
    photo.style.animation = "none";
    photo.getAnimations().forEach((animation) => animation.cancel());
    const to = photo.getBoundingClientRect();
    const dx = from.x + from.width / 2 - to.x - to.width / 2;
    const dy = from.y + from.height / 2 - to.y - to.height / 2;
    photo.animate(
      [
        {
          transform:
            "translate(" +
            dx +
            "px," +
            dy +
            "px) scale(" +
            Math.min(from.width, from.height) / to.width +
            ")",
          borderRadius: 0,
        },
        { transform: "none", borderRadius: "0" },
      ],
      { duration: 640, easing: "cubic-bezier(.17,.77,.18,1)" },
    );
  }, [view, current.id]);
  const line = lines[active];
  const controls =
    view === "wall" || panel || queue || !playing || !prefs.stageHide;
  const Mode =
    prefs.mode === "one"
      ? Repeat1
      : prefs.mode === "shuffle"
        ? Shuffle
        : Repeat;
  function wake() {
    hide(false);
    clearTimeout(idle.current);
    if (!controls) idle.current = setTimeout(() => hide(true), 3600);
  }
  useEffect(() => {
    wake();
    return () => clearTimeout(idle.current);
  }, [controls, current.id, view, fullscreen]);
  useEffect(() => {
    function key(e) {
      if (
        e.defaultPrevented ||
        e.target.closest?.(".picker-menu, .playback-quality") ||
        e.isComposing ||
        document.documentElement.hasAttribute("data-binding")
      )
        return;
      if (
        e
          .composedPath()
          .some((el) =>
            el?.matches?.("input,textarea,select,[contenteditable=true]"),
          ) &&
        !matches(e, prefs, "back")
      )
        return;
      if (
        matches(e, prefs, "back") &&
        !panel &&
        !queue &&
        !fullscreen &&
        view !== "wall" &&
        visited
      ) {
        e.preventDefault();
        e.stopPropagation();
        go("wall");
        return;
      }
      if (
        matches(e, prefs, "back") &&
        !panel &&
        e.target.closest("input") &&
        view !== "wall"
      ) {
        e.target.blur();
        e.preventDefault();
        if (fullscreen) toggleFullscreen();
        else close();
        return;
      }
      if (matches(e, prefs, "back") && panel) {
        e.preventDefault();
        e.stopPropagation();
        setPanel("");
        return;
      }
      if (e.metaKey || e.target.closest("input,textarea,select")) return;
      if (
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        ![
          "prev",
          "next",
          "toggle",
          "faster",
          "slower",
          "normal",
          "full",
          "wall",
          "pv",
          "back",
          "search",
        ].some((id) => matches(e, prefs, id)) &&
        view === "single" &&
        !panel &&
        !queue &&
        (e.key === "ArrowLeft" || e.key === "ArrowRight")
      ) {
        e.preventDefault();
        e.stopPropagation();
        wake();
        p.skip(e.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (matches(e, prefs, "wall") && !e.repeat) {
        e.preventDefault();
        go(view === "wall" ? "single" : "wall");
        return;
      }
      if (matches(e, prefs, "pv") && !e.repeat) {
        wake();
        if (view !== "pv") {
          go("pv");
          e.preventDefault();
          return;
        }
        e.preventDefault();
        if (folia) {
          update({
            foliaMode:
              foliaModes[
                (foliaModes.indexOf(folia) + 1) % foliaModes.length
              ][0],
          });
          return;
        }
        update({
          stageScene: scenes[(scenes.indexOf(selected) + 1) % scenes.length][0],
        });
      }
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [
    prefs.shortcuts,
    panel,
    folia,
    selected,
    update,
    fullscreen,
    close,
    toggleFullscreen,
    view,
    visited,
    queue,
    controls,
    p,
  ]);
  function seek(time) {
    if (audio.src || audio.duration) {
      audio.currentTime = Math.max(0, time);
      setPanel("");
    }
  }
  function switchPanel(which) {
    setPanel(panel === which ? "" : which);
  }
  const currentText = line || {
    text: current.title,
    translation: current.artist,
  };
  const neighbors =
    scene === "orbit" ? [-2, -1, 1, 2] : scene === "echo" ? [1] : [];
  const fallback = scene === "orbit" && !line;
  return (
    <section
      ref={root}
      className={
        "immersive lyric-stage" +
        (exiting ? " exiting" : "") +
        (hidden && !controls ? " stage-quiet" : "") +
        (playing && !reduced ? " in-motion" : "")
      }
      data-scene={scene}
      data-view={view}
      data-auto={automatic}
      data-print={print}
      data-panel={panel}
      data-palette={prefs.stagePalette}
      style={{ "--type-scale": prefs.lyricScale / 100 }}
      aria-label={t("歌词舞台", "Lyric stage")}
      onPointerMove={wake}
      onPointerDown={wake}
      onFocusCapture={wake}
      onKeyDown={wake}
    >
      {!(folia && view === "pv") && prefs.stagePalette === "custom" && (
        <Backdrop track={current} />
      )}
      {visited && (
        <CoverWall
          player={p}
          collection={collection}
          go={go}
          visible={view === "wall"}
          blocked={!!panel || queue}
        />
      )}
      {view === "pv" && folia && (
        <FoliaStage
          player={p}
          rows={rows}
          mode={folia[0]}
          failed={setFoliaError}
        />
      )}
      {print && !folia && (
        <MotionPrint
          player={p}
          lines={lines}
          mode={scene}
          settingsOpen={panel === "scene"}
          plan={
            prefs.stageDirector === "cloud" ? direction.cloud : direction.plan
          }
          showLyrics={() => switchPanel("lyrics")}
        />
      )}
      {view === "pv" && !print && (
        <Sky scene={scene} particles={prefs.stageParticles} />
      )}
      {view === "pv" && scene === "beam" && (
        <div className="mw-beams" key={current.id} aria-hidden="true">
          <Art track={current} />
          <i />
          <i />
          <i />
        </div>
      )}
      {view === "single" && (
        <Portrait
          selectPoster={selectPoster}
          player={p}
          {...{ lines, active, seek, openArtist, go }}
        >
          {line && (
            <div className="mw-caption" key={active}>
              <Words
                line={line}
                words={tokens[active]}
                scene={scene}
                index={active}
              />
            </div>
          )}
        </Portrait>
      )}
      <header className="ast-top" data-tauri-drag-region="">
        <Icon label={t("收起", "Collapse")} onClick={close}>
          <ChevronDown />
        </Icon>
        <SlidingGroup className="mw-navigation">
          {[
            ["wall", "封面墙", "Wall", Grid2X2],
            ["single", "单曲", "Track", GalleryHorizontalEnd],
            ["pv", "PV", "PV", Clapperboard],
          ].map(([key, zh, en, I]) => (
            <button
              key={key}
              onClick={() => go(key)}
              aria-pressed={view === key}
            >
              <I size={15} />
              {t(zh, en)}
            </button>
          ))}
        </SlidingGroup>
        {view === "pv" && (
          <button
            className="ast-selector"
            onClick={() => switchPanel("scene")}
            aria-expanded={panel === "scene"}
          >
            <Orbit size={18} />
            {t("舞台", "Stage")}
            <b>/</b>
            {folia
              ? "Folia · " + t(folia[1], folia[2])
              : t(selected[1], selected[2])}
            <ChevronDown size={14} />
          </button>
        )}
        <span data-tauri-drag-region="" />
        <RotateButton />
        {watchVideo && (
          <Icon label={t("返回视频", "Return to video")} onClick={watchVideo}>
            <MonitorPlay />
          </Icon>
        )}
        <Icon
          label={t("返回常规播放器", "Standard player")}
          onClick={returnFromStage}
        >
          <PanelsTopLeft />
        </Icon>
        <Icon
          label={t("歌词列表", "Lyrics list")}
          aria-pressed={panel === "lyrics"}
          onClick={() => switchPanel("lyrics")}
        >
          <Captions />
        </Icon>
        <Icon
          label={t("舞台设置", "Stage settings")}
          aria-pressed={panel === "scene"}
          onClick={() => switchPanel("scene")}
        >
          <SlidersHorizontal />
        </Icon>
        <Icon
          label={
            prefs.stageHide
              ? t("固定控件", "Pin controls")
              : t("自动隐藏控件", "Auto-hide controls")
          }
          onClick={() => update({ stageHide: !prefs.stageHide })}
        >
          {prefs.stageHide ? <Pin /> : <PinOff />}
        </Icon>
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
        {!fullscreen && <WindowButtons />}
      </header>
      {view === "pv" && !print && (
        <div
          className="ast-field"
          key={scene + current.id}
          onDoubleClick={(e) => {
            if (!e.target.closest("button")) toggleFullscreen();
          }}
        >
          <div className="ast-type">
            {fallback && (
              <div className="ast-kicker">
                <span className="ast-title-bars" aria-hidden="true">
                  <b />
                  <b />
                  <b />
                  <b />
                  <b />
                </span>
                {lines.length
                  ? t("前奏", "INTRO")
                  : t("正在聆听", "NOW PLAYING")}
              </div>
            )}
            {neighbors.map((n) => {
              const l = lines[active + n];
              if (!l || (active < 0 && n < 0)) return null;
              return (
                <button
                  key={active + n + "-next"}
                  className={"ast-side pos" + n}
                  onClick={() => seek(l.time)}
                >
                  {l.text}
                </button>
              );
            })}
            <Words
              key={current.id + ":" + active + ":" + scene}
              line={currentText}
              words={tokens[active]}
              index={active}
              scene={scene}
            />
          </div>
        </div>
      )}
      <div className="ast-controls">
        <div className="ast-dock">
          <Icon
            className="ast-play"
            label={playing ? t("暂停", "Pause") : t("播放", "Play")}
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
          </Icon>
          <Icon label={t("上一首", "Previous")} onClick={() => p.skip(-1)}>
            <SkipBack />
          </Icon>
          <Icon label={t("下一首", "Next")} onClick={() => p.skip(1)}>
            <SkipForward />
          </Icon>
          <div className="ast-info">
            <div>
              <button onClick={() => switchPanel("lyrics")}>
                {current.title}
              </button>
              <button disabled={!current.artist} onClick={openArtist}>
                {current.artist}
              </button>
            </div>
            <Timeline audio={audio} current={current} />
          </div>
          <Icon
            label={liked ? t("取消喜欢", "Unlike") : t("喜欢", "Like")}
            className={liked ? "ast-love" : ""}
            onClick={like}
          >
            <Heart />
          </Icon>
          <Icon
            label={
              prefs.mode === "one"
                ? t("单曲循环", "Repeat one")
                : prefs.mode === "shuffle"
                  ? t("随机播放", "Shuffle")
                  : t("列表循环", "Repeat all")
            }
            onClick={() =>
              update({
                mode: { list: "shuffle", shuffle: "one", one: "list" }[
                  prefs.mode
                ],
              })
            }
          >
            <Mode />
          </Icon>
          <PlaybackQuality player={p} />
          <div className="ast-volume">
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
              type="range"
              value={prefs.volume}
              min="0"
              max="1"
              step=".01"
              onChange={(e) => update({ volume: +e.target.value })}
              style={{ "--played": prefs.volume * 100 + "%" }}
              aria-label={t("调节音量", "Volume slider")}
            />
          </div>
          <Icon
            label={t("播放队列", "Queue")}
            onClick={() => {
              setPanel("");
              showQueue();
            }}
          >
            <ListMusic />
          </Icon>
        </div>
      </div>
      {panel && (
        <>
          <button
            className="ast-scrim"
            onClick={() => setPanel("")}
            aria-label={t("收起面板", "Dismiss")}
          />
          <aside
            className={
              panel === "scene" ? "ast-panel pv-settings" : "ast-panel"
            }
            key={panel}
          >
            <header>
              <strong>
                {panel === "scene"
                  ? t("舞台设置", "Stage settings")
                  : t("歌词列表", "Lyrics list")}
              </strong>
              <Icon
                label={t("关闭面板", "Close panel")}
                onClick={() => setPanel("")}
              >
                <X />
              </Icon>
            </header>
            {panel === "lyrics" ? (
              <Transcript
                {...lyricsData}
                current={current}
                key={current.id}
                active={active}
                seek={seek}
              />
            ) : (
              <StageSettings
                {...{
                  scenes,
                  palettes,
                  current,
                  direction,
                  lines,
                  selected,
                  folia,
                  foliaError,
                }}
                retry={setFoliaError}
                choose={(patch) => {
                  setView("pv");
                  update(patch);
                }}
              />
            )}
          </aside>
        </>
      )}
    </section>
  );
}
