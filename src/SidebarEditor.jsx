import { SlidingGroup } from "./SlidingGroup";
import { useState } from "react";
import {
  PanelLeft,
  PanelLeftOpen,
  PanelLeftClose,
  Menu,
  AlignLeft,
  Star,
  Disc3,
  Music2,
  AudioLines,
  Headphones,
  House,
  RadioTower as Antenna,
  Bookmark,
  Cloud,
  Flame,
  Moon,
  Sparkles,
  Album,
  SquareMenu,
  LayoutPanelLeft,
} from "lucide-react";
import { useUI } from "./ui";
import {
  Compass,
  Radio,
  Orbit,
  TvMinimalPlay,
  UsersRound,
  Heart,
  History,
  FolderOpen,
  ListMusic,
  LibraryBig,
  Search,
  RadioTower,
  Wand2,
  Globe2,
  LayoutGrid,
  ListPlus,
  Plus,
  Minus,
  ArrowUp,
  ArrowDown,
  RotateCcw,
} from "lucide-react";

export const sideItems = [
  ["home", Compass, "发现", "Discover"],
  ["radio", Radio, "私人漫游", "Radio"],
  ["stage", Orbit, "歌词舞台", "Lyric stage"],
  ["bili", TvMinimalPlay, "哔哩哔哩", "Bilibili"],
  ["community", UsersRound, "薄荷社区", "Community"],
  ["liked", Heart, "我喜欢的", "Liked songs"],
  ["recent", History, "最近播放", "Recently played"],
  ["local", FolderOpen, "本地音乐", "Local music"],
  ["saved", ListMusic, "收藏歌单", "Saved playlists"],
  ["playlists", ListPlus, "我的歌单", "Playlists"],
  ["features", LayoutGrid, "更多功能", "More features"],
  ["library", LibraryBig, "管理与导入歌单", "Import playlists"],
  ["discover", Search, "歌手与专辑", "Artists and albums"],
  ["rooms", RadioTower, "一起听", "Listen together"],
  ["ai", Wand2, "智能找歌", "Smart search"],
  ["browser", Globe2, "内置浏览器", "Browser"],
];
const base = sideItems.slice(0, 11).map(([id]) => id);
const icons = {
  House,
  Star,
  Music2,
  Disc3,
  AudioLines,
  Headphones,
  Bookmark,
  Cloud,
  Flame,
  Moon,
  Sparkles,
  Album,
  Antenna,
  ...Object.fromEntries(sideItems.map(([id, I]) => [id, I])),
};
const toggles = {
  PanelLeft,
  PanelLeftOpen,
  PanelLeftClose,
  Menu,
  AlignLeft,
  SquareMenu,
  LayoutPanelLeft,
};
export function SidebarToggle({ prefs }) {
  const I = toggles[prefs.sideToggle] || PanelLeft;
  return <I />;
}
export function sidebarItems(prefs, collapsed = false) {
  const selected = Array.isArray(prefs.sidebarItems)
    ? prefs.sidebarItems
    : base;
  const map = new Map(sideItems.map((row) => [row[0], row]));
  return [...new Set(selected)]
    .map((id) => map.get(id))
    .filter(Boolean)
    .filter(([id]) => !collapsed || !prefs.compactHidden?.includes(id))
    .map(([id, I, ...labels]) => [
      id,
      (collapsed && icons[prefs.compactIcons?.[id]]) || I,
      ...labels,
    ]);
}
export function SidebarEditor() {
  const { prefs, t, update } = useUI();
  const [editing, edit] = useState(null);
  const rows = sidebarItems(prefs),
    ids = rows.map(([id]) => id);
  const save = (sidebarItems) => update({ sidebarItems });
  const swap = (index, delta) => {
    const next = ids.slice();
    next.splice(index + delta, 0, ...next.splice(index, 1));
    save(next);
  };
  function row([id, I, zh, en], i, selected) {
    const name = t(zh, en);
    const Icon = icons[prefs.compactIcons?.[id]] || I;
    const hidden = prefs.compactHidden || [];
    return (
      <div className="edit-entry" key={id}>
        <div className="nav-edit-row">
          {selected ? (
            <button
              className="edit-nav-icon"
              aria-expanded={editing === id}
              title={t("折叠图标 · ", "Compact icon · ") + name}
              onClick={() => edit(editing === id ? null : id)}
            >
              <Icon size={17} />
            </button>
          ) : (
            <I size={18} />
          )}
          <span>
            {name}
            {selected && hidden.includes(id) && <small> · 仅展开</small>}
          </span>
          {selected && (
            <>
              <button
                disabled={!i}
                title={t("上移", "Move up ") + name}
                onClick={() => swap(i, -1)}
              >
                <ArrowUp size={16} />
              </button>
              <button
                disabled={i === ids.length - 1}
                title={t("下移", "Move down ") + name}
                onClick={() => swap(i, 1)}
              >
                <ArrowDown size={16} />
              </button>
            </>
          )}
          <button
            className={selected ? "remove-entry" : "add-entry"}
            title={(selected ? t("移除", "Remove ") : t("添加", "Add ")) + name}
            onClick={() =>
              save(selected ? ids.filter((v) => v !== id) : [...ids, id])
            }
          >
            {selected ? <Minus size={16} /> : <Plus size={16} />}
          </button>
        </div>
        {selected && editing === id && (
          <SlidingGroup className="icon-bank">
            <button
              aria-pressed={!hidden.includes(id)}
              onClick={() =>
                update({
                  compactHidden: hidden.includes(id)
                    ? hidden.filter((x) => x !== id)
                    : [...hidden, id],
                })
              }
            >
              {hidden.includes(id) ? "折叠时隐藏" : "折叠时显示"}
            </button>
            {Object.entries(icons).map(([k, V]) => (
              <button
                key={k}
                title={k}
                aria-pressed={V === Icon}
                onClick={() =>
                  update({ compactIcons: { ...prefs.compactIcons, [id]: k } })
                }
              >
                <V size={17} />
              </button>
            ))}
          </SlidingGroup>
        )}
      </div>
    );
  }
  const rest = sideItems.filter(([id]) => !ids.includes(id));
  return (
    <section className="sidebar-editor">
      <strong>{t("侧栏收起按钮", "Collapse button")}</strong>
      <SlidingGroup className="icon-bank">
        {Object.entries(toggles).map(([k, V]) => (
          <button
            title={k}
            key={k}
            aria-pressed={(prefs.sideToggle || "PanelLeft") === k}
            onClick={() => update({ sideToggle: k })}
          >
            <V size={18} />
          </button>
        ))}
      </SlidingGroup>
      <p className="muted">
        {t(
          "点击下方图标，自定义侧栏折叠时的图标和可见性。",
          "Select an icon to customize the collapsed sidebar.",
        )}
      </p>
      <div className="nav-edit-head">
        <strong>
          {t("已显示", "Visible")} · {ids.length}
        </strong>
        <button
          onClick={() => {
            update({
              sidebarItems: base,
              compactIcons: {},
              compactHidden: [],
              sideToggle: "PanelLeft",
            });
            edit(null);
          }}
        >
          <RotateCcw size={14} />
          {t("恢复默认", "Reset")}
        </button>
      </div>
      <div className="nav-edit-group">
        {rows.map((x, i) => row(x, i, true))}
      </div>
      {!!rest.length && (
        <>
          <div className="nav-edit-head">
            <strong>{t("可添加", "Available")}</strong>
          </div>
          <div className="nav-edit-group">
            {rest.map((x, i) => row(x, i, false))}
          </div>
        </>
      )}
    </section>
  );
}
