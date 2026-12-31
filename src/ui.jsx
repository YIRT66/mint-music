import { SlidingGroup } from "./SlidingGroup";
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
import { desktop, win } from "./platform";
import { invoke } from "@tauri-apps/api/core";
import { imageUrl } from "./catalogData.mjs";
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
function covers(track) {
  const options = [
    track?.customCover,
    track?.cover,
    track?.picUrl,
    track?.albumPic,
    track?.album?.picUrl,
    track?.al?.picUrl,
    track?.blurPicUrl,
    track?.coverImgUrl,
    track?.pic,
    track?.image,
  ];
  for (const row of track?.music || []) {
    if (row?.cover) options.push(row.cover);
    if (options.length >= 15) break;
  }
  return [...new Set(options.map((s) => imageUrl(s)).filter(Boolean))];
}
export function artwork(track) {
  return covers(track)[0] || fallbackArt(track);
}
// 旧曲库里可能只有专辑编号。只为进入视口且缺图的专辑补取，合并并发请求。
const albumImages = new Map(),
  waiting = [];
let loading = 0;
function repairCover(id) {
  if (albumImages.has(id)) return albumImages.get(id);
  const task = new Promise((resolve) => {
    const start = () => {
      loading++;
      invoke("catalog", { provider: "netease", kind: "album", id, page: 1 })
        .then((d) =>
          imageUrl(
            d?.album?.picUrl,
            d?.album?.blurPicUrl,
            d?.songs?.[0]?.al?.picUrl,
          ),
        )
        .catch(() => "")
        .then((url) => {
          if (!url) albumImages.delete(id);
          resolve(url);
        })
        .finally(() => {
          loading--;
          waiting.shift()?.();
        });
    };
    if (loading < 3) start();
    else waiting.push(start);
  });
  if (albumImages.size >= 256)
    albumImages.delete(albumImages.keys().next().value);
  albumImages.set(id, task);
  return task;
}
export function artworkTile(track) {
  const url = artwork(track);
  return /^https:\/\/p\d+\.music\.126\.net\/[^?#]+(?:\?param=\d+y\d+)?$/.test(
    url,
  )
    ? url.split("?")[0] + "?param=480y480"
    : url;
}
export function Art({ track, className = "", decoding, tile = false, onLoad }) {
  const choices = covers(track),
    fallback = fallbackArt(track);
  const ref = useRef(null);
  const albumId =
    desktop &&
    track?.provider === "netease" &&
    !track?.catalogArtist &&
    /^\d+$/.test(String(track.albumId || ""))
      ? String(track.albumId)
      : "";
  const src = tile ? artworkTile(track) : choices[0] || fallback;
  if (tile && choices[0] && choices[0] !== src) choices.unshift(src);
  useEffect(() => {
    const img = ref.current;
    if (!albumId || !img) return;
    let live = true,
      started = false;
    function repair() {
      if (started) return;
      started = true;
      repairCover(albumId).then((url) => {
        if (live && url && img.isConnected && url !== img.src) img.src = url;
      });
    }
    let observer;
    const observe = () => {
      if (observer || started) return;
      observer = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) {
            observer.disconnect();
            repair();
          }
        },
        { rootMargin: "120px" },
      );
      observer.observe(img);
    };
    if (src === fallback || img.src.endsWith(fallback)) observe();
    img.addEventListener("mint-missing-cover", observe);
    return () => {
      live = false;
      observer?.disconnect();
      img.removeEventListener("mint-missing-cover", observe);
    };
  }, [albumId, src, fallback]);
  return (
    <img
      ref={ref}
      key={src + albumId}
      decoding={decoding}
      onLoad={onLoad}
      className={"art " + className}
      referrerPolicy={
        ["netease", "bilibili"].includes(track?.provider)
          ? "no-referrer"
          : undefined
      }
      src={src}
      alt=""
      draggable="false"
      onError={(e) => {
        const img = e.currentTarget;
        const next = Number(img.dataset.next || 1);
        img.dataset.next = String(next + 1);
        if (choices[next]) img.src = choices[next];
        else if (!img.src.endsWith(fallback)) {
          img.src = fallback;
          if (albumId) img.dispatchEvent(new Event("mint-missing-cover"));
        }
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
    <SlidingGroup className="choices">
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
    </SlidingGroup>
  );
}
export function Appearance({ settings = false }) {
  const { t, prefs, update } = useUI();
  return (
    <>
      <SlidingGroup className="segments">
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
      </SlidingGroup>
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
