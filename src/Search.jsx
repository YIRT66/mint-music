import { SlidingGroup } from "./SlidingGroup";
import { matches, keyFor, labelKey } from "./shortcuts.mjs";
import { useState, useRef, useMemo, useEffect, useId } from "react";
import {
  ArrowUpLeft,
  Search as Magnify,
  Clock3,
  X,
  Trash2,
  LoaderCircle,
  ListMusic,
  Play,
} from "lucide-react";
import { parseBili, biliRequest, asTrack } from "./bili.mjs";
import { formatTime } from "./lyrics.mjs";
import { api } from "./platform";
import {
  ArtistGrid,
  ArtistMatch,
  groupByAlbum,
  searchCatalog,
} from "./Catalog";
import { Albums } from "./Library";
import { searchPage } from "./cache";
import { paths, clean, load, save, unique } from "./core.mjs";
import { useUI, Icon, Art } from "./ui";

export function SearchField({
  bili = false,
  query,
  changeQuery,
  submit,
  tracks,
  owner,
  enabled,
  search,
  openList,
  play,
  recent,
}) {
  const { t, prefs, sourceLabel } = useUI(),
    source = prefs.source;
  const [focused, focus] = useState(false),
    [composition, compose] = useState(false),
    [hits, setHits] = useState([]),
    [remote, setRemote] = useState([]),
    [index, setIndex] = useState(-1);
  const key = "search." + owner + "." + (bili ? "bilibili" : source);
  const [history, setHistory] = useState(() => load(key, []));
  const suggestions = useMemo(() => new Map(), [key]);
  const input = useRef(null),
    box = useRef(null),
    id = useId();
  const term = query.trim();
  useEffect(() => {
    setHistory(load(key, []));
    setRemote([]);
    setHits([]);
    focus(false);
  }, [key]);
  useEffect(() => {
    const keydown = (e) => {
      if (
        matches(e, prefs, "search") &&
        !e.repeat &&
        !e.isComposing &&
        !e.target.closest("input,textarea,[contenteditable]") &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        input.current.focus();
        input.current.select();
        focus(true);
      }
    };
    const outside = (e) => {
      if (!box.current?.contains(e.target)) focus(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keydown);
    };
  }, [prefs.shortcuts]);
  useEffect(() => {
    let live = true;
    setIndex(-1);
    setHits([]);
    if (!focused || composition || !term || bili || parseBili(term)) return;
    search.find(term, 4, false).then((rows) => {
      if (live) setHits(rows);
    });
    return () => {
      live = false;
    };
  }, [term, focused, composition, search, bili]);
  useEffect(() => {
    setRemote([]);
    if (
      !term ||
      bili ||
      !focused ||
      composition ||
      source === "local" ||
      !enabled ||
      parseBili(term)
    )
      return;
    const saved = suggestions.get(term);
    if (saved && Date.now() - saved.at < 120000) {
      setRemote(saved.rows);
      return;
    }
    const prefix = [...suggestions.entries()]
      .reverse()
      .find(([q, s]) => term.startsWith(q) && Date.now() - s.at < 120000);
    if (prefix)
      setRemote(
        prefix[1].rows.filter((text) => clean(text).includes(clean(term))),
      );
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api(
          paths.suggest(source, term),
          undefined,
          "GET",
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const rows = [
          ...new Set(
            (data.items || []).filter((x) => typeof x === "string" && x.trim()),
          ),
        ].slice(0, 5);
        if (suggestions.size >= 64)
          suggestions.delete(suggestions.keys().next().value);
        suggestions.set(term, { rows, at: Date.now() });
        setRemote(rows);
      } catch {
        /* 联想服务不可用时仍能使用曲库索引 */
      }
    }, 105);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, focused, composition, source, enabled, suggestions, bili]);
  const options = useMemo(() => {
    if (!focused || composition) return [];
    if (bili || parseBili(term)) {
      if (term) return [{ text: term }];
      if (!history.length)
        return ["音乐现场", "钢琴", "翻唱", "演唱会"].map((text) => ({ text }));
    }
    if (!term)
      return history.length
        ? history.map((text) => ({ text, history: true }))
        : (recent.length ? recent : tracks)
            .slice(0, 5)
            .map((track) => ({ text: track.title, track }));
    const rows = hits.map((track) => ({ text: track.title, track }));
    for (const list of search.lists(term, 2))
      rows.push({ text: list.name, list });
    const titles = new Set(rows.map((row) => clean(row.text)));
    for (const text of remote)
      if (!titles.has(clean(text))) rows.push({ text });
    if (!rows.length) rows.push({ text: term });
    return rows.slice(0, 8);
  }, [
    focused,
    composition,
    term,
    history,
    tracks,
    recent,
    hits,
    remote,
    search,
    bili,
  ]);
  function end() {
    focus(false);
    input.current.blur();
    setIndex(-1);
  }
  function run(row) {
    const value = (row?.text || term).trim();
    if (!value) return;
    const next = [
      value,
      ...history.filter((q) => clean(q) !== clean(value)),
    ].slice(0, 8);
    save(key, next);
    setHistory(next);
    end();
    if (row?.track) {
      play(row.track, hits.length ? hits : tracks);
      return;
    }
    if (row?.list) {
      openList(row.list);
      return;
    }
    changeQuery(value);
    submit(value);
  }
  const open = focused && options.length > 0;
  return (
    <div
      ref={box}
      className={"search" + (focused ? " engaged" : "")}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) focus(false);
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!composition) run(options[index]);
        }}
      >
        <Magnify size={19} />
        <input
          ref={input}
          maxLength={200}
          aria-label={t("搜索", "Search")}
          autoComplete="off"
          aria-autocomplete="list"
          aria-controls={open ? id : undefined}
          aria-activedescendant={
            open && index >= 0 ? id + "-" + index : undefined
          }
          placeholder={
            bili
              ? t(
                  "搜索哔哩哔哩，或粘贴视频链接、BV 号",
                  "Search Bilibili or paste a video URL / BV ID",
                )
              : t("搜索歌曲、歌手或歌单", "Songs, artists or playlists")
          }
          value={query}
          onFocus={() => focus(true)}
          onClick={() => focus(true)}
          onChange={(e) => {
            changeQuery(e.target.value);
            focus(true);
          }}
          onCompositionStart={() => compose(true)}
          onCompositionEnd={() => compose(false)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              e.stopPropagation();
              end();
            }
            if (options.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
              e.preventDefault();
              const next =
                index < 0
                  ? e.key === "ArrowUp"
                    ? options.length - 1
                    : 0
                  : (index + (e.key === "ArrowUp" ? -1 : 1) + options.length) %
                    options.length;
              setIndex(next);
              document
                .getElementById(id + "-" + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {query ? (
          <Icon
            label={t("清空搜索", "Clear search")}
            onClick={() => {
              changeQuery("");
              input.current.focus();
            }}
          >
            <X />
          </Icon>
        ) : (
          <kbd>{labelKey(keyFor(prefs, "search"))}</kbd>
        )}
      </form>
      {open && (
        <div
          className="suggestions"
          id={id}
          role="listbox"
          aria-label={t("搜索建议", "Suggestions")}
          onMouseDown={(e) => e.preventDefault()}
        >
          <header>
            {(bili || parseBili(term)) && (term || !history.length)
              ? t("哔哩哔哩", "Bilibili")
              : term
                ? sourceLabel(source)
                : history.length
                  ? t("搜索历史", "Recent searches")
                  : recent.length
                    ? t("最近播放", "Recently played")
                    : t("曲库速选", "Quick picks")}
            {!term && !!history.length && (
              <Icon
                label={t("清空历史", "Clear history")}
                onClick={() => {
                  save(key, []);
                  setHistory([]);
                  setIndex(-1);
                }}
              >
                <Trash2 />
              </Icon>
            )}
          </header>
          {options.map((row, i) => (
            <button
              key={row.track?.id || row.list?.id || row.text + i}
              id={id + "-" + i}
              role="option"
              aria-selected={i === index}
              className={i === index ? "highlight" : ""}
              onClick={() => run(row)}
            >
              {row.track ? (
                <Art track={row.track} />
              ) : row.list ? (
                <ListMusic />
              ) : row.history ? (
                <Clock3 />
              ) : (
                <Magnify />
              )}
              <span>{row.text}</span>
              {row.track ? (
                <>
                  <small>{row.track.artist}</small>
                  <Play />
                </>
              ) : (
                <ArrowUpLeft />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Results(props) {
  const { prefs } = useUI();
  const [tab, setTab] = useState(props.initialTab || "songs");
  // 歌单和歌曲使用不同数据结构，切换时清空上一次请求和滚动观察器。
  return (
    <ResultPage
      key={JSON.stringify([prefs.source, props.term, tab])}
      {...props}
      tab={tab}
      setTab={(v) => {
        setTab(v);
        props.onTab?.(v);
      }}
    />
  );
}
function ResultPage({
  openMV,
  tab,
  setTab,
  term,
  search,
  openArtist,
  openAlbum,
  renderTracks,
  openList,
  ready,
  login,
}) {
  const { prefs, t } = useUI(),
    source = prefs.source;
  const [retry, setRetry] = useState(0),
    [state, setState] = useState({ rows: [], page: 0 });
  const version = useRef(0),
    pending = useRef(false),
    sentinel = useRef(null);
  const local = source === "local",
    songs = tab !== "lists";
  const [localRows, setLocalRows] = useState(null);
  const controller = useRef(null);
  useEffect(() => {
    let live = true;
    if (tab === "mv") return;
    if (songs)
      search.find(term, local ? 5000 : 20, local).then((rows) => {
        if (live) setLocalRows(rows);
      });
    else setLocalRows(search.lists(term));
    return () => {
      live = false;
    };
  }, [search, term, songs, local]);
  async function request(page, id) {
    pending.current = true;
    setState((old) => ({ ...old, error: "", busy: true }));
    try {
      const direct =
        source === "netease" &&
        (tab === "albums" || tab === "artists") &&
        (!page || state.direct);
      const catalog = direct ? await searchCatalog(term, tab, page) : null;
      if (id !== version.current) return;
      if (page && direct && !catalog)
        throw Error(t("暂时无法读取下一页", "Cannot load next page"));
      const data =
        catalog ||
        (await searchPage(
          source,
          term,
          page,
          !songs,
          controller.current.signal,
        ));
      if (id !== version.current) return;
      const batch = (songs && !catalog ? data.music : data.items) || [];
      const known = new Set(state.rows.map((row) => row.id));
      setState((old) => ({
        rows: unique(page ? [...old.rows, ...batch] : batch),
        direct: !!catalog,
        page,
        more:
          songs &&
          !!batch.length &&
          data.hasMore !== false &&
          (!page || batch.some((t) => !known.has(t.id))),
        busy: false,
      }));
    } catch (e) {
      if (id === version.current)
        setState((old) => ({ ...old, busy: false, error: e.message }));
    } finally {
      if (id === version.current) pending.current = false;
    }
  }
  useEffect(() => {
    const id = ++version.current;
    setState({ rows: [], page: 0 });
    pending.current = false;
    controller.current = new AbortController();
    if (tab !== "mv" && !local && ready) request(0, id);
    return () => {
      controller.current.abort();
      version.current++;
    };
  }, [term, songs, source, ready, retry]);
  useEffect(() => {
    if (!state.more || state.busy || state.error || !sentinel.current) return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !pending.current)
          request(state.page + 1, version.current);
      },
      { rootMargin: "150px" },
    );
    obs.observe(sentinel.current);
    return () => obs.disconnect();
  }, [state, source]);
  const rows =
    !local && (state.direct || state.rows.length)
      ? state.rows
      : localRows || [];
  return (
    <>
      <h1 className="page-title">{term}</h1>
      <SlidingGroup className="tabs">
        {["songs", "artists", "albums", "lists", "mv"]
          .filter((id) => !prefs.guestMode || id !== "mv")
          .map((v, i) => (
            <button key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>
              {
                [
                  t("歌曲", "Songs"),
                  t("歌手", "Artists"),
                  t("专辑", "Albums"),
                  t("歌单", "Playlists"),
                  "MV",
                ][i]
              }
            </button>
          ))}
      </SlidingGroup>
      {tab === "mv" ? (
        <MVResults term={term} open={openMV} />
      ) : !local && !ready ? (
        <div className="empty">
          <button className="primary" onClick={login}>
            {t("登录后搜索在线音乐", "Sign in to search online")}
          </button>
        </div>
      ) : (
        <>
          {tab === "songs" ? (
            <>
              <ArtistMatch term={term} rows={rows} open={openArtist} />
              {renderTracks(rows)}
            </>
          ) : tab === "artists" ? (
            <ArtistGrid rows={rows} term={term} open={openArtist} />
          ) : tab === "albums" ? (
            <Albums
              items={state.direct ? rows : groupByAlbum(rows)}
              open={openAlbum}
            />
          ) : (
            <Albums items={rows} open={openList} />
          )}
          {state.busy || (!localRows && !rows.length && !state.error) ? (
            <div className="empty">
              <LoaderCircle className="loading" />
            </div>
          ) : state.error ? (
            <div className="empty">
              {state.error}
              <button
                className="link"
                onClick={() =>
                  state.rows.length
                    ? request(state.page + 1, version.current)
                    : setRetry((x) => x + 1)
                }
              >
                {t("重试", "Retry")}
              </button>
            </div>
          ) : !rows.length ? (
            <div className="empty">
              {t(
                "没有匹配的结果，试试其他关键词。",
                "No matches. Try another search.",
              )}
            </div>
          ) : null}
          <div ref={sentinel} />
        </>
      )}
    </>
  );
}
function MVResults({ term, open }) {
  const { t } = useUI();
  const [state, set] = useState({ rows: [], busy: true, page: 0 }),
    [retry, refresh] = useState(0);
  const [page, go] = useState(1);
  useEffect(() => {
    let live = true;
    set((v) => ({ ...v, busy: true, error: "" }));
    const query = /\bmv\b/i.test(term) ? term : term + " MV";
    biliRequest("search", query, page, !!retry)
      .then((data) => {
        if (!live) return;
        const batch = data.map((row) => asTrack(row)).filter((x) => x.bvid);
        set((v) => {
          const rows = unique([...v.rows, ...batch]);
          return {
            rows,
            busy: false,
            page,
            more:
              page < 50 && batch.length >= 16 && rows.length > v.rows.length,
          };
        });
      })
      .catch((e) => {
        if (live) set((v) => ({ ...v, busy: false, error: e.message }));
      });
    return () => {
      live = false;
    };
  }, [term, page, retry]);
  return (
    <section className="mv-results">
      <h3>{t("哔哩哔哩 · 音乐视频", "Bilibili · Music videos")}</h3>
      <div className="mv-grid">
        {state.rows.map((x) => (
          <button key={x.id} onClick={() => open(x.bvid)}>
            <div>
              <Art track={x} decoding="async" />
              <time>{formatTime(x.duration)}</time>
            </div>
            <strong>{x.title}</strong>
            <small>{x.artist}</small>
          </button>
        ))}
      </div>
      <div className="empty">
        {state.busy ? (
          <LoaderCircle className="loading" />
        ) : state.error ? (
          <>
            <span>{state.error}</span>
            <button className="link" onClick={() => refresh((r) => r + 1)}>
              {t("重试", "Retry")}
            </button>
          </>
        ) : state.more ? (
          <button className="link" onClick={() => go(page + 1)}>
            {t("加载更多", "Load more")}
          </button>
        ) : !state.rows.length ? (
          t("没有找到相关 MV", "No MVs found")
        ) : null}
      </div>
    </section>
  );
}
