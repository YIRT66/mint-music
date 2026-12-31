import { TrackAccess } from "./TrackAccess";
import { shouldSkipAudioCache } from "./entitlements.mjs";
import { RadioBackdrop } from "./RadioBackdrop";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState, useMemo } from "react";
import { useWindowedRows } from "./useWindowedRows";
import {
  Play,
  Pause,
  Heart,
  Ellipsis,
  Check,
  Plus,
  ListPlus,
  Music2,
  ArrowRight,
  Trash2,
  X,
  ChevronRight,
  PlayCircle,
  LibraryBig,
  LoaderCircle,
  Radio,
  RefreshCw,
  Headphones,
  AudioLines,
  ArrowUpRight,
  ListEnd,
  MessageCircle,
  Download,
  ArrowDownToLine,
  FolderOpen,
  UserRound,
  FolderPlus,
} from "lucide-react";
import { Art, Icon, Dialog, useUI } from "./ui";
import { formatTime } from "./lyrics.mjs";
import { sourceOf } from "./core.mjs";
import { credits, asArtist, sameAlbum } from "./catalogData.mjs";

export function TrackList({
  statuses = [],
  rows,
  playRows = rows,
  player,
  db,
  like,
  onMenu,
  onArtist,
  onAlbum,
  radio = false,
}) {
  const { t } = useUI();
  const { ref, start, end, before, after } = useWindowedRows(rows.length);
  const hover = useRef(null);
  // 列表停留后仅准备首曲的短期播放授权，不随滚动逐行发请求。
  const first = rows[0];
  const prepare = useRef(player.prepare);
  prepare.current = player.prepare;
  useEffect(() => {
    if (!first?.id || first.id === player.current.id || shouldSkipAudioCache(first) ||
        ["local","bilibili"].includes(sourceOf(first))) return;
    const timer = setTimeout(() => {
      const box = ref.current?.getBoundingClientRect();
      if (box?.width && box.top >= 0 && box.top < window.innerHeight && !hover.current)
        prepare.current?.(first, true);
    }, 650);
    return () => clearTimeout(timer);
  }, [first?.id]);
  const clearHover = () => {
    clearTimeout(hover.current);
    hover.current = null;
  };
  useEffect(() => clearHover, [rows, player.current.id]);
  const likedIds = useMemo(() => new Set(db.liked), [db.liked]);
  function play(track) {
    if (
      track.id === player.current.id &&
      (player.playing || player.audio.src) &&
      player.radio === radio
    )
      player.toggle();
    else player.play(track, playRows, radio);
  }
  return (
    <div className="songs" role="list" ref={ref}>
      {before > 0 && <div aria-hidden="true" style={{height:before}} />}
      {rows.slice(start, end).map((track, i) => {
        const people = credits(track);
        const active = track.id === player.current.id,
          liked = likedIds.has(track.id);
        return (
          <div
            className={"song " + (active ? "current" : "")}
            role="listitem" aria-posinset={start+i+1} aria-setsize={rows.length}
            key={track.id}
            onContextMenu={(e) => {
              e.preventDefault();
              onMenu({
                track,
                anchor: e.currentTarget.querySelector(".track-more"),
                point: { x: e.clientX, y: e.clientY },
              });
            }}
            onDoubleClick={(e) => {
              if (!e.target.closest("button")) play(track);
            }}
          >
            <div className="song-main">
              <button className="song-name" onClick={() => play(track)}
                onPointerEnter={e => {
                  clearHover();
                  if (!active && e.pointerType === "mouse")
                    hover.current = setTimeout(() => player.prepare?.(track, true), 230);
                }}
                onPointerLeave={clearHover}
                onPointerDown={clearHover}>
                <div className="small-art">
                  <Art track={track} />
                  <span>{active && player.playing ? <Pause /> : <Play />}</span>
                </div>
                <strong title={track.title}>{track.title}</strong>
              </button>
              <TrackAccess track={track} statuses={statuses} />
            </div>
            {people.length > 1 ? (
              <span className="artist" title={track.artist}>
                {people.map((person, index) => (
                  <span key={person.name + index}>
                    {index > 0 && " & "}
                    <button onClick={() => onArtist(asArtist(track, person))}>
                      {person.name}
                    </button>
                  </span>
                ))}
              </span>
            ) : (
              <button
                className="artist"
                disabled={!track.artist}
                onClick={() => onArtist(track)}
              >
                {track.artist || t("未知歌手", "Unknown artist")}
              </button>
            )}
            <button
              className="album-name"
              disabled={!track.album}
              onClick={() =>
                onAlbum({
                  name: track.album,
                  artist: track.artist,
                  provider: sourceOf(track),
                  albumId: track.albumId,
                  track,
                  cover: track.cover,
                  music: rows.filter((x) =>
                    sameAlbum(x, { ...track, name: track.album }),
                  ),
                })
              }
            >
              {track.album}
            </button>
            <Icon
              label={liked ? t("取消喜欢", "Unlike") : t("喜欢", "Like")}
              className={liked ? "love" : ""}
              onClick={() => like(track)}
            >
              <Heart />
            </Icon>
            <time>{track.duration ? formatTime(track.duration) : "–"}</time>
            <Icon
              label={t("更多操作", "More actions")}
              className="track-more"
              aria-haspopup="menu"
              onClick={(e) => onMenu({ track, anchor: e.currentTarget })}
            >
              <Ellipsis />
            </Icon>
          </div>
        );
      })}
      {after > 0 && <div aria-hidden="true" style={{height:after}} />}
    </div>
  );
}

