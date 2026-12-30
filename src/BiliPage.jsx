import { BiliFavorites } from "./BiliFavorites";
import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useState, useRef, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Play,
  Pause,
  Heart,
  Headphones,
  Maximize,
  Minimize,
  ArrowUpRight,
  RefreshCw,
  MonitorPlay,
  LoaderCircle,
  Globe,
  ChevronDown,
  PictureInPicture2,
  ListPlus,
  ListMusic,
  ListEnd,
  ArrowLeft,
  House,
  X,
} from "lucide-react";
import { useUI, Icon, Art, WindowButtons } from "./ui";
import { Picker } from "./Picker";
import { desktop } from "./platform";
import { asTrack, biliRequest, parseBili, siteUrl, isBili } from "./bili.mjs";
import { formatTime } from "./lyrics.mjs";
import { unique } from "./core.mjs";
import { Backdrop, DesignButton } from "./PlayerDesign";

const videoLength = (seconds) =>
  seconds >= 3600
    ? Math.floor(seconds / 3600) + ":" + formatTime(seconds % 3600)
    : formatTime(seconds);

// “只听”会释放视频元素。回到画面时优先沿用刚才已经解码成功的线路。
const workingPicture = new WeakMap();
const qualityName = (v) =>
  ({
    127: "8K",
    126: "杜比视界",
    125: "HDR",
    120: "4K",
    116: "1080P 60",
    112: "1080P+",
    80: "1080P",
    74: "720P 60",
    64: "720P",
    32: "480P",
    16: "360P",
  })[v?.id] || (v?.height ? v.height + "P" : "");
