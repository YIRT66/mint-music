import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  MessageCircle,
  ThumbsUp,
  Send,
  ArrowUpRight,
  LoaderCircle,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Art, Icon, useUI } from "./ui";
import { api, desktop } from "./platform";
import { sourceOf } from "./core.mjs";
import client from "../config/client.json";
import "./songComments.css";
const names = {
  mint: "薄荷",
  netease: "网易云音乐",
  qq: "QQ 音乐",
  kugou: "酷狗音乐",
};
const route = "/v1/mobile/music/comments";
export function SongComments({ track, close, openUser, play }) {
  const { t } = useUI(),
    [groups, change] = useState({}),
    [filter, filterBy] = useState("all"),
    [sort, sortBy] = useState("hot"),
    [text, write] = useState(""),
    [reply, setReply] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [deleting, confirm] = useState(null);
  const ref = useRef(null),
    requests = useRef({}),
    area = useRef(null);
  const song = {
    provider: sourceOf(track),
    title: track.title,
    artist: track.artist,
    rid: track.rid,
    albumAudioId: track.albumAudioId,
    duration: track.duration,
  };
  async function load(source, page = 0) {
    const id = Symbol();
    requests.current[source] = id;
    change((old) => ({
      ...old,
      [source]: { ...old[source], loading: true, error: false },
    }));
    try {
      const result = await api(route, {
        source,
        track: song,
        op: "list",
        page,
        hot: sort === "hot",
      });
      if (requests.current[source] !== id) return;
      change((old) => ({
        ...old,
        [source]: {
          page,
          more: result.more,
          items: [
            ...(page ? old[source]?.items || [] : []),
            ...(result.items || []),
          ],
        },
      }));
    } catch {
      if (requests.current[source] === id)
        change((old) => ({
          ...old,
          [source]: { ...old[source], loading: false, error: true },
        }));
    }
  }
  useEffect(() => {
    for (const s of Object.keys(names)) load(s);
    return () => {
      requests.current = {};
    };
  }, []);
  useEffect(() => {
    if (groups.mint) load("mint");
  }, [sort]);
  const sources = filter === "all" ? Object.keys(names) : [filter];
  const rows = [
    ...new Map(
      sources
        .flatMap((s) => groups[s]?.items || [])
        .map((x) => [x.source + x.id, x]),
    ).values(),
  ].sort((a, b) => (sort === "hot" ? b.likes - a.likes : 0) || b.at - a.at);
  const waiting = sources.some((s) => !groups[s] || groups[s].loading);
  async function mutate(op, row) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(route, {
        source: "mint",
        track: song,
        op,
        id: row?.id,
        liked: !row?.liked,
        text: op === "send" ? text.trim() : undefined,
      });
      if (!area.current) return;
      if (op === "send") {
        write("");
        setReply(null);
        filterBy("mint");
        sortBy("new");
        area.current.scrollTop = 0;
      }
      confirm(null);
      if (op === "vote" || op === "delete")
        change((old) => ({
          ...old,
          mint: {
            ...old.mint,
            items: old.mint.items.flatMap((x) =>
              x.id !== row.id
                ? [x]
                : op === "delete"
                  ? []
                  : [
                      {
                        ...x,
                        liked: !x.liked,
                        likes: x.likes + (x.liked ? -1 : 1),
                      },
                    ],
            ),
          },
        }));
      else await load("mint");
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }
  async function profile(x) {
    if (x.source === "mint") {
      openUser({ id: x.uid, displayName: x.name, avatar: x.avatar });
      return;
    }
    try {
      if (desktop)
        await invoke("open_music_profile", { provider: x.source, uid: x.uid });
      else {
        const id = encodeURIComponent(x.uid);
        const url = {
          qq: "https://y.qq.com/n/ryqq/profile/" + id,
          netease: "https://music.163.com/#/user/home?id=" + id,
          kugou: "https://www.kugou.com/yy/user/home/" + id + ".html",
        }[x.source];
        if (url) window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch {
      setError("平台未提供可用主页");
    }
  }
  return (
    <aside
      className="song-discussion"
      id="song-discussion"
      aria-label={t("歌曲评论", "Comments")}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.isComposing) {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <header>
        <h2>{t("歌曲评论", "Comments")}</h2>
        <Icon label={t("关闭评论", "Close comments")} onClick={close}>
          <X size={18} />
        </Icon>
      </header>
      <div className="cm-song">
        <Art track={track} />
        <div>
          <strong>{track.title}</strong>
          <span>{track.artist}</span>
        </div>
        {play && (
          <button className="cm-play" onClick={play}>
            {t("播放这首", "Play song")}
          </button>
        )}
        <div className="cm-order">
          {[
            ["hot", "热门"],
            ["new", "最新"],
          ].map(([k, v]) => (
            <button
              key={k}
              aria-pressed={sort === k}
              onClick={() => {
                sortBy(k);
                area.current.scrollTop = 0;
              }}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <nav className="cm-sources" aria-label="评论来源">
        {Object.entries({ all: "全部", ...names }).map(([k, v]) => (
          <button
            key={k}
            aria-pressed={filter === k}
            onClick={() => {
              filterBy(k);
              area.current.scrollTop = 0;
            }}
          >
            {v}
          </button>
        ))}
      </nav>
      <div className="cm-feed" role="feed" aria-label="评论列表" ref={area}>
        {rows.map((x) => (
          <article key={x.source + x.id}>
            <button
              className="cm-avatar"
              disabled={!x.uid}
              aria-label={"查看 " + x.name + " 的主页"}
              onClick={() => profile(x)}
            >
              <UserRound size={17} />
              {x.avatar && (
                <img
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  alt=""
                  src={
                    x.source === "mint"
                      ? new URL(x.avatar, client.serverUrl).href
                      : x.avatar
                  }
                  onError={(e) => (e.currentTarget.hidden = true)}
                />
              )}
            </button>
            <div className="cm-main">
              <div className="cm-by">
                <button disabled={!x.uid} onClick={() => profile(x)}>
                  {x.name}
                  {x.uid && x.source !== "mint" && <ArrowUpRight size={12} />}
                </button>
                <small>{names[x.source]}</small>
              </div>
              <p>{x.content}</p>
              {x.reply && <blockquote>{x.reply}</blockquote>}
              <div className="cm-meta">
                <time>{x.at ? new Date(x.at).toLocaleDateString() : ""}</time>
                {x.mine && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      deleting === x.id ? mutate("delete", x) : confirm(x.id)
                    }
                  >
                    {deleting === x.id ? "确认删除" : <Trash2 size={14} />}
                  </button>
                )}
                {x.source === "mint" && (
                  <button
                    onClick={() => {
                      setReply(x);
                      ref.current?.focus();
                    }}
                  >
                    <MessageCircle size={15} />
                    回复
                  </button>
                )}
                <button
                  disabled={busy || x.source !== "mint"}
                  aria-pressed={!!x.liked}
                  onClick={() => mutate("vote", x)}
                >
                  <ThumbsUp size={15} />
                  {x.likes || "赞"}
                </button>
              </div>
            </div>
          </article>
        ))}
        {waiting && (
          <div className="cm-empty">
            <LoaderCircle className="loading" size={19} />
          </div>
        )}
        {!waiting && !rows.length && (
          <div className="cm-empty">
            {filter === "mint" || filter === "all"
              ? "还没有评论，来聊聊这首歌吧"
              : "未匹配到同版本评论"}
          </div>
        )}
        {sources
          .filter((s) => groups[s]?.error)
          .map((s) => (
            <button key={s} className="cm-more" onClick={() => load(s)}>
              {names[s]}暂不可用 · 重试
            </button>
          ))}
        {!waiting && sources.some((s) => groups[s]?.more) && (
          <button
            className="cm-more"
            onClick={() =>
              sources
                .filter((s) => groups[s]?.more)
                .forEach((s) => load(s, groups[s].page + 1))
            }
          >
            加载更多
          </button>
        )}
      </div>
      <form
        className="cm-compose"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) mutate("send", reply);
        }}
      >
        {reply && (
          <div>
            回复 {reply.name}
            <Icon label="取消回复" onClick={() => setReply(null)}>
              <X size={14} />
            </Icon>
          </div>
        )}
        {error && <small role="alert">{error}</small>}
        <div>
          <textarea
            maxLength={500}
            rows={2}
            ref={ref}
            value={text}
            placeholder="在薄荷发表你的评论…"
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.ctrlKey)
                e.currentTarget.form.requestSubmit();
            }}
          />
          <button
            type="submit"
            className="primary"
            aria-label="发表评论"
            disabled={busy || !text.trim()}
          >
            <Send size={17} />
          </button>
        </div>
      </form>
    </aside>
  );
}
