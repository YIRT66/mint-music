import { SlidingGroup } from "./SlidingGroup";
import { useSmoothWheel } from "./useSmoothWheel";
import { MembershipSettings } from "./TrackAccess";
import { SingleInstance, PluginSettings } from "./Plugins.jsx";
import { Puzzle } from "lucide-react";
import { SidebarEditor } from "./SidebarEditor";
import { Diagnostics } from "./Diagnostics.jsx";
import { PanelLeftDashed, Activity } from "lucide-react";
import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { locateSetting, searchSettings } from "./settingsIndex.mjs";
import { HomeDesign } from "./RadioBackdrop";
import { UpdatesPanel } from "./Updates";
import { defaults } from "./core.mjs";
import {
  AudioLines,
  Search,
  X,
  Play,
  Monitor,
  Palette,
  Captions,
  Keyboard,
  UserRound,
  HardDrive,
  Info,
  Languages,
  Disc3,
  PanelTop,
  Image as ImageIcon,
  AlignCenter,
  Orbit,
} from "lucide-react";
import {
  useUI,
  Appearance,
  PlaybackSettings,
  Toggle,
  Language,
  Art,
} from "./ui";
import { EngineSetting } from "./FoliaStage";
import { Picker } from "./Picker";
import { LyricsSettings } from "./DesktopLyrics";
import { About } from "./About";
import { Release } from "./Onboarding";
import { desktop } from "./platform";
import { android } from "./androidBridge.mjs";
import { MobileSystem } from "./AndroidUI";
import { webPlayer } from "./webMode.mjs";
import { AudioOptions } from "./Features";
import { Tools, CacheSettings } from "./Tools";
import { DesignSettings, PlayerDetails, designDefaults } from "./PlayerDesign";

