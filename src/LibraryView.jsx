import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowDownWideNarrow, ArrowUpWideNarrow, FolderOpen, FolderPlus, Music2, Search, X } from "lucide-react";
import { useUI, Icon } from "./ui";
import { Picker } from "./Picker";
import { desktop, win } from "./platform";
import { android } from "./androidBridge.mjs";
import { audioExtension, droppedAudio, orderTracks, timeSummary } from "./libraryView.mjs";
import "./libraryView.css";

const views = new WeakMap();
const empty = { query: "", sort: "original", reversed: false, format: "" };

function useDrop(enabled, onFiles, notify, t) {
  const [dragging, drag] = useState(false);
  const handler = useRef(null);
  handler.current = onFiles;
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const allowed = () => !document.querySelector("dialog[open],.immersive,.lyric-stage,.drawer,.track-popover");
    if (desktop) {
      const subscription = win.onDragDropEvent(({payload}) => {
        if (!live) return;
        if (payload.type === "enter") drag(allowed());
        if (payload.type === "leave" || payload.type === "drop") drag(false);
        if (payload.type === "drop" && allowed()) handler.current([]);
      });
      subscription.catch(() => {});
      return () => {
        live = false;
        subscription.then(off => off()).catch(() => {});
      };
    }
    const over = event => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = allowed() ? "copy" : "none";
      drag(allowed());
    };
    const exit = event => { if (!event.relatedTarget) drag(false); };
    const drop = async event => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      drag(false);
      if (!allowed()) return;
      try {
        const audio = (await droppedAudio(event.dataTransfer)).filter(f => /\.(mp3|m4a|aac|flac|ogg|opus|wav|webm)$/i.test(f.name));
        if (!live) return;
        if (audio.length) handler.current(audio);
        else notify(t("没有找到支持的音频文件", "No supported audio files found"));
      } catch {
        if (live) notify(t("无法读取拖入的文件，请使用导入按钮", "Could not read the drop. Choose files instead."));
      }
    };
    window.addEventListener("dragover",over);
    window.addEventListener("dragleave",exit);
    window.addEventListener("drop",drop);
    return () => {
      live = false;
      window.removeEventListener("dragover",over);
      window.removeEventListener("dragleave",exit);
      window.removeEventListener("drop",drop);
    };
  }, [enabled, notify, t]);
  return dragging && enabled;
}

function LocalStart({ busy, pick, pickFolder, connect, verified }) {
  const { t } = useUI();
  return <section className="local-welcome">
    <div className="local-copy">
      <h1>{t("本地音乐", "Local music")}</h1>
      <p>{t("把音乐文件或文件夹拖到这里，也可以从电脑中选择。", "Drop music or folders here, or choose them on your computer.")}</p>
      <div className="actions-line">
        <button className="primary" disabled={busy} onClick={pick}><Music2 size={17}/>{t("导入音乐","Import music")}</button>
        <button className="secondary" disabled={busy} onClick={pickFolder}><FolderOpen size={17}/>{t("导入文件夹","Import folder")}</button>
      </div>
      <small>{t("包含子文件夹，原文件保留在电脑上。","Includes subfolders. Original files stay on your computer.")}</small>
      {!verified && <button className="link" onClick={connect}>{t("登录并关联音乐平台", "Sign in and connect services")}</button>}
    </div>
    <div className="local-sleeves" aria-hidden="true">
      <div className="local-platter"><i/></div>
      <div className="local-jacket"><i/></div>
    </div>
  </section>;
}

function Progress({value}) {
  const {t} = useUI();
  return <div className="local-progress" role="status">
    <span>{value?.total ? t("正在读取音乐信息", "Reading music details") : t("正在查找音乐文件", "Looking for music")}</span>
    {value?.total > 0 && <span>{value.done} / {value.total}</span>}
    <progress aria-label={t("导入进度", "Import progress")} max={value?.total || 1} value={value?.total ? value.done : undefined}/>
  </div>;
}

