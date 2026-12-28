import { createContext, useContext, useEffect, useRef } from "react";
import {
  Minus,
  Square,
  X,
  Copy,
  Check,
  Sun,
  Moon,
  Monitor,
  Music2,
  Headphones,
  TvMinimalPlay,
  ChevronDown,
} from "lucide-react";
import { Picker } from "./Picker";
import { win } from "./platform";
import { sources } from "./core.mjs";
export const Context = createContext(null);
export const useUI = () => useContext(Context);
export const accentColors = {
  ink: "#171717",
  mint: "#008865",
  ocean: "#2568b6",
  tea: "#a35928",
  rose: "#b54064",
};
export function Brand() {
  const { t } = useUI();
  return (
    <div className="brand" data-tauri-drag-region="">
      <img src="/mint.png" alt="" />
      {t("薄荷音乐", "Mint Music")}
    </div>
  );
}
export function WindowButtons() {
  const { t } = useUI();
  if (!win) return null;
  return (
    <div className="window-buttons">
      <Icon label={t("最小化", "Minimize")} onClick={() => win.minimize()}>
        <Minus />
      </Icon>
      <Icon
        label={t("最大化或还原", "Maximize or restore")}
        onClick={() => win.toggleMaximize()}
      >
        <Square size={13} />
      </Icon>
      <Icon label={t("关闭", "Close")} onClick={() => win.close()}>
        <X />
      </Icon>
    </div>
  );
}
export function Icon({ label, children, className = "", ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={"icon " + className}
      {...props}
    >
      {children}
    </button>
  );
}
function fallbackArt(track) {
  const key = String(track?.name || track?.title || track?.id || "Music");
  const n = Array.from(key).reduce(
    (a, c) => (a * 31 + c.codePointAt(0)) >>> 0,
    7,
  );
  return "/art/album-" + (n % 6) + ".webp";
}
export function artwork(track) {
  return (
    [
      track?.customCover,
      track?.cover,
      track?.pic,
      track?.image,
      ...(track?.music?.slice(0, 6) || []).map((t) => t.cover),
    ]
      .find(
        (src) =>
          typeof src === "string" && src && !/local-cover|mint\.png/.test(src),
      )
      ?.replace(/^http:/, "https:") || fallbackArt(track)
  );
}
export function Art({ track, className = "" }) {
  return (
    <img
      key={track?.cover}
      className={"art " + className}
      referrerPolicy={
        track?.provider === "bilibili" ? "no-referrer" : undefined
      }
      src={artwork(track)}
      alt=""
      draggable="false"
      onError={(e) => {
        const fallback = fallbackArt(track);
        if (!e.target.src.endsWith(fallback)) e.target.src = fallback;
      }}
    />
  );
}
export function Dialog({ title, onClose, children, className = "" }) {
  const { t } = useUI(),
    ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      className={className}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="dialog-content">
        <header>
          <h2>{title}</h2>
          {onClose && (
            <Icon label={t("关闭", "Close")} onClick={onClose}>
              <X />
            </Icon>
          )}
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Toggle({ label, field }) {
  const { prefs, update } = useUI();
  return (
    <button
      className="toggle-line"
      role="switch"
      aria-checked={prefs[field]}
      onClick={() => update({ [field]: !prefs[field] })}
    >
      {label}
      <span className="switch" />
    </button>
  );
}
export function Language() {
  const { prefs, update } = useUI();
  return (
    <div className="choices">
      {[
        ["zh", "简体中文"],
        ["en", "English"],
      ].map(([id, label]) => (
        <button
          key={id}
          aria-pressed={prefs.language === id}
          onClick={() => update({ language: id })}
        >
          {label}
          {prefs.language === id && <Check />}
        </button>
      ))}
    </div>
  );
}
export function Appearance({ settings = false }) {
  const { t, prefs, update } = useUI();
  return (
    <>
      <div className="segments">
        {[
          ["light", t("浅色", "Light"), Sun],
          ["dark", t("深色", "Dark"), Moon],
          ["system", t("跟随系统", "System"), Monitor],
        ].map(([v, label, I]) => (
          <button
            key={v}
            aria-pressed={prefs.theme === v}
            onClick={() => update({ theme: v })}
          >
            <I size={17} />
            {label}
          </button>
        ))}
      </div>
      <div className="color-line">
        <span>{t("主题色", "Accent")}</span>
        <div>
          {Object.entries(accentColors).map(([v, c], i) => (
            <button
              key={v}
              aria-label={t(
                ["墨黑", "薄荷绿", "海水蓝", "茶褐", "玫瑰红"][i],
                v,
              )}
              aria-pressed={prefs.accent === v}
              onClick={() => update({ accent: v })}
              style={{ background: c }}
            >
              {prefs.accent === v && <Check size={16} />}
            </button>
          ))}
        </div>
      </div>
      {!settings && (
        <button
          className="toggle-line"
          role="switch"
          aria-checked={!prefs.reduce}
          onClick={() =>
            update({
              motion: prefs.reduce ? "full" : "reduced",
              reduce: !prefs.reduce,
              motionChosen: true,
            })
          }
        >
          {t("界面动效", "Interface motion")}
          <span className="switch" />
        </button>
      )}
      <Toggle field="compact" label={t("紧凑曲目列表", "Compact track list")} />
    </>
  );
}
export function SourceIcon({ id }) {
  const ext = { qq: "ico", netease: "ico", kugou: "jpg" }[id] || "png";
  return id === "local" ? (
    <Headphones size={18} />
  ) : (
    <img className="source-icon" src={"/platforms/" + id + "." + ext} alt="" />
  );
}
export function SourceSelect({ value, onChange, onBili }) {
  const { t, sourceLabel } = useUI();
  return (
    <Picker
      label={t("音乐来源", "Music source")}
      className="source-select"
      value={value}
      onChange={(id) => (id === "bilibili" ? onBili?.() : onChange(id))}
      options={Object.keys(sources)
        .map((id) => ({
          value: id,
          label: sourceLabel(id),
          icon: <SourceIcon id={id} />,
        }))
        .concat(
          onBili
            ? [
                {
                  value: "bilibili",
                  label: t("哔哩哔哩", "Bilibili"),
                  icon: <TvMinimalPlay size={18} />,
                },
              ]
            : [],
        )}
    />
  );
}
export function PlaybackSettings({ onSource } = {}) {
  const { t, prefs, update } = useUI();
  return (
    <>
      <div className="setting-line">
        <SourceSelect
          value={prefs.source}
          onChange={onSource || ((source) => update({ source }))}
        />
      </div>
      <label className="setting-line volume-line">
        <span>{t("音量", "Volume")}</span>
        <input
          style={{ "--played": prefs.volume * 100 + "%" }}
          type="range"
          min="0"
          max="1"
          step=".01"
          value={prefs.volume}
          onChange={(e) => update({ volume: +e.target.value })}
        />
        <small>{Math.round(prefs.volume * 100)}%</small>
      </label>
      <Toggle
        field="resume"
        label={t("记住上次播放位置", "Remember position")}
      />
    </>
  );
}
