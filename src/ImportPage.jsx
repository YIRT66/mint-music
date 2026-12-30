import "./importPage.css";
import { SlidingGroup } from "./SlidingGroup";
import { useState, useRef, useEffect } from "react";
import {
  FileUp,
  Check,
  Download,
  FolderOpen,
  LoaderCircle,
  RefreshCw,
  ArrowDownToLine,
  ChevronRight,
  Pencil,
  Heart,
} from "lucide-react";
import { Art, Icon, SourceIcon, useUI } from "./ui";
import { sources, unique } from "./core.mjs";
import { localRequest, usesLocalNetease } from "./netease";
import {
  collectList,
  mergeImport,
  parseFile,
  completePlaylist,
  importSummary,
} from "./imports.mjs";
import { getPlaylist, platformLibrary } from "./cache";
import { Picker } from "./Picker";
export function ImportPage({
  library,
  initialProvider,
  initialScope = "all",
  cloud,
  tracks,
  go,
  owner,
  verified,
  statuses,
  connect,
  notify,
  openImported,
  pick,
  pickFolder,
  guest,
}) {
  const { t, prefs, sourceLabel } = useUI();
  const online = Object.keys(sources).slice(1);
  const linked = (id) =>
    statuses.some((s) => s.id === id && (s.authenticated ?? s.connected));
  const [mode, setMode] = useState(guest ? "file" : "platform"),
    [provider, setProvider] = useState(
      initialProvider ||
        (prefs.source === "local"
          ? online.find(linked) || "bodian"
          : prefs.source),
    );
  const [sheets, setSheets] = useState([]),
    [scope, setScope] = useState(initialScope),
    [asLiked, setAsLiked] = useState(false),
    [picked, setPicked] = useState(new Set()),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [progress, setProgress] = useState(null),
    [result, setResult] = useState(null),
    [warnings, setWarnings] = useState([]);
  const [file, setFile] = useState(null),
    [edit, setEdit] = useState(null);
  const input = useRef(),
    version = useRef(0);
  const connected = verified && linked(provider),
    busy = !!progress;
  const categories = [
    ["all", t("全部", "All")],
    ["liked", t("我喜欢的歌曲", "Liked songs")],
    ["created", t("自建歌单", "Created")],
    ["collected", t("收藏歌单", "Saved")],
  ];
  const list =
    scope === "all" ? sheets : sheets.filter((s) => s.kind === scope);
  const selected = list.filter((s) => picked.has(String(s.id)));
  const choose = (key, s = sheets) => {
    setScope(key);
    setAsLiked(false);
    setPicked(
      new Set(
        s
          .filter((x) => key === "all" || x.kind === key)
          .map((x) => String(x.id)),
      ),
    );
  };
  async function load(force = false) {
    const job = ++version.current;
    setSheets([]);
    setError("");
    setResult(null);
    setWarnings([]);
    setLoading(false);
    setProgress(null);
    if (!connected || mode !== "platform") return;
    setLoading(true);
    try {
      const r = await platformLibrary(provider, force);
      if (job !== version.current) return;
      const rows = r.items || [];
      setSheets(rows);
      choose(force ? scope : initialScope, rows);
      setWarnings(r.warnings || []);
    } catch (e) {
      if (job === version.current) setError(e.message);
    } finally {
      if (job === version.current) setLoading(false);
    }
  }
  useEffect(() => {
    load(initialScope === "liked");
    return () => {
      version.current++;
    };
  }, [mode, connected, provider, owner]);
  async function start() {
    if (!cloud.ready || !connected || !selected.length) return;
    const job = ++version.current,
      batch = { tracks: [], liked: [], playlists: [], warnings: [...warnings] };
    setError("");
    setResult(null);
    try {
      for (let i = 0; i < selected.length; i++) {
        const sheet = selected[i];
        setProgress({ n: i + 1, max: selected.length, name: sheet.name });
        try {
          let r = sheet.music?.length
            ? sheet
            : await getPlaylist(sheet, provider, true);
          if (
            provider === "netease" &&
            usesLocalNetease() &&
            r.trackIds?.length
          ) {
            r = await completePlaylist(
              r,
              async (ids) =>
                (await localRequest({ action: "details", id: ids.join(",") }))
                  .data,
              () => job === version.current,
            );
          }
          if (job !== version.current) return;
          if (r.stale)
            batch.warnings.push(sheet.name + " · 使用最近一次成功读取的歌单");
          collectList(
            batch,
            asLiked ? { ...sheet, kind: "liked" } : sheet,
            r,
            provider,
          );
        } catch (e) {
          if (job !== version.current) return;
          batch.warnings.push(sheet.name + " · " + e.message);
        }
      }
      if (!batch.tracks.length)
        throw Error(
          batch.warnings.join(" · ") ||
            t("未找到可导入歌曲", "No tracks found"),
        );
      batch.tracks = unique(batch.tracks);
      if (job !== version.current) return;
      const summary = importSummary(cloud.db, batch);
      cloud.change((prev) => mergeImport(prev, batch));
      await cloud.flush();
      if (job === version.current) setResult({ ...batch, ...summary });
    } catch (e) {
      if (job === version.current) setError(e.message);
    } finally {
      if (job === version.current) setProgress(null);
    }
  }
  function download(l) {
    const safeRows = l.ids
      .map((id) => tracks.find((t) => t.id === id))
      .filter(Boolean)
      .map(
        ({
          id,
          title,
          artist,
          album,
          provider,
          source,
          rid,
          mid,
          duration,
          artistId,
          albumId,
          cover,
        }) => ({
          id,
          title,
          artist,
          album,
          provider,
          source,
          rid,
          mid,
          duration,
          artistId,
          albumId,
          cover: cover?.startsWith("https:") ? cover : undefined,
        }),
      );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ name: l.name, tracks: safeRows }, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = l.name + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function upload(f) {
    if (!f) return;
    setFile(null);
    setError("");
    try {
      if (f.size > 4000000)
        throw Error(t("歌单文件太大", "Playlist too large"));
      setFile(parseFile(await f.text(), f.name, tracks));
    } catch (e) {
      setError(e.message);
    }
  }
  function saveFile() {
    const item = {
      id: crypto.randomUUID(),
      name: file.name.trim(),
      ids: file.rows.map((x) => x.id),
    };
    try {
      library.change((old) =>
        prefs.source === "local"
          ? { ...old, playlists: [...old.playlists, item] }
          : mergeImport(old, {
              tracks: file.rows,
              liked: [],
              playlists: [item],
            }),
      );
      go("playlist", item.id);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div className="settings import-page">
      <h1>{t("导入歌单", "Import playlists")}</h1>
      <SlidingGroup className="tabs">
        {[
          ["platform", t("平台曲库", "Music services")],
          ["file", t("从文件导入", "Import file")],
          ["manage", t("我的歌单", "My playlists")],
        ]
          .filter(([key]) => !guest || key !== "platform")
          .map(([key, label]) => (
            <button
              key={key}
              disabled={busy}
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
            >
              {label}
            </button>
          ))}
      </SlidingGroup>
      {mode === "platform" ? (
        <>
          <div className="setting-line">
            <h2>{t("选择平台", "Service")}</h2>
            <div className="push">
              <Picker
                className="option-picker"
                label={t("导入来源", "Import source")}
                value={provider}
                onChange={(v) => {
                  if (!busy) setProvider(v);
                }}
                options={online.map((id) => ({
                  value: id,
                  label: sourceLabel(id),
                  icon: <SourceIcon id={id} />,
                  disabled: busy,
                }))}
              />
            </div>
            {connected && (
              <Icon
                label={t("刷新歌单", "Refresh")}
                disabled={loading || busy}
                onClick={() => load(true)}
              >
                <RefreshCw />
              </Icon>
            )}
          </div>
          {!connected ? (
            <div className="import-empty">
              <SourceIcon id={provider} />
              <p>
                {t("请先连接", "Connect ")}
                {sourceLabel(provider)}
              </p>
              <button className="primary" onClick={connect}>
                {verified
                  ? t("管理音源", "Music accounts")
                  : t("登录薄荷音乐", "Sign in")}
              </button>
            </div>
          ) : loading ? (
            <div className="import-empty">
              <LoaderCircle className="loading" />
            </div>
          ) : result ? (
            <div className="import-empty">
              <Check size={32} />
              <h2>
                {cloud.error
                  ? t("已合并，等待同步", "Merged, sync pending")
                  : t("已合并到曲库", "Added to library")}
              </h2>
              {cloud.error && (
                <p className="error" role="alert">
                  {cloud.error}{" "}
                  <button className="link" onClick={cloud.retry}>
                    {t("重试同步", "Retry sync")}
                  </button>
                </p>
              )}
              {!!result.liked.length && (
                <p className="import-counts">
                  {t("新增喜欢", "New likes")} {result.added} ·{" "}
                  {t("已喜欢", "Already liked")} {result.existing}
                </p>
              )}
              <p>
                {result.tracks.length}
                {t(" 首歌曲", " tracks")} · {result.playlists.length}
                {t(" 个歌单", " playlists")}
              </p>
              {result.warnings.map((v, i) => (
                <p key={i} className="muted">
                  {v}
                </p>
              ))}
              <div className="actions-line">
                <button
                  className="primary"
                  onClick={() =>
                    openImported(
                      provider,
                      result.liked.length ? undefined : result.playlists[0]?.id,
                    )
                  }
                >
                  {result.liked.length
                    ? t("查看我喜欢的", "View liked songs")
                    : t("查看导入结果", "View library")}
                </button>
                <button className="secondary" onClick={() => setResult(null)}>
                  {t("继续导入", "Import more")}
                </button>
              </div>
            </div>
          ) : (
            <>
              <SlidingGroup className="segments">
                {categories.map(([key, label]) => (
                  <button
                    key={key}
                    disabled={busy}
                    aria-pressed={scope === key}
                    onClick={() => choose(key)}
                  >
                    {label}
                  </button>
                ))}
              </SlidingGroup>
              {scope === "liked" && list.length > 0 && (
                <p className="import-note">
                  {t(
                    "合并到薄荷音乐的「我喜欢的」，自动跳过重复歌曲。不会改动平台收藏。",
                    "Merge into Liked songs without duplicates. Your service library stays unchanged.",
                  )}
                </p>
              )}
              {scope !== "liked" && list.some((s) => s.kind !== "liked") && (
                <button
                  className="import-mode"
                  disabled={busy}
                  aria-pressed={asLiked}
                  onClick={() => setAsLiked(!asLiked)}
                >
                  <Heart size={17} fill={asLiked ? "currentColor" : "none"} />
                  {t(
                    "将所选歌单的歌曲导入「我喜欢的」",
                    "Import selected songs into Liked songs",
                  )}
                </button>
              )}
              {!!list.length && (
                <div
                  role="group"
                  className="import-selection"
                  aria-label={t("选择歌单", "Select playlists")}
                >
                  <div className="import-toolbar">
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() =>
                        selected.length === list.length
                          ? setPicked(new Set())
                          : setPicked(
                              new Set(list.map((item) => String(item.id))),
                            )
                      }
                    >
                      <i
                        className="import-check"
                        aria-hidden="true"
                        data-selected={selected.length > 0}
                      >
                        {selected.length === list.length ? (
                          <Check size={14} />
                        ) : selected.length ? (
                          <span />
                        ) : null}
                      </i>
                      {selected.length === list.length
                        ? t("取消全选", "Deselect all")
                        : t("全选", "Select all")}
                    </button>
                    <span className="import-total" aria-live="polite">
                      {selected.length} / {list.length}
                    </span>
                    {busy ? (
                      <>
                        <span className="push import-progress" role="status">
                          <span title={progress.name}>{progress.name}</span>
                          {progress.n} / {progress.max}
                        </span>
                        <button
                          className="secondary"
                          onClick={() => {
                            version.current++;
                            setProgress(null);
                          }}
                        >
                          {t("取消", "Cancel")}
                        </button>
                      </>
                    ) : (
                      <button
                        className="primary push"
                        disabled={!selected.length || !cloud.ready}
                        onClick={start}
                      >
                        <ArrowDownToLine size={16} />
                        {t("开始导入", "Import selected")}
                      </button>
                    )}
                  </div>
                  {list.map((s) => (
                    <button
                      role="checkbox"
                      aria-checked={picked.has(String(s.id))}
                      key={s.id}
                      className="sheet-row"
                      disabled={busy}
                      onClick={() => {
                        const ids = new Set(picked),
                          k = String(s.id);
                        if (ids.has(k)) ids.delete(k);
                        else ids.add(k);
                        setPicked(ids);
                      }}
                    >
                      <Art track={s} />
                      <span className="import-meta">
                        <span title={s.name}>{s.name}</span>
                        <small>
                          {categories.find(([key]) => key === s.kind)?.[1]}
                          {s.count != null
                            ? " · " + s.count + t(" 首", " tracks")
                            : ""}
                        </small>
                      </span>
                      <i
                        className="push import-check"
                        aria-hidden="true"
                        data-selected={picked.has(String(s.id))}
                      >
                        {picked.has(String(s.id)) && <Check size={15} />}
                      </i>
                    </button>
                  ))}
                </div>
              )}
              {!list.length && !error && (
                <p className="muted">
                  {scope === "liked" && sheets.length ? (
                    <>
                      {t(
                        "平台未标记喜欢列表。可从全部歌单中指定要导入的歌曲。",
                        "No likes list was identified. Choose a playlist instead.",
                      )}
                      <button
                        className="link"
                        onClick={() => {
                          choose("all");
                          setPicked(new Set());
                          setAsLiked(true);
                        }}
                      >
                        {t("手动选择歌单", "Choose a playlist")}
                      </button>
                    </>
                  ) : (
                    t("平台没有返回这类歌单", "No playlists in this category")
                  )}
                </p>
              )}
              {warnings.map((v, i) => (
                <p key={i} className="muted">
                  {v}
                </p>
              ))}
            </>
          )}
        </>
      ) : mode === "file" ? (
        <div className="auth">
          <p className="muted">
            {t(
              "按歌曲名和歌手匹配当前曲库，支持 JSON、M3U、M3U8、TXT。",
              "Match titles and artists in this library from JSON, M3U, M3U8 or TXT.",
            )}
          </p>
          <input
            hidden
            type="file"
            ref={input}
            accept=".json,.txt,.m3u,.m3u8"
            onChange={(e) => {
              upload(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <div className="actions-line">
            <button className="secondary" onClick={() => input.current.click()}>
              <FileUp size={17} />
              {t("选择歌单文件", "Choose playlist file")}
            </button>
            {prefs.source === "local" && (
              <button className="secondary" onClick={pick}>
                <FolderOpen size={17} />
                {t("导入本地音乐", "Add local music")}
              </button>
            )}
            {prefs.source === "local" && (
              <button className="secondary" onClick={pickFolder}>
                <FolderOpen size={17} />
                {t("导入文件夹", "Import folder")}
              </button>
            )}
          </div>
          {file && (
            <>
              <input
                aria-label={t("歌单名称", "Playlist name")}
                value={file.name}
                maxLength={80}
                onChange={(e) => setFile({ ...file, name: e.target.value })}
              />
              <p>
                {t("已匹配 ", "Matched ")}
                {file.rows.length} · {t("未匹配 ", "Unmatched ")}
                {file.missing.length}
              </p>
              {file.missing.length > 0 && (
                <p className="muted">{file.missing.slice(0, 12).join("、")}</p>
              )}
              <button
                className="primary"
                disabled={
                  !file.rows.length || !file.name.trim() || !library.ready
                }
                onClick={saveFile}
              >
                {t("保存歌单", "Save playlist")}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {!library.db.playlists.length && (
            <p className="muted">{t("还没有自建歌单", "No playlists yet")}</p>
          )}
          {library.db.playlists.map((l) => (
            <div key={l.id} className="inline sheet-row">
              {edit?.id === l.id ? (
                <form
                  className="inline auth"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!edit.name.trim()) return;
                    library.change((db) => ({
                      ...db,
                      playlists: db.playlists.map((x) =>
                        x.id === l.id ? { ...x, name: edit.name.trim() } : x,
                      ),
                    }));
                    setEdit(null);
                    notify(t("歌单已更新", "Playlist updated"));
                  }}
                >
                  <input
                    autoFocus
                    maxLength={80}
                    value={edit.name}
                    onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                  />
                  <button className="link">{t("保存", "Save")}</button>
                  <button
                    type="button"
                    className="link"
                    onClick={() => setEdit(null)}
                  >
                    {t("取消", "Cancel")}
                  </button>
                </form>
              ) : (
                <>
                  <button
                    className="tool-title"
                    onClick={() => go("playlist", l.id)}
                  >
                    <Art track={tracks.find((t) => t.id === l.ids[0]) || l} />
                    {l.name}
                    <ChevronRight size={14} />
                  </button>
                  <Icon
                    label={t("重命名", "Rename")}
                    onClick={() => setEdit(l)}
                  >
                    <Pencil />
                  </Icon>
                  <Icon
                    label={t("导出歌单", "Export") + " " + l.name}
                    onClick={() => download(l)}
                  >
                    <Download />
                  </Icon>
                </>
              )}
            </div>
          ))}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