export function LibraryView({entry, tracks, ready, importing, progress, importMusic, pick, pickFolder, connect, verified, notify, children}) {
  const { t } = useUI();
  const local = entry.page === "local";
  const enabled = !android && ready;
  const [view,setView] = useState(() => views.get(entry) || empty);
  const input = useRef(null);
  const dragging = useDrop(enabled && local && !importing, files => importMusic(files, null, false, false, true), notify, t);
  const update = patch => {
    const next = {...view,...patch};
    views.set(entry,next);
    setView(next);
  };
  const formats = useMemo(() => enabled && local ? Array.from(new Set(tracks.map(audioExtension).filter(Boolean))).sort() : [],[enabled,local,tracks]);
  const format = formats.includes(view.format) ? view.format : "";
  const query = useDeferredValue(view.query);
  const rows = useMemo(() => enabled ? orderTracks(tracks,{...view,query,format}) : tracks,
    [tracks,enabled,query,view.sort,view.reversed,format]);
  const summary = useMemo(() => enabled ? timeSummary(tracks,t) : "",[tracks,enabled,t]);
  if (!enabled) return children(tracks,null);
  const filtered = !!query.trim() || !!format;
  const options = [
    ["original",local ? t("导入顺序","Import order") : t("原始顺序","Original order")],
    ["title",t("歌曲名称","Title")],["artist",t("歌手","Artist")],
    ["album",t("专辑","Album")],["duration",t("时长","Duration")],
  ].map(([value,label])=>({value,label}));
  const column = key => {
    const active = view.sort === key;
    const option = options.find(o => o.value === key);
    return <button className={"list-sort by-" + key} aria-pressed={active}
      title={t("按" + option.label + "排序", "Sort by " + option.label)}
      onClick={()=>update({sort:key,reversed:active ? !view.reversed : false})}>
      {option.label}
      {active && (view.reversed ? <ArrowDown size={13}/> : <ArrowUp size={13}/>)}
    </button>
  };
  const body = tracks.length ? <>
    <div className="library-controls">
      <label className="library-find">
        <Search size={16} />
        <input ref={input} aria-label={t("在列表中查找","Find in list")} maxLength={160}
          placeholder={t("搜索列表中的歌曲、歌手或专辑","Filter by title, artist or album")}
          value={view.query} onChange={e=>update({query:e.target.value})}
          onKeyDown={e=>{
            if(e.nativeEvent.isComposing || e.key!=="Escape")return;
            e.stopPropagation();e.preventDefault();
            if(view.query)update({query:""});else e.currentTarget.blur();
          }}/>
        {view.query && <Icon label={t("清除筛选文字","Clear search")} onClick={()=>{update({query:""});input.current.focus();}}><X /></Icon>}
      </label>
      {filtered && <div className="library-summary" aria-live="polite">
        <span>{rows.length} / {tracks.length}{t(" 首歌曲"," tracks")}</span>
        <button onClick={()=>{update({query:"",format:""});input.current?.focus();}}>{t("清除筛选","Clear filters")}</button>
      </div>}
      <div className="library-order">
        {formats.length>1 && <Picker label={t("文件格式","Format")} className="library-format" value={format}
          options={[{value:"",label:t("全部格式","All formats")},...formats.map(value=>({value,label:value}))]}
          onChange={format=>update({format})} />}
        <Picker label={t("列表排序","Sort list")} options={options} value={view.sort} onChange={sort=>update({sort,reversed:false})}/>
        <Icon label={view.reversed?t("切换为升序","Sort ascending"):t("切换为降序","Sort descending")}
          onClick={()=>update({reversed:!view.reversed})}>
          {view.reversed?<ArrowDownWideNarrow/>:<ArrowUpWideNarrow/>}
        </Icon>
      </div>
    </div>
    <div className="library-columns" role="group" aria-label={t("歌曲列表排序","Sort tracks")}>
      {column("title")}{column("artist")}{column("album")}<i aria-hidden="true"/>{column("duration")}<i aria-hidden="true"/>
    </div>
  </> : null;
  return <>
    {dragging && <div className="local-drop-hint" role="status"><FolderPlus size={32}/><strong>{t("松开以导入本地音乐","Drop to add local music")}</strong></div>}
    {local && importing && <Progress value={progress}/>}
    {local && !tracks.length
      ? <LocalStart {...{pick,pickFolder,connect,verified}} busy={importing}/>
      : children(rows,body,summary)}
  </>;
}