function supportedPictures(rows = []) {
  const probe = document.createElement("video");
  return rows.filter(
    (v) =>
      !v.codecs || probe.canPlayType('video/mp4; codecs="' + v.codecs + '"'),
  );
}
function Picture({ player, openSite }) {
  const { t } = useUI();
  const { audio, visual, current, playing } = player;
  const [pictures, setPictures] = useState(() => {
    const last = workingPicture.get(visual);
    const choices = supportedPictures(visual?.pictures);
    return last
      ? [last, ...choices.filter((v) => v.url !== last.url)]
      : choices;
  });
  const [quality, changeQuality] = useState(0),
    [refresh, setRefresh] = useState(false),
    [failed, fail] = useState(false),
    [wide, setWide] = useState(false),
    [loading, setLoading] = useState(true);
  const [menu, showMenu] = useState(false);
  const stage = useRef(),
    video = useRef();
  const initialPictures = useRef(pictures);
  const choice = pictures[quality];
  const stream = choice?.url || visual?.video;
  useEffect(() => {
    if (!refresh) return;
    let active = true;
    // 只更新画面地址，音频及其输出设备继续播放。
    biliRequest("play", current.bvid, current.part || 1, true)
      .then((next) => {
        if (!active) return;
        const fresh = supportedPictures(next.pictures);
        if (!fresh.length) return fail(true);
        setPictures(fresh);
        changeQuality(0);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [refresh, current.bvid, current.part]);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let active = true;
    let switching = false;
    function fallback() {
      // WebView2 在同一次失败时可能同时拒绝 play() 并触发 error。
      if (!active || switching || !el.getAttribute("src")) return;
      switching = true;
      setLoading(true);
      if (pictures[quality + 1]) changeQuality(quality + 1);
      else if (pictures === initialPictures.current) setRefresh(true);
      else fail(true);
    }
    function sync() {
      if (!active || switching) return;
      if (el.error) return fallback();
      el.playbackRate = audio.playbackRate;
      if (
        el.readyState > 0 &&
        Math.abs(el.currentTime - audio.currentTime) > 0.32
      )
        el.currentTime = Math.max(0, audio.currentTime - 0.06);
      if (audio.paused || audio.seeking || audio.readyState < 3) el.pause();
      else if (el.paused)
        el.play().catch((e) => {
          if (e.name !== "AbortError") fallback();
        });
    }
    const events = [
      "play",
      "pause",
      "playing",
      "waiting",
      "seeked",
      "seeking",
      "ratechange",
      "timeupdate",
    ];
    for (const ev of events) audio.addEventListener(ev, sync);
    el.addEventListener("error", fallback);
    el.addEventListener("loadedmetadata", sync);
    const screen = () => setWide(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", screen);
    sync();
    return () => {
      active = false;
      for (const ev of events) audio.removeEventListener(ev, sync);
      document.removeEventListener("fullscreenchange", screen);
      el.removeEventListener("error", fallback);
      el.removeEventListener("loadedmetadata", sync);
      el.pause();
      el.removeAttribute("src");
      el.load();
    };
  }, [audio, stream, pictures, quality, failed]);
  function toggleFull() {
    (document.fullscreenElement
      ? document.exitFullscreen()
      : stage.current.requestFullscreen()
    ).catch(() => {});
  }
  return (
    <div ref={stage} className={"bili-picture" + (playing ? " running" : "")}>
      {stream && !failed ? (
        <>
          <video
            key={stream}
            ref={video}
            muted
            playsInline
            crossOrigin="anonymous"
            src={stream}
            onWaiting={() => setLoading(true)}
            onCanPlay={() => {
              if (choice && visual) workingPicture.set(visual, choice);
              setLoading(false);
            }}
            onClick={player.toggle}
          />
          {loading && <LoaderCircle className="loading picture-wait" />}
          <div className="picture-tools">
            <Icon
              label={
                playing
                  ? t("暂停视频", "Pause video")
                  : t("播放视频", "Play video")
              }
              onClick={player.toggle}
            >
              {playing ? <Pause /> : <Play />}
            </Icon>
            <input
              type="range"
              min="0"
              max={audio.duration || current.duration || 1}
              step=".1"
              onChange={(e) =>
                (audio.currentTime = Number(e.currentTarget.value))
              }
              ref={(node) => {
                if (!node) return;
                const tick = () => {
                  node.value = audio.currentTime;
                  node.max = audio.duration || current.duration || 1;
                  node.style.setProperty(
                    "--played",
                    (Number(node.value) / Number(node.max)) * 100 + "%",
                  );
                };
                tick();
                audio.addEventListener("timeupdate", tick);
                return () => audio.removeEventListener("timeupdate", tick);
              }}
              aria-label={t("视频进度", "Video progress")}
            />
            {choice && (
              <div
                className="bili-quality"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    showMenu(false);
                    e.stopPropagation();
                  }
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget))
                    showMenu(false);
                }}
              >
                <button
                  type="button"
                  aria-label={t("视频画质", "Video quality")}
                  aria-expanded={menu}
                  onClick={() => showMenu(!menu)}
                >
                  {qualityName(choice)} <ChevronDown size={13} />
                </button>
                {menu && (
                  <div className="bili-quality-list">
                    {pictures.map(
                      (v, i) =>
                        pictures.findIndex(
                          (x) => qualityName(x) === qualityName(v),
                        ) === i && (
                          <button
                            key={i}
                            aria-pressed={
                              qualityName(choice) === qualityName(v)
                            }
                            onClick={() => {
                              showMenu(false);
                              if (i !== quality) {
                                setLoading(true);
                                changeQuality(i);
                              }
                            }}
                          >
                            {qualityName(v)}
                          </button>
                        ),
                    )}
                  </div>
                )}
              </div>
            )}
            {document.pictureInPictureEnabled && (
              <Icon
                label={t("画中画", "Picture in picture")}
                onClick={() => {
                  (document.pictureInPictureElement
                    ? document.exitPictureInPicture()
                    : video.current.requestPictureInPicture()
                  ).catch(() => {});
                }}
              >
                <PictureInPicture2 />
              </Icon>
            )}
            <Icon
              label={
                wide
                  ? t("退出全屏", "Exit fullscreen")
                  : t("全屏视频", "Fullscreen video")
              }
              onClick={toggleFull}
            >
              {wide ? <Minimize /> : <Maximize />}
            </Icon>
          </div>
        </>
      ) : player.busy && !failed ? (
        <LoaderCircle className="loading" />
      ) : (
        <div className="picture-alt">
          <span>
            {player.problem ||
              t(
                "画面暂不可用，可继续听音频",
                "Video unavailable. Audio may still be available.",
              )}
          </span>
          <button onClick={() => openSite(current)}>
            {t("在哔哩哔哩内打开", "Open in Bilibili")}
            <ArrowUpRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
export function BiliListening({
  player,
  close,
  exiting,
  fullscreen,
  toggleFullscreen,
  list,
  toggleList,
  watchVideo,
}) {
  const { t } = useUI();
  const { current, queue, playing } = player;
  const rows = useRef();
  useEffect(() => {
    if (!list) return;
    rows.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [current.id, list]);
  return (
    <section className={"immersive bili-listen" + (exiting ? " exiting" : "")}>
      <Backdrop track={current} />
      <div className="lyric-top" data-tauri-drag-region="">
        <Icon label={t("收起", "Collapse")} onClick={close}>
          <ChevronDown />
        </Icon>
        <strong>
          <Headphones size={18} />
          {t("哔哩哔哩", "Bilibili")}
        </strong>
        <div className="grow" data-tauri-drag-region="" />
        <DesignButton track={current} />
        <button className="watch-now" onClick={watchVideo}>
          <MonitorPlay size={18} />
          {t("看视频", "Watch video")}
        </button>
        <Icon
          label={
            list
              ? t("收起播放清单", "Hide playlist")
              : t("显示播放清单", "Show playlist")
          }
          aria-pressed={list}
          onClick={toggleList}
        >
          <ListMusic />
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
      </div>
      <div className={"listening-body" + (list ? "" : " solo")}>
        <div className="listening-art" key={current.id}>
          <button
            aria-label={
              playing
                ? t("暂停音频", "Pause audio")
                : t("播放音频", "Play audio")
            }
            disabled={player.busy}
            onClick={player.toggle}
          >
            <Art track={current} />
            <span>
              {player.busy ? (
                <LoaderCircle className="loading" />
              ) : playing ? (
                <Pause />
              ) : (
                <Play />
              )}
            </span>
          </button>
          <h1 title={current.title}>{current.title}</h1>
          <p>{current.artist || current.bvid}</p>
        </div>
        <div className="listen-queue" inert={!list}>
          <header>
            <h2>{t("播放清单", "Play queue")}</h2>
            <small>{queue.length}</small>
            {queue.length > 1 && (
              <button
                className="link push"
                onClick={() => player.changeQueue([current])}
              >
                {t("清空其他", "Clear others")}
              </button>
            )}
          </header>
          <div ref={rows} className="listen-rows">
            {queue.map((track, index) => {
              const active = track.id === current.id;
              return (
                <div
                  className="listen-row"
                  key={track.id}
                  aria-current={active}
                >
                  <button
                    className="listen-pick"
                    title={track.title}
                    onClick={() =>
                      active ? player.toggle() : player.play(track, queue)
                    }
                  >
                    <span className="listen-number">
                      {active ? (
                        <span className={"meter" + (playing ? " moving" : "")}>
                          <i />
                          <i />
                          <i />
                          <i />
                        </span>
                      ) : (
                        index + 1
                      )}
                    </span>
                    <Art track={track} />
                    <span className="details">
                      <strong>{track.title}</strong>
                      <small>{track.artist || track.bvid}</small>
                    </span>
                  </button>
                  <time>
                    {track.duration > 0 ? videoLength(track.duration) : ""}
                  </time>
                  {!active && (
                    <div className="listen-row-actions">
                      <Icon
                        label={t("下一首播放", "Play next")}
                        onClick={() => player.enqueue(track, true)}
                      >
                        <ListEnd size={17} />
                      </Icon>
                      <Icon
                        label={t("移出清单", "Remove from playlist")}
                        onClick={() =>
                          player.changeQueue(
                            queue.filter((v) => v.id !== track.id),
                          )
                        }
                      >
                        <X size={16} />
                      </Icon>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
function Stage({ player, watch, setWatch, openSite, like, liked, listenFull }) {
  const { t } = useUI();
  const { current, visual } = player;
  const info = visual?.detail,
    parts = info?.pages || [];
  return (
    <section className={"bili-stage" + (!watch ? " listening" : "")}>
      {watch ? (
        <Picture key={visual?.video || current.id} {...{ player, openSite }} />
      ) : (
        <button
          className="listen-cover"
          aria-label={t("展开听歌界面", "Expand listening view")}
          onClick={() => listenFull(false)}
        >
          <Art track={current} />
          <Headphones />
        </button>
      )}
      <div className="bili-meta">
        <div className="bili-title">
          <h2 title={current.title}>{current.title}</h2>
          <span>
            {current.artist}
            {parts.length > 1
              ? "  ·  P" + current.part + " / " + parts.length
              : ""}
          </span>
        </div>
        <div className="bili-actions">
          {parts.length > 1 && (
            <Picker
              label={t("选集", "Episodes")}
              className="bili-parts"
              value={current.part}
              options={parts.map((v) => ({
                value: v.part,
                label: "P" + v.part + " " + v.title,
              }))}
              onChange={(part) => {
                const all = parts.map((v) => asTrack(info, v.part));
                player.play(all[part - 1], all);
              }}
            />
          )}
          <button className="bili-mode" onClick={() => setWatch(!watch)}>
            {watch ? <Headphones size={16} /> : <MonitorPlay size={16} />}
            {watch ? t("只听音频", "Audio only") : t("看视频", "Watch")}
          </button>
          <Icon
            label={t("全屏听歌", "Listen in full screen")}
            onClick={() => listenFull(true)}
          >
            <Maximize />
          </Icon>
          <Icon
            label={
              liked
                ? t("取消收藏视频", "Unsave video")
                : t("收藏视频", "Save video")
            }
            className={liked ? "love" : ""}
            onClick={() => like(current)}
          >
            <Heart fill={liked ? "currentColor" : "none"} />
          </Icon>
          <Icon
            label={t("在站内查看", "View on Bilibili")}
            onClick={() => openSite(current)}
          >
            <ArrowUpRight />
          </Icon>
        </div>
      </div>
    </section>
  );
}
export function BiliPage({
  view,
  stage,
  openStage,
  previous,
  back,
  listenFull,
  term,
  player,
  bili,
  like,
  watch,
  setWatch,
  notify,
  search,
}) {
  const { t } = useUI();
  const [tab, select] = useState(view.tab || "music"),
    [retry, reload] = useState(0),
    [results, update] = useState(view.results || []),
    [error, setError] = useState(""),
    [busy, load] = useState(false),
    [more, setMore] = useState(view.more || false),
    [page, paginate] = useState(view.page || 1);
  const seq = useRef(0),
    opened = useRef(!!view.opened),
    { db } = bili,
    active = stage && isBili(player.current);
  const archive = useMemo(
    () => new Map(db.tracks.map((v) => [v.id, v])),
    [db.tracks],
  );
  const history = db.history.map((id) => archive.get(id)).filter(Boolean);
  const favorites = db.liked.map((id) => archive.get(id)).filter(Boolean);
  const items =
    tab === "folders"
      ? []
      : tab === "liked"
        ? favorites
        : tab === "recent"
          ? history
          : results;
  const url = parseBili(term);
  const canReturn = previous?.page === "bili" && !previous.stage;
  const returnLabel = !canReturn
    ? t("返回 B 站首页", "Bilibili home")
    : previous.view.tab === "folders"
      ? t("返回 B 站收藏夹", "Back to folders")
      : previous.view.tab === "liked"
        ? t("返回我的收藏", "Back to saved")
        : previous.view.tab === "recent"
          ? t("返回最近播放", "Back to history")
          : previous.data
            ? t("返回搜索结果", "Back to results")
            : t("返回 B 站首页", "Bilibili home");
  // 每条浏览记录只保留页面数据，不保存音频地址。返回时不重复加载或抢播放。
  useEffect(() => {
    Object.assign(view, { tab, results, more, page, opened: opened.current });
  }, [view, tab, results, more, page]);
  const openSite = (item) => {
    const address = item?.bvid
      ? siteUrl(item)
      : term && !url
        ? "https://search.bilibili.com/all?keyword=" + encodeURIComponent(term)
        : url && url.id.startsWith("short:")
          ? "https://b23.tv/" + url.id.slice(6)
          : url
            ? siteUrl({ bvid: url.id, part: url.part })
            : "https://www.bilibili.com/";
    if (player.playing) player.audio.pause();
    if (desktop)
      invoke("open_browser", { address }).catch((e) => notify(String(e)));
    else window.open(address, "_blank", "noopener,noreferrer");
  };
  function play(track, video, list = items) {
    if (!track) return;
    openStage();
    setWatch(video);
    if (track.id === player.current.id && player.audio.src && !player.problem) {
      if (!player.playing) player.toggle();
      if (list.length && list.some((item) => item.id === track.id))
        player.changeQueue(list);
      if (track.startAt) player.audio.currentTime = track.startAt;
    } else player.play(track, list);
  }
  async function fetchRows(n, force) {
    const stamp = ++seq.current;
    load(true);
    setError("");
    try {
      if (url) {
        const detail = await biliRequest("detail", url.id, url.part, force);
        if (stamp !== seq.current) return;
        const list = detail.pages.map((v) => asTrack(detail, v.part));
        update(list);
        setMore(false);
        if (!opened.current) {
          opened.current = true;
          play(asTrack(detail, detail.part, url.time), true, list);
        }
      } else {
        const data = await biliRequest(
          term ? "search" : "music",
          term,
          n,
          force,
        );
        if (stamp !== seq.current) return;
        const rows = data.map((row) => asTrack(row));
        const next = n === 1 ? rows : unique([...results, ...rows]);
        setMore(
          !!term &&
            n < 50 &&
            rows.length >= 16 &&
            (n === 1 || next.length > results.length),
        );
        update(next);
        paginate(n);
      }
    } catch (e) {
      if (stamp === seq.current) setError(e.message || String(e));
    } finally {
      if (stamp === seq.current) load(false);
    }
  }
  useEffect(() => {
    if (tab !== "music") {
      load(false);
      return;
    }
    if (!results.length || retry) fetchRows(1, !!retry);
    return () => {
      seq.current++;
    };
  }, [term, tab, retry]);
  const toggleTab = (key) => {
    if (term && key === "music") {
      search("");
      return;
    }
    select(key);
  };
  const renderVideos = (items) => (
    <div className="bili-grid">
      {items.map((track) => {
        const liked = db.liked.includes(track.id),
          now = track.id === player.current.id;
        return (
          <article
            className={"bili-card" + (now ? " current" : "")}
            key={track.id}
          >
            <button
              className="bili-thumb"
              onClick={() => play(track, true, items)}
              aria-label={t("看视频 ", "Watch ") + track.title}
            >
              <img
                loading="lazy"
                referrerPolicy="no-referrer"
                src={track.cover || "/art/album-1.webp"}
                alt=""
                onError={(e) => {
                  if (!e.target.src.endsWith("/art/album-1.webp"))
                    e.target.src = "/art/album-1.webp";
                }}
              />
              <span>
                <Play size={21} fill="currentColor" />
              </span>
              {track.duration > 0 && <time>{videoLength(track.duration)}</time>}
            </button>
            <div className="bili-card-title">
              <button
                title={track.title}
                onClick={() => play(track, true, items)}
              >
                {track.title}
              </button>
            </div>
            <div className="bili-card-meta">
              <span>{track.artist || track.bvid}</span>
              <Icon
                label={t("只听 ", "Listen to ") + track.title}
                onClick={() => play(track, false, items)}
              >
                <Headphones />
              </Icon>
              <Icon
                label={t("加入队列 ", "Queue ") + track.title}
                disabled={now}
                onClick={() => {
                  player.enqueue(track, false);
                  notify(t("已加入播放队列", "Added to queue"));
                }}
              >
                <ListPlus />
              </Icon>
              <Icon
                className={liked ? "love" : ""}
                label={
                  (liked ? t("取消收藏 ", "Unsave ") : t("收藏 ", "Save ")) +
                  track.title
                }
                onClick={() => like(track)}
              >
                <Heart fill={liked ? "currentColor" : "none"} />
              </Icon>
            </div>
          </article>
        );
      })}
    </div>
  );
  const showError = error && tab === "music";
  return (
    <div className="bili-content">
      <header className="bili-head">
        {stage ? (
          <button
            className="bili-back"
            onClick={canReturn ? back : () => search("")}
          >
            <ArrowLeft size={20} />
            {returnLabel}
          </button>
        ) : (
          <h1>{t("哔哩哔哩", "Bilibili")}</h1>
        )}
        {((stage &&
          canReturn &&
          (previous.data || previous.view.tab !== "music")) ||
          (!stage && term)) && (
          <button className="bili-home" onClick={() => search("")}>
            <House size={16} />
            {t("B 站首页", "Home")}
          </button>
        )}
        <button
          className="bili-web push"
          onClick={() => openSite(active ? player.current : null)}
        >
          {" "}
          <Globe size={16} />
          {active || url
            ? t("打开原视频", "Original video")
            : term
              ? t("站内搜索", "Web search")
              : t("浏览 B 站", "Explore Bilibili")}
          <ArrowUpRight size={14} />
        </button>
      </header>
      {active && (
        <Stage
          {...{ player, watch, setWatch, openSite, like, listenFull }}
          liked={db.liked.includes(player.current.id)}
        />
      )}
      {stage && (!url || (!error && results.length <= 1 && !busy)) ? null : (
        <>
          <SlidingGroup className="bili-filter">
            {term && (
              <button
                aria-pressed={tab === "music"}
                onClick={() => select("music")}
              >
                {url ? t("视频选集", "Episodes") : t("搜索结果", "Results")}
              </button>
            )}
            {!stage &&
              [
                ["music", t("音乐精选", "Music")],
                ["folders", t("B 站收藏夹", "Bilibili folders")],
                ["liked", t("我的收藏", "Saved")],
                ["recent", t("最近播放", "History")],
              ].map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={tab === id && (!term || id !== "music")}
                  onClick={() => toggleTab(id)}
                >
                  {label}
                </button>
              ))}
            <div className="grow" />
            {items.length > 0 && (
              <button
                className="listen-all"
                onClick={() => play(items[0], false)}
              >
                <Headphones size={16} />
                {t("全部听", "Play all")}
              </button>
            )}
            {tab === "music" && !url && (
              <Icon
                label={t("刷新视频", "Refresh videos")}
                onClick={() => reload((v) => v + 1)}
                disabled={busy}
              >
                <RefreshCw className={busy ? "loading" : ""} />
              </Icon>
            )}
          </SlidingGroup>
          {showError && (
            <div className="bili-error">
              {error}
              <button className="link" onClick={() => reload((v) => v + 1)}>
                {t("重试", "Retry")}
              </button>
            </div>
          )}
          {tab === "music" && busy && !items.length ? (
            <div className="bili-grid" aria-busy="true">
              {Array.from({ length: 6 }, (_, i) => (
                <div className="bili-skeleton" key={i} />
              ))}
            </div>
          ) : null}
          {tab !== "folders" &&
            !items.length &&
            !showError &&
            (!busy || tab !== "music") && (
              <div className="empty">
                {tab === "liked"
                  ? t(
                      "点视频旁的爱心，收藏到这台电脑",
                      "Use the heart to save a video here",
                    )
                  : tab === "recent"
                    ? t(
                        "听过和看过的视频会显示在这里",
                        "Your watch and listening history will appear here",
                      )
                    : t("没有找到视频，试试其他关键词", "Try another search")}
              </div>
            )}
          {tab === "folders" ? (
            <BiliFavorites view={view} play={play} render={renderVideos} />
          ) : (
            renderVideos(items)
          )}
          {more && tab === "music" && !url && (
            <button
              className="secondary bili-more"
              disabled={busy}
              onClick={() => fetchRows(page + 1, false)}
            >
              {busy ? (
                <LoaderCircle className="loading" size={16} />
              ) : (
                <ChevronDown size={16} />
              )}
              {t("更多视频", "Load more")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