export function TrackActions({
  comments,
  download,
  track,
  anchor,
  point,
  db,
  player,
  close,
  like,
  create,
  add,
  remove,
  fromList,
  removeFromList,
}) {
  const { t } = useUI();
  const [choose, setChoose] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const root = useRef(null),
    more = useRef(null),
    side = useRef(null),
    timer = useRef();
  const liked = db.liked.includes(track.id);
  const dismiss = useRef(close);
  dismiss.current = close;
  function finish() {
    dismiss.current();
    anchor?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    const node = root.current;
    function place() {
      const r = anchor.getBoundingClientRect();
      const x = point?.x ?? r.right,
        y = point?.y ?? r.bottom;
      const top =
        y + node.offsetHeight + 14 < innerHeight
          ? y + 5
          : (point?.y ?? r.top) - node.offsetHeight - 5;
      node.style.left =
        Math.max(
          10,
          Math.min(
            innerWidth - node.offsetWidth - 10,
            x - (point ? 0 : node.offsetWidth),
          ),
        ) + "px";
      node.style.top =
        Math.max(10, Math.min(innerHeight - node.offsetHeight - 10, top)) +
        "px";
      node.style.transformOrigin =
        (point ? "left" : "right") + (top < y ? " bottom" : " top");
      node.classList.toggle("opens-left", node.offsetLeft > 254);
    }
    function outside(e) {
      if (!node.contains(e.target)) dismiss.current();
    }
    function scroll(e) {
      // 同步歌词会自行滚动，只有锚点所在的容器滚动时才关闭菜单。
      if (e.target === document || e.target.contains?.(anchor))
        dismiss.current();
    }
    place();
    node.focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", finish);
    window.addEventListener("blur", finish);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", finish);
      window.removeEventListener("blur", finish);
    };
  }, []);
  useLayoutEffect(() => {
    if (!choose) return;
    const node = side.current,
      parent = root.current;
    const right = parent.offsetLeft + parent.offsetWidth + 4;
    const left = parent.offsetLeft - node.offsetWidth - 4;
    node.style.left =
      (left > 8 ? left : Math.min(right, innerWidth - node.offsetWidth - 8)) +
      "px";
    node.style.top =
      Math.max(
        8,
        Math.min(
          innerHeight - node.offsetHeight - 8,
          parent.offsetTop + more.current.offsetTop - 6,
        ),
      ) + "px";
  }, [choose, editing, db.playlists.length]);
  function keys(e) {
    const inside = side.current?.contains(e.target);
    if (e.key === "Escape" || (e.key === "ArrowLeft" && inside && !editing)) {
      e.preventDefault();
      e.stopPropagation();
      if (editing) {
        setEditing(false);
        side.current.focus();
      } else if (choose) {
        setChoose(false);
        more.current.focus();
      } else finish();
      return;
    }
    if (e.target.tagName === "INPUT") return;
    if (e.key === "Tab") {
      dismiss.current();
      return;
    }
    if (e.key === "ArrowRight" && e.target === more.current) {
      e.preventDefault();
      setChoose(true);
      requestAnimationFrame(() =>
        side.current?.querySelector("button")?.focus(),
      );
      return;
    }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const list = Array.from(
      (inside ? side : root).current.querySelectorAll(
        ":scope > button:not(:disabled)",
      ),
    );
    const n = list.indexOf(document.activeElement);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? list.length - 1
          : e.key === "ArrowUp"
            ? n <= 0
              ? list.length - 1
              : n - 1
            : (n + 1) % list.length;
    list[next]?.focus();
  }
  const item = (Icon, label, action, disabled = false) => (
    <button
      role="menuitem"
      disabled={disabled}
      onPointerEnter={() => {
        clearTimeout(timer.current);
        setChoose(false);
        setEditing(false);
      }}
      onClick={() => {
        action();
        finish();
      }}
    >
      <Icon />
      {label}
    </button>
  );
  return createPortal(
    <div
      ref={root}
      className="track-popover"
      tabIndex={-1}
      role="menu"
      aria-label={track.title}
      onKeyDown={keys}
    >
      {item(
        ListPlus,
        t("下一首播放", "Play next"),
        () => player.enqueue(track, true),
        player.current.id === track.id,
      )}
      {item(
        ListEnd,
        t("加入播放队列", "Add to queue"),
        () => player.enqueue(track, false),
        player.current.id === track.id,
      )}
      <hr />
      {comments &&
        track.provider !== "local" &&
        track.provider !== "bilibili" &&
        item(MessageCircle, t("歌曲评论", "Comments"), () => comments(track))}
      {download &&
        track.provider !== "bilibili" &&
        item(Download, t("下载歌曲", "Download song"), () => download([track]))}
      {item(Heart, liked ? t("取消喜欢", "Unlike") : t("我喜欢", "Like"), () =>
        like(track),
      )}
      <button
        ref={more}
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={choose}
        onPointerEnter={() => {
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setChoose(true), 160);
        }}
        onPointerLeave={() => clearTimeout(timer.current)}
        onClick={() => {
          clearTimeout(timer.current);
          setChoose(true);
          requestAnimationFrame(() => side.current?.focus());
        }}
      >
        <LibraryBig />
        {t("添加到歌单", "Add to playlist")}
        <ChevronRight className="push" />
      </button>
      {fromList &&
        item(X, t("移出歌单", "Remove from playlist"), () =>
          removeFromList(track),
        )}
      {track.id.startsWith("file-") &&
        item(
          Trash2,
          t("从曲库移除，保留原文件", "Remove from library, keep file"),
          () => remove(track),
        )}
      {choose && (
        <div
          ref={side}
          className="track-popover playlist-popover"
          role="menu"
          tabIndex={-1}
          aria-label={t("选择歌单", "Choose playlist")}
        >
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) {
                  create(track, name.trim());
                  finish();
                }
              }}
            >
              <input
                autoFocus
                placeholder={t("歌单名称", "Playlist name")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
              />
              <button className="primary" disabled={!name.trim()}>
                {t("创建", "Create")}
              </button>
            </form>
          ) : (
            <button role="menuitem" onClick={() => setEditing(true)}>
              <Plus />
              {t("新建歌单", "New playlist")}
            </button>
          )}
          {!!db.playlists.length && <hr />}
          {db.playlists.map((list) => (
            <button
              role="menuitem"
              key={list.id}
              disabled={list.ids.includes(track.id)}
              onClick={() => {
                add(list, track);
                finish();
              }}
            >
              <Music2 />
              <span>{list.name}</span>
              {list.ids.includes(track.id) && <Check className="push" />}
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
export function NewList({ onSave, onClose }) {
  const { t } = useUI();
  const [name, setName] = useState("");
  return (
    <Dialog title={t("新建歌单", "New playlist")} onClose={onClose}>
      <form
        className="auth"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onSave(name.trim());
        }}
      >
        <input
          autoFocus
          placeholder={t("歌单名称", "Playlist name")}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="primary" disabled={!name.trim()}>
          {t("创建", "Create")}
        </button>
      </form>
    </Dialog>
  );
}
export function Albums({ items, open }) {
  const { t } = useUI();
  return (
    <div className="albums">
      {items.map((item, i) => (
        <button key={(item.id || item.name) + i} onClick={() => open(item)}>
          <div>
            <Art track={item} />
            <span>
              <Play size={18} />
            </span>
          </div>
          <strong>{item.name || item.title}</strong>
          {item.artist && <small>{item.artist}</small>}
        </button>
      ))}
    </div>
  );
}
export function Home({
  pick,
  pickFolder,
  radio,
  online,
  playRadio,
  refresh,
  player,
  discover,
  renderTracks,
  openList,
  go,
  login,
  loading,
  pending,
  problem,
  homeRows,
  preview,
  reconnecting,
  verified,
}) {
  const { t, prefs, sourceLabel } = useUI();
  const playing =
    player.radio && player.playing && sourceOf(player.current) === prefs.source;
  const cachedList = !discover && preview?.data;
  const cachedRadio = !radio.length && !!preview?.radio?.length;
  const catalog = discover || cachedList;
  const previewOnly = online && !verified;
  const picks = online
    ? catalog?.playlists?.length
      ? catalog.playlists.slice(0, 6)
      : (cachedRadio ? preview.radio : radio).slice(0, 6)
    : radio.slice(0, 6);
  const trending = online
    ? [...(catalog?.charts || []), ...(catalog?.stations || [])].filter(
        (x) => x.music?.length || x.id,
      )
    : [];
  return (
    <>
      <section className="hero">
        <RadioBackdrop />
        <div className="hero-copy">
          <h1>{t("私人漫游", "Personal radio")}</h1>
          <div>
            <button
              className="listen"
              onClick={
                !online && !radio.length
                  ? pick
                  : playing
                    ? player.toggle
                    : playRadio
              }
            >
              {playing ? <Pause /> : <Play />}
              {!online && !radio.length
                ? t("导入本地音乐", "Import music")
                : playing
                  ? t("暂停", "Pause")
                  : t("开始漫游", "Play radio")}
            </button>
            <Icon
              className="next-set"
              label={t("换一批", "Refresh radio")}
              onClick={refresh}
            >
              <RefreshCw className={loading ? "loading" : ""} />
            </Icon>
          </div>
        </div>
        <button
          className="roam-more"
          onClick={() => go("radio")}
          aria-label={t("查看漫游列表", "View radio queue")}
        >
          <ArrowUpRight />
        </button>
      </section>
      {!online && !radio.length && !loading && (
        <section className="start-library">
          <h2>{t("我的音乐", "My music")}</h2>
          {[
            [
              FolderOpen,
              t("添加音乐文件", "Add music files"),
              "MP3、FLAC、WAV、M4A、AAC、OGG",
              pick,
            ],
            [
              FolderPlus,
              t("导入文件夹", "Import folder"),
              t("包含子文件夹中的音乐", "Include all subfolders"),
              pickFolder,
            ],
            [
              UserRound,
              verified
                ? t("关联音乐平台", "Connect music services")
                : t("登录薄荷音乐", "Sign in to Mint Music"),
              t("同步喜欢的歌曲和歌单", "Sync your likes and playlists"),
              login,
            ],
          ].map(([I, title, note, action]) => (
            <button key={title} onClick={action}>
              <I size={21} />
              <span>
                <strong>{title}</strong>
                <small>{note}</small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
        </section>
      )}
      {previewOnly && pending && !picks.length && !trending.length ? (
        <div className="empty" role="status">
          {reconnecting ? (
            <>
              <LoaderCircle className="loading" />
              {t("正在连接音乐服务…", "Connecting to music services…")}
            </>
          ) : (
            <button className="secondary" onClick={() => go("local")}>
              {t("打开本地音乐", "Open local music")}
            </button>
          )}
        </div>
      ) : previewOnly && !pending ? (
        <div className="empty">
          <p>
            {t("登录后即可使用", "Sign in for ")}
            {sourceLabel(prefs.source)}
          </p>
          <button className="primary" onClick={login}>
            {t("登录薄荷音乐", "Sign in")}
          </button>
        </div>
      ) : (
        <>
          {(cachedList || (cachedRadio && !catalog?.playlists?.length)) && (
            <p className="home-cache-note" role="status">
              {t("上次加载的内容", "Showing saved results")}
            </p>
          )}
          {problem && (
            <div className="failure">
              {problem}
              <button className="link" onClick={refresh}>
                {t("重试", "Retry")}
              </button>
            </div>
          )}
          {loading && !radio.length && !picks.length && (
            <div className="empty">
              <LoaderCircle className="loading" />
            </div>
          )}
          {!!picks.length && (
            <>
              <div className="section-title">
                <h2>
                  {online && catalog?.playlists?.length
                    ? t("精选歌单", "Featured playlists")
                    : t("为你推荐", "Made for you")}
                </h2>
                {!online && (
                  <button onClick={() => go("local")}>
                    {t("查看全部", "See all")}
                    <ChevronRight />
                  </button>
                )}
              </div>
              <Albums
                items={picks}
                open={
                  previewOnly
                    ? login
                    : online && catalog?.playlists?.length
                      ? openList
                      : (item) =>
                          player.play(item, cachedRadio ? preview.radio : radio)
                }
              />
            </>
          )}
          {!!trending.length && (
            <>
              <div className="section-title">
                <h2>{t("排行榜", "Charts")}</h2>
              </div>
              <div className="chart-grid">
                {trending.slice(0, 6).map((item, i) => (
                  <button
                    key={item.id || item.name}
                    className="chart"
                    onClick={() => (previewOnly ? login() : openList(item))}
                  >
                    <Art track={item} />
                    <div className="chart-copy">
                      <strong>{item.name}</strong>
                      {item.music?.slice(0, 3).map((track, j) => (
                        <div key={track.id}>
                          <b>{j + 1}</b>
                          <span>{track.title}</span>
                        </div>
                      ))}
                    </div>
                    <Play
                      className="chart-play"
                      size={17}
                      fill="currentColor"
                    />
                  </button>
                ))}
              </div>
            </>
          )}
          {homeRows.length > 0 && (
            <>
              <div className="section-title">
                <h2>{t("接下来听", "Up next")}</h2>
                <button onClick={() => go("radio")}>
                  {t("查看全部", "See all")}
                  <ChevronRight />
                </button>
              </div>
              {renderTracks(homeRows.slice(0, 10), true, homeRows)}
            </>
          )}
        </>
      )}
    </>
  );
}