export const layouts = [
  ["cover", "封面", "Artwork", ImageIcon],
  ["vinyl", "黑胶", "Vinyl", Disc3],
  ["focus", "纯歌词", "Lyrics", AlignCenter],
  ["stage", "舞台模式", "Stage", Orbit],
];
export function Settings({
  refreshAccounts,
  plugins,
  go,
  updates,
  statuses,
  account,
  changeSource,
  player,
  deadline,
  setDeadline,
  notify,
  mini,
  zoom,
  replay,
  showLyrics,
  initial,
}) {
  const { t, prefs, update, reduced } = useUI();
  const [tab, setTab] = useState(initial || "audio");
  const pane = useRef(null);
  useSmoothWheel(pane, prefs.smoothScroll && !reduced, tab);
  const groups = [
    ["audio", AudioLines, "播放偏好", "Playback"],
    ["player", PanelTop, "播放器", "Player"],
    ["background", ImageIcon, "播放背景", "Background"],
    ["appearance", Palette, "外观与动效", "Appearance"],
    ["sidebar", PanelLeftDashed, "侧栏管理", "Sidebar"],
    ["desktop", Monitor, android?"后台与手势":"托盘与小窗", android?"Background & gestures":"Tray and mini player"],
    ["lyrics", Captions, android?"悬浮歌词":"桌面歌词", android?"Floating lyrics":"Desktop lyrics"],
    ["account", UserRound, "账号与音源", "Accounts"],
    ["cache", HardDrive, "缓存管理", "Cache"],
    ["keys", Keyboard, "快捷键", "Shortcuts"],
    ["language", Languages, "语言", "Language"],
    ["plugins", Puzzle, "插件管理", "Plugins"],
    ["diagnostics", Activity, "运行日志", "Diagnostics"],
    ["about", Info, "关于", "About"],
  ].filter(
    ([key]) => !webPlayer || !["desktop", "lyrics", "plugins"].includes(key),
  );
  const find = useRef(null);
  const [filter,setFilter] = useState("");
  const [target,setTarget] = useState(null);
  const matches = searchSettings(groups,filter);
  function selectGroup(key) {
    setTab(key);
    setTarget({key,query:filter.trim()});
    setFilter("");
  }
  useLayoutEffect(()=>{
    if (!target) return;
    const button = find.current?.closest(".settings-index")?.querySelector('button[aria-pressed="true"]');
    button?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
    locateSetting(pane.current,target.query);
  },[target]);
  useEffect(()=>{
    if (android) return;
    const shortcut = e=>{
      if(e.defaultPrevented || e.isComposing || !e.ctrlKey || e.altKey || e.shiftKey || e.code!=="KeyF" ||
          document.querySelector("dialog[open],.immersive,.drawer,.picker-menu") || document.documentElement.hasAttribute("data-binding"))return;
      e.preventDefault();
      find.current?.select();
    };
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[]);
  const title = groups.find((g) => g[0] === tab) || groups[0];
  const line = (label, value, onChange, options) => (
    <div className="setting-line">
      {label}
      <Picker
        className="push option-picker"
        {...{ label, value, onChange }}
        options={options.map(([value, zh, en]) => ({
          value,
          label: t(zh, en),
        }))}
      />
    </div>
  );
  return (
    <div className="preferences">
      <div className={"settings-index" + (android ? "" : " findable")}>
        <h1>{t("设置", "Settings")}</h1>
        {!android && <label className="settings-find">
          <Search size={15}/>
          <input ref={find} aria-label={t("查找设置","Find settings")} placeholder={t("查找设置","Find settings")}
            maxLength={72} value={filter} onChange={e=>setFilter(e.target.value)}
            onKeyDown={e=>{
              if(e.nativeEvent.isComposing)return;
              if(e.key==="Escape"){e.stopPropagation();e.preventDefault();if(filter)setFilter("");else find.current?.blur();}
              if(e.key==="Enter" && matches.length){e.preventDefault();selectGroup(matches[0][0]);find.current?.blur();}
              if(e.key==="ArrowDown"){e.preventDefault();e.currentTarget.closest(".settings-index")?.querySelector(".settings-nav button")?.focus();}
            }}/>
          {filter && <button type="button" aria-label={t("清除设置搜索","Clear settings search")} onClick={()=>{setFilter("");find.current?.focus()}}><X size={14}/></button>}
        </label>}
        <SlidingGroup
          className="settings-nav"
          aria-label={t("设置分类", "Settings categories")}
        >
          {!matches.length && <div className="settings-miss" role="status">{t("没有找到相关设置","No matching settings")}</div>}
          {matches.map(([key, I, zh, en]) => (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={() => selectGroup(key)}
            >
              <I size={18} />
              {t(zh, en)}
            </button>
          ))}
        </SlidingGroup>
      </div>
      <div className="settings-detail">
        <div className="settings-heading">
          <h2 id="settings-current">
            {tab === "about"
              ? t("关于我们", "About us")
              : t(title[2], title[3])}
          </h2>
          {tab === "about" && (
            <button className="replay-guide" onClick={replay}>
              {t("重新播放引导", "Replay setup")}
            </button>
          )}
        </div>
        <div
          className="settings-scroll"
          ref={pane}
          role="region"
          aria-labelledby="settings-current"
        >
          <div key={tab} className="settings setting-page" data-tab={tab}>
            {tab === "plugins" ? (
              <PluginSettings {...{ plugins, go, notify }} />
            ) : tab === "sidebar" ? (
              <SidebarEditor />
            ) : tab === "diagnostics" ? (
              <Diagnostics />
            ) : tab === "audio" ? (
              <>
                <div className="prefs-block">
                  <PlaybackSettings
                    onSource={(id) =>
                      id === "local" ? changeSource(id) : update({ source: id })
                    }
                  />
                </div>
                <div className="prefs-block">
                  <AudioOptions
                    {...{ deadline, setDeadline, notify }}
                    audio={player.audio}
                  />
                  {line(
                    t("播放顺序", "Playback order"),
                    prefs.mode,
                    (mode) => update({ mode }),
                    [
                      ["list", "列表循环", "Repeat all"],
                      ["one", "单曲循环", "Repeat one"],
                      ["shuffle", "随机播放", "Shuffle"],
                    ],
                  )}
                </div>
                {!prefs.guestMode && (
                  <div className="prefs-block">
                    <Toggle
                      field="platformSync"
                      label={t(
                        "同步播放与收藏到原平台",
                        "Sync playback and favorites to the source service",
                      )}
                    />
                    <p className="muted sync-explain">
                      {t(
                        "网易云支持播放、喜欢和歌单收藏，酷狗两版支持播放和喜欢，汽水支持喜欢。波点和 QQ 音乐仅保存在薄荷。不会补传历史记录。",
                        "NetEase supports play history, likes and playlist saves. Kugou supports history and likes. Qishui supports likes. Bodian and QQ changes stay in Mint. No past activity is uploaded.",
                      )}
                    </p>
                  </div>
                )}
                <MembershipSettings
                  statuses={statuses}
                  refresh={refreshAccounts}
                />
              </>
            ) : tab === "player" ? (
              <>
                <div className="layout-options">
                  {layouts.map(([id, zh, en]) => (
                    <button
                      key={id}
                      aria-pressed={prefs.playerStyle === id}
                      onClick={() =>
                        update({
                          playerStyle: id,
                          ...(id === "stage" && prefs.playerStyle !== "stage"
                            ? { stageReturn: prefs.playerStyle }
                            : {}),
                        })
                      }
                    >
                      <div className={"layout-thumb " + id}>
                        {id === "stage" ? (
                          <Orbit size={34} />
                        ) : (
                          id !== "focus" && <Art track={player.current} />
                        )}
                        <div>
                          <i />
                          <i />
                          <i />
                        </div>
                      </div>
                      {t(zh, en)}
                    </button>
                  ))}
                </div>
                <EngineSetting />
                {!android && prefs.playerStyle !== "stage" && <Toggle field="autoHidePlayer" label={t("全屏播放时自动隐藏控件","Auto-hide controls in full screen")} />}
                <label className="setting-line volume-line">
                  {t("歌词字号", "Lyric size")}
                  <input
                    type="range"
                    min="75"
                    max="145"
                    step="5"
                    value={prefs.lyricScale}
                    style={{
                      "--played": ((prefs.lyricScale - 75) / 70) * 100 + "%",
                    }}
                    onChange={(e) => update({ lyricScale: +e.target.value })}
                  />
                  <small>{prefs.lyricScale}%</small>
                </label>
                <Toggle
                  field="translation"
                  label={t("显示歌词翻译", "Show translations")}
                />
                <Toggle
                  field="karaoke"
                  label={t("逐字高亮", "Highlight words")}
                />
                {prefs.playerStyle === "stage" ? (
                  <>
                    <Toggle
                      field="stageParticles"
                      label={t("舞台粒子", "Stage particles")}
                    />
                    <Toggle
                      field="stageHide"
                      label={t(
                        "播放时自动隐藏控件",
                        "Auto-hide stage controls",
                      )}
                    />
                  </>
                ) : (
                  <PlayerDetails />
                )}
                <div className="design-bottom">
                  <button
                    className="link"
                    onClick={() =>
                      update(
                        Object.fromEntries(
                          [
                            "coverRound",
                            "coverScale",
                            "discTime",
                            "lineGap",
                            "lyricWeight",
                            "lyricAlign",
                            "coverShadow",
                            "playerStyle",
                            "stageReturn",
                            "stageEngine",
                            "foliaMode",
                            "foliaBackground",
                            "foliaTone",
                            "foliaEdition",
                            "stageScene",
                            "stageDirector",
                            "stageArtwork",
                            "stageFace",
                            "stageLayout",
                            "stageEffects",
                            "stageEditions",
                            "stageInterlude",
                            "stageCamera",
                            "stageRoute",
                            "stageDistance",
                            "stageMotion",
                            "stageCameraStrength",
                            "stageStrength",
                            "stagePalette",
                            "stageHide",
                            "stageParticles",
                            "lyricScale",
                            "translation",
                            "karaoke",
                          ].map((k) => [
                            k,
                            { ...defaults, ...designDefaults }[k],
                          ]),
                        ),
                      )
                    }
                  >
                    {t("还原播放器", "Reset player")}
                  </button>
                  <button className="secondary" onClick={showLyrics}>
                    {t("查看播放器", "Preview player")}
                  </button>
                </div>
              </>
            ) : tab === "background" ? (
              <DesignSettings track={player.current} showLyrics={showLyrics} />
            ) : tab === "appearance" ? (
              <>
                <Appearance settings />
                <div className="setting-line type-choice">
                  <span className="type-sample">
                    {t("界面字体", "Interface font")}
                    <small>{prefs.uiFont === "system" ? t("跟随设备", "Device default") : "Inter · Noto Sans SC"}</small>
                  </span>
                  <SlidingGroup className="segments push" aria-label={t("界面字体", "Interface font")}>
                    {[["mint",t("薄荷","Mint")],["system",t("系统默认","System")]].map(([id,label]) => (
                      <button key={id} data-choice={id} aria-pressed={id === (prefs.uiFont === "system" ? "system" : "mint")} onClick={()=>update({uiFont:id})}>{label}</button>
                    ))}
                  </SlidingGroup>
                </div>
                <HomeDesign />
                {line(
                  t("动效模式", "Motion"),
                  prefs.reduce ? "reduced" : prefs.motion,
                  (motion) =>
                    update({
                      reduce: motion === "reduced",
                      motion,
                      motionChosen: true,
                    }),
                  [
                    ["full", "始终开启", "Always on"],
                    ["system", "跟随系统", "System"],
                    ["reduced", "关闭动效", "Off"],
                  ],
                )}
                {!android && !webPlayer && (
                  <section className="intro-preference">
                    <Toggle field="startupMotion" label={t("启动动画", "Startup animation")} />
                    <button className="intro-preview" onClick={() => window.dispatchEvent(new Event("mint:preview-startup"))}>
                      <Play size={14} />{t("预览", "Preview")}
                    </button>
                  </section>
                )}
                <Toggle
                  field="smoothScroll"
                  label={t("平滑滚动", "Smooth scrolling")}
                />
              </>
            ) : tab === "desktop" && android ? <MobileSystem/> : tab === "desktop" ? (
              <>
                <SingleInstance notify={notify} />
                <div className="mini-example">
                  <Art track={player.current} />
                  <div>
                    <strong>{player.current.title}</strong>
                    <p className="muted">{player.current.artist}</p>
                  </div>
                </div>
                {desktop ? (
                  <>
                    <Toggle
                      field="closeToTray"
                      label={t(
                        "关闭主窗口后驻留托盘",
                        "Keep running in tray on close",
                      )}
                    />
                    {line(
                      t("任务栏音乐条", "Taskbar player"),
                      prefs.miniMode,
                      (miniMode) => update({ miniMode }),
                      [
                        ["tray", "收至托盘时显示", "When in tray"],
                        ["always", "始终显示", "Always"],
                        ["off", "关闭", "Off"],
                      ],
                    )}
                    {line(
                      t("音乐条文字", "Taskbar text"),
                      prefs.miniInk,
                      (miniInk) => update({ miniInk }),
                      [
                        ["adaptive", "适应背景", "Adaptive"],
                        ["system", "跟随系统", "System"],
                        ["light", "白色", "White"],
                        ["dark", "黑色", "Black"],
                      ],
                    )}
                    <button className="secondary" onClick={mini.toggle}>
                      {mini.visible
                        ? t("隐藏音乐条", "Hide player")
                        : t("显示音乐条", "Show player")}
                    </button>
                    <p className="muted tray-hint">
                      {t(
                        "点击封面或歌名返回主窗口，右键音乐条可收起。任务栏空间不足时，音乐条会移到上方。",
                        "Click the cover or title to return. Right-click to hide. When space is limited the player sits above the taskbar.",
                      )}
                    </p>
                  </>
                ) : (
                  <p className="muted">
                    {t(
                      "请在 Windows 桌面版中使用。",
                      "Available in the Windows app.",
                    )}
                  </p>
                )}
              </>
            ) : tab === "lyrics" ? (
              <LyricsSettings />
            ) : tab === "cache" ? (
              <CacheSettings notify={notify} />
            ) : tab === "account" ? (
              account
            ) : tab === "keys" ? (
              <Tools tool="hotkeys" />
            ) : tab === "language" ? (
              <div className="language-preference"><Language /></div>
            ) : (
              <>
                <UpdatesPanel state={updates} />
                <div className="settings-about">
                  <About />
                  <Release zoom={zoom} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
