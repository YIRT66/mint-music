import { useState } from "react";
import { HomeDesign } from "./RadioBackdrop";
import { UpdatesPanel } from "./Updates";
import { defaults } from "./core.mjs";
import {
  AudioLines,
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
  updates,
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
  const { t, prefs, update } = useUI();
  const [tab, setTab] = useState(initial || "audio");
  const groups = [
    ["audio", AudioLines, "播放偏好", "Playback"],
    ["player", PanelTop, "播放器", "Player"],
    ["background", ImageIcon, "播放背景", "Background"],
    ["appearance", Palette, "外观与动效", "Appearance"],
    ["desktop", Monitor, "托盘与小窗", "Tray and mini player"],
    ["lyrics", Captions, "桌面歌词", "Desktop lyrics"],
    ["account", UserRound, "账号与音源", "Accounts"],
    ["cache", HardDrive, "缓存管理", "Cache"],
    ["keys", Keyboard, "快捷键", "Shortcuts"],
    ["language", Languages, "语言", "Language"],
    ["about", Info, "关于", "About"],
  ];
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
      <div className="settings-index">
        <h1>{t("设置", "Settings")}</h1>
        <div
          className="settings-nav"
          aria-label={t("设置分类", "Settings categories")}
        >
          {groups.map(([key, I, zh, en]) => (
            <button
              key={key}
              aria-pressed={tab === key}
              onClick={(e) => {
                setTab(key);
                const root = e.currentTarget.closest(".viewport");
                if (root) root.scrollTop = 0;
              }}
            >
              <I size={18} />
              {t(zh, en)}
            </button>
          ))}
        </div>
      </div>
      <div key={tab} className="settings setting-page">
        {!["keys", "lyrics", "cache", "account"].includes(tab) && (
          <h2>
            {tab === "about"
              ? t("关于我们", "About us")
              : t(title[2], title[3])}
          </h2>
        )}
        {tab === "audio" ? (
          <>
            <PlaybackSettings
              onSource={(id) =>
                id === "local" ? changeSource(id) : update({ source: id })
              }
            />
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
            <div className="setting-line">
              {t("播放品质", "Audio quality")}
              <span className="push muted">
                {prefs.source === "local"
                  ? t("原始品质", "Original")
                  : t("跟随音源", "Service default")}
              </span>
            </div>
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
            <Toggle field="karaoke" label={t("逐字高亮", "Highlight words")} />
            {prefs.playerStyle === "stage" ? (
              <>
                <Toggle
                  field="stageParticles"
                  label={t("舞台粒子", "Stage particles")}
                />
                <Toggle
                  field="stageHide"
                  label={t("播放时自动隐藏控件", "Auto-hide stage controls")}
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
                      ].map((k) => [k, { ...defaults, ...designDefaults }[k]]),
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
            <Toggle
              field="smoothScroll"
              label={t("平滑滚动", "Smooth scrolling")}
            />
          </>
        ) : tab === "desktop" ? (
          <>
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
          <Language />
        ) : (
          <>
            <UpdatesPanel state={updates} />
            <div className="settings-about">
              <About />
              <Release zoom={zoom} />
            </div>
            <button className="secondary" onClick={replay}>
              {t("重新播放引导", "Replay setup")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
