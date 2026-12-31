import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { get, set, del, createStore } from "idb-keyval";
import {
  Check,
  ImagePlus,
  Film,
  Palette,
  RotateCcw,
  X,
  Trash2,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { Art, artwork, Icon, Toggle, useUI } from "./ui";
import { Picker } from "./Picker";
import { WorkshopPicker, useWorkshop } from "./WallpaperEngine";
import "./design.css";

const store = createStore("mint-player-design", "images");
const modes = [
  ["cover", "跟随封面", "Cover"],
  ["gradient", "渐变", "Gradient"],
  ["solid", "纯色", "Solid"],
  ["photo", "自选图片", "Photo"],
  ["video", "动态视频", "Video"],
  ["plain", "跟随主题", "Theme"],
];
const palettes = [
  ["#23334f", "#82677d"],
  ["#103a3c", "#549082"],
  ["#553541", "#be7851"],
  ["#a8c2dc", "#efe2cb"],
  ["#22242b", "#444659"],
];
export const designDefaults = {
  backdrop: "cover",
  wash: 29,
  blur: 28,
  backColor: "#23334f",
  endColor: "#82677d",
  angle: 128,
  backMotion: false,
  videoRate: 1,
  photoZoom: 100,
  photoX: 50,
  photoY: 50,
  inkMode: "auto",
  coverRound: 24,
  coverScale: 100,
  discTime: 24,
  lineGap: 11,
  lyricWeight: 650,
  lyricAlign: "auto",
  coverShadow: true,
  photoBlur: 0,
  photoStrength: 76,
};
export function normalizeDesign(prefs) {
  const out = { ...prefs };
  for (const [key, v] of Object.entries(designDefaults)) {
    if (
      typeof out[key] !== typeof v ||
      (typeof v === "number" && !Number.isFinite(out[key]))
    )
      out[key] = v;
  }
  for (const key of ["backColor", "endColor"])
    if (!/^#[a-f0-9]{6}$/i.test(out[key])) out[key] = designDefaults[key];
  if (
    out.backdrop !== "workshop" &&
    !modes.some(([mode]) => mode === out.backdrop)
  )
    out.backdrop = "cover";
  if (!["auto", "dark", "light"].includes(out.inkMode)) out.inkMode = "auto";
  if (!["auto", "left", "center", "right"].includes(out.lyricAlign))
    out.lyricAlign = "auto";
  return out;
}
function lightness(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b;
}
export function designInk(p) {
  if (p.inkMode !== "auto") return p.inkMode;
  if (
    p.backdrop === "workshop" ||
    p.backdrop === "video" ||
    p.backdrop === "photo" ||
    (p.backdrop === "cover" && p.wash > 53)
  )
    return "light";
  if (p.backdrop === "solid" || p.backdrop === "gradient") {
    const l =
      lightness(p.backColor) +
      (p.backdrop === "solid" ? lightness(p.backColor) : lightness(p.endColor));
    return l > 294 ? "dark" : "light";
  }
  return "auto";
}
export function designStyle(p) {
  return {
    "--cover-radius": p.coverRound + "px",
    "--cover-ratio": p.coverScale / 100,
    "--disc-period": p.discTime + "s",
    "--line-gap": p.lineGap + "px",
    "--line-weight": p.lyricWeight,
    "--cover-shadow": p.coverShadow ? "0 24px 52px -12px #0004" : "none",
  };
}
function usePhoto(revision, key = "wallpaper") {
  const [url, change] = useState("");
  useEffect(() => {
    let gone = false,
      src;
    if (revision)
      get(key, store)
        .then((blob) => {
          if (!gone && blob instanceof Blob) {
            src = URL.createObjectURL(blob);
            change(src);
          } else if (!gone) change("");
        })
        .catch(() => {
          if (!gone) change("");
        });
    else change("");
    return () => {
      gone = true;
      if (src) URL.revokeObjectURL(src);
    };
  }, [revision, key]);
  return url;
}
function MotionVideo({ src, rate, paused, onError }) {
  const ref = useRef(null);
  useEffect(() => {
    const video = ref.current;
    let visible = false;
    video.muted = true;
    video.playbackRate = Math.max(0.25, Math.min(2, rate));
    function update() {
      if (!visible || paused || document.hidden) video.pause();
      else video.play().catch(() => {});
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(video);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      video.pause();
    };
  }, [src, paused, rate]);
  return (
    <video
      className="wash-image"
      ref={ref}
      muted
      loop
      playsInline
      onError={onError}
      disablePictureInPicture
      disableRemotePlayback
      preload="auto"
      src={src}
    />
  );
}
async function checkVideo(file, t) {
  if (
    !["video/mp4", "video/webm"].includes(file.type) ||
    file.size > 150 * 1024 * 1024
  )
    throw Error(
      t(
        "请选择 150 MB 以内的 MP4 或 WebM 视频。",
        "Choose an MP4 or WebM up to 150 MB.",
      ),
    );
  const video = document.createElement("video"),
    url = URL.createObjectURL(file);
  video.muted = true;
  let timer;
  try {
    await new Promise((resolve, reject) => {
      const fail = () =>
        reject(
          Error(
            t(
              "无法解码视频，请换用 H.264 MP4 或 VP9 WebM。",
              "Use an H.264 MP4 or VP9 WebM.",
            ),
          ),
        );
      timer = setTimeout(fail, 12000);
      video.onerror = fail;
      video.onloadeddata = () =>
        video.videoWidth &&
        video.videoHeight &&
        Number.isFinite(video.duration) &&
        video.duration > 0
          ? resolve()
          : fail();
      video.src = url;
    });
  } finally {
    clearTimeout(timer);
    video.onerror = video.onloadeddata = null;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
// 保持上一个已解码的背景，等新封面可画再淡入。快速切歌也只保留一个旧图。
function ArtworkWash({ track }) {
  const { reduced } = useUI();
  const key = artwork(track);
  const previous = useRef(null);
  const [loaded, setLoaded] = useState(null);
  const [fade, setFade] = useState(false);
  const timer = useRef();
  useLayoutEffect(() => {
    if (previous.current && previous.current.key !== key && !reduced) setFade(true);
    return () => clearTimeout(timer.current);
  }, [key,reduced]);
  function reveal(event) {
    const img = event.currentTarget;
    if (!img.isConnected) return;
    const value = {key,src: img.currentSrc || img.src};
    previous.current = value;
    if (!reduced && img.animate) {
      img.animate([{opacity:0},{opacity:1}], {duration:465,easing:"cubic-bezier(.2,.65,.3,1)"});
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {setLoaded(value);setFade(false);},reduced ? 0 : 480);
  }
  return <>
    {fade && !reduced && loaded && loaded.key !== key && <img className="wash-image wash-before" referrerPolicy="no-referrer" alt="" src={loaded.src} />}
    <Art key={key} track={track} className="wash-image wash-current" decoding="async" onLoad={reveal}/>
  </>;
}

export function Backdrop({ track, preview = false }) {
  const { prefs: p, reduced } = useUI();
  const photo = usePhoto(p.backdrop === "photo" ? p.photoRevision : 0);
  const video = usePhoto(p.backdrop === "video" ? p.videoRevision : 0, "video");
  const workshop = useWorkshop(p.backdrop === "workshop" ? p.workshopId : null);
  const [badVideo, markBad] = useState("");
  const videoSrc = workshop?.video ? workshop.src : video;
  const mode =
    p.backdrop === "workshop"
      ? workshop?.src && badVideo !== workshop.src
        ? workshop.video
          ? "video"
          : "photo"
        : "cover"
      : (p.backdrop === "photo" && !photo) || (p.backdrop === "video" && !video)
        ? "plain"
        : p.backdrop;
  const custom = mode === "photo" || mode === "video";
  const radius = (custom ? p.photoBlur : p.blur) * (preview ? 0.36 : 1);
  const raster =
    radius > 0 && (mode === "cover" || custom) ? (radius > 12 ? 0.4 : 0.78) : 1;
  const zoom = custom ? p.photoZoom / 100 : 1;
  const strength =
    mode === "cover" ? p.wash / 100 : custom ? p.photoStrength / 100 : 1;
  const backdrop =
    mode === "solid"
      ? p.backColor
      : mode === "gradient"
        ? "linear-gradient(" +
          p.angle +
          "deg," +
          p.backColor +
          "," +
          p.endColor +
          ")"
        : "transparent";
  return (
    <div
      className="player-wash"
      aria-hidden="true"
      data-mode={mode}
      style={{
        "--wash": strength,
        "--raster": raster,
        "--zoom": zoom,
        "--blur": radius + "px",
        "--pos": p.photoX + "% " + p.photoY + "%",
        "--offset-x": (50 - p.photoX) * (zoom - 1) + "%",
        "--offset-y": (50 - p.photoY) * (zoom - 1) + "%",
      }}
    >
      <div
        className={
          "wash-surface" +
          (p.backMotion &&
          !reduced &&
          !["plain", "solid", "video"].includes(mode)
            ? " breathing"
            : "")
        }
        style={{ background: backdrop }}
      >
        {mode === "cover" ? (
          <ArtworkWash track={track} />
        ) : mode === "photo" ? (
          <img
            alt=""
            className="wash-image"
            src={workshop?.src || photo}
            onError={() => {
              if (workshop?.src) markBad(workshop.src);
            }}
          />
        ) : mode === "video" ? (
          <MotionVideo
            src={videoSrc}
            rate={p.videoRate}
            paused={reduced}
            onError={() => markBad(videoSrc)}
          />
        ) : null}
      </div>
      {preview &&
        (workshop?.missing || (badVideo && badVideo === workshop?.src)) && (
          <span className="wallpaper-error">
            壁纸已移除或无法播放，请重新选择
          </span>
        )}
    </div>
  );
}
function Range({ field, label, min, max, step = 1, unit = "" }) {
  const { prefs, update } = useUI(),
    value = prefs[field];
  return (
    <label className="design-range">
      <span>{label}</span>
      <input
        aria-label={label}
        type="range"
        {...{ min, max, step, value }}
        aria-valuetext={value + unit}
        style={{ "--played": (100 * (value - min)) / (max - min) + "%" }}
        onChange={(e) => update({ [field]: e.target.valueAsNumber })}
      />
      <output>
        {value}
        {unit}
      </output>
    </label>
  );
}
function Choice({ label, field, values }) {
  const { prefs, update, t } = useUI();
  return (
    <div className="setting-line">
      {label}
      <Picker
        label={label}
        className="push option-picker"
        options={values.map(([value, a, b]) => ({ value, label: t(a, b) }))}
        value={prefs[field]}
        onChange={(value) => update({ [field]: value })}
      />
    </div>
  );
}
export function PlayerDetails() {
  const { prefs: p, t } = useUI();
  return (
    <>
      <Range
        label={t("封面大小", "Cover size")}
        field="coverScale"
        min={65}
        max={105}
        step={5}
        unit="%"
      />
      <Range
        label={t("封面圆角", "Corners")}
        field="coverRound"
        min={0}
        max={60}
        unit="px"
      />
      <Toggle label={t("封面阴影", "Cover shadow")} field="coverShadow" />
      {p.playerStyle === "vinyl" && (
        <Range
          label={t("黑胶每圈用时", "Vinyl rotation")}
          field="discTime"
          min={8}
          max={60}
          step={2}
          unit="s"
        />
      )}
      <Choice
        field="lyricAlign"
        label={t("歌词对齐", "Lyric alignment")}
        values={[
          ["auto", "跟随样式", "Auto"],
          ["left", "居左", "Left"],
          ["center", "居中", "Center"],
          ["right", "居右", "Right"],
        ]}
      />
      <Range
        label={t("歌词行距", "Lyric spacing")}
        field="lineGap"
        min={4}
        max={26}
        unit="px"
      />
      <Range
        label={t("歌词字重", "Lyric weight")}
        field="lyricWeight"
        min={400}
        max={800}
        step={50}
      />
    </>
  );
}
export function DesignSettings({ track, compact = false, showLyrics, onDone }) {
  const Body = compact ? "div" : Fragment;
  const { prefs: p, update, t } = useUI(),
    input = useRef(),
    movie = useRef();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const photo = usePhoto(p.photoRevision);
  async function upload(e, isMovie = false) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (isMovie) {
        await checkVideo(file, t);
        await set("video", file, store);
        update({ backdrop: "video", videoRevision: Date.now() });
        return;
      }
      if (
        !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(
          file.type,
        ) ||
        file.size > 20 * 1024 * 1024
      )
        throw Error(
          t(
            "请选择 20 MB 以内的 JPG、PNG、WebP 或 AVIF。",
            "Use a JPG, PNG, WebP or AVIF up to 20 MB.",
          ),
        );
      const bitmap = await createImageBitmap(file);
      const pixels = bitmap.width * bitmap.height;
      bitmap.close();
      if (pixels > 48000000)
        throw Error(
          t("图片超过 4800 万像素，请换一张。", "Choose an image under 48 MP."),
        );
      await set("wallpaper", file, store);
      update({ backdrop: "photo", photoRevision: Date.now() });
    } catch (e) {
      setError(
        e.name === "Error"
          ? e.message
          : isMovie
            ? t(
                "视频保存失败，请检查本机可用空间。",
                "Unable to save video. Check free space.",
              )
            : t(
                "图片无法读取或保存，请更换图片。",
                "Could not save this image.",
              ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    try {
      if (video) {
        await del("video", store);
        update({ videoRevision: 0, backdrop: "cover" });
        setError("");
        return;
      }
      await del("wallpaper", store);
      update({
        photoRevision: 0,
        ...(p.backdrop === "photo" ? { backdrop: "cover" } : {}),
      });
      setError("");
    } catch {
      setError(t("删除背景失败", "Could not remove background"));
    }
  }
  function select(mode) {
    if (mode === "video" && !p.videoRevision) {
      movie.current?.click();
      return;
    }
    if (mode === "photo" && !photo) {
      input.current?.click();
      return;
    }
    setError("");
    update({ backdrop: mode });
  }
  const workshop = p.backdrop === "workshop",
    video = p.backdrop === "video",
    image = p.backdrop === "photo",
    cover = p.backdrop === "cover",
    gradient = p.backdrop === "gradient";
  return (
    <div className={"design-form" + (compact ? " compact" : "")}>
      {!compact && (
        <button
          type="button"
          className="design-preview"
          data-ink={designInk(p)}
          style={designStyle(p)}
          onClick={showLyrics}
          aria-label={t("预览播放背景", "Preview background")}
        >
          <Backdrop track={track} preview />
          <Art track={track} className="design-cover" />
          <span>
            <strong>{track.title}</strong>
            <small>{track.artist}</small>
            <i className="preview-progress" />
            <span className="preview-controls">
              <SkipBack />
              <Play fill="currentColor" />
              <SkipForward />
            </span>
          </span>
        </button>
      )}
      <Body {...(compact ? { className: "design-scroll" } : {})}>
        <div className="design-modes">
          {modes.map(([value, zh, en]) => (
            <button
              key={value}
              aria-pressed={p.backdrop === value}
              disabled={busy}
              onClick={() => select(value)}
            >
              <span
                className={
                  "wash-choice " + (value === "plain" ? "theme-split" : value)
                }
                style={{ "--from": p.backColor, "--to": p.endColor }}
              >
                {value === "cover" ? (
                  <Art track={track} />
                ) : value === "video" ? (
                  <Film size={21} />
                ) : value === "photo" ? (
                  photo ? (
                    <img alt="" src={photo} />
                  ) : (
                    <ImagePlus size={21} />
                  )
                ) : null}
                {p.backdrop === value && (
                  <i>
                    <Check size={12} />
                  </i>
                )}
              </span>
              {t(zh, en)}
            </button>
          ))}
        </div>
        <WorkshopPicker />
        <input
          ref={input}
          type="file"
          aria-label={t("上传背景图片", "Upload background")}
          hidden
          accept="image/jpeg,image/png,image/webp,image/avif"
          onChange={upload}
        />
        <input
          ref={movie}
          type="file"
          hidden
          accept="video/mp4,video/webm"
          aria-label={t("上传背景视频", "Upload background video")}
          onChange={(e) => upload(e, true)}
        />
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {(image || video) && (
          <div className="design-upload">
            <button
              className="link"
              disabled={busy}
              onClick={() => (video ? movie : input).current.click()}
            >
              {video ? <Film size={16} /> : <ImagePlus size={16} />}
              {video
                ? t("更换视频", "Replace video")
                : t("更换图片", "Replace")}
            </button>
            <button className="link" disabled={busy} onClick={remove}>
              <Trash2 size={15} />
              {video ? t("删除视频", "Remove video") : t("删除图片", "Remove")}
            </button>
          </div>
        )}
        {(gradient || p.backdrop === "solid") && (
          <div className="design-colors">
            {palettes.map(([a, b]) => (
              <button
                key={a}
                aria-label={a + " " + b}
                aria-pressed={
                  p.backColor === a && (!gradient || p.endColor === b)
                }
                onClick={() => update({ backColor: a, endColor: b })}
                style={{
                  background: gradient
                    ? "linear-gradient(135deg," + a + "," + b + ")"
                    : a,
                }}
              />
            ))}
            {(gradient ? ["backColor", "endColor"] : ["backColor"]).map(
              (field, i) => (
                <label key={field} style={{ background: p[field] }}>
                  <Palette size={16} />
                  <input
                    type="color"
                    aria-label={
                      i
                        ? t("结束颜色", "End color")
                        : t("背景颜色", "Background color")
                    }
                    value={p[field]}
                    onChange={(e) => update({ [field]: e.target.value })}
                  />
                </label>
              ),
            )}
          </div>
        )}
        <div className="background-controls">
          {gradient && (
            <Range
              label={t("渐变角度", "Angle")}
              field="angle"
              min={0}
              max={360}
              unit="°"
            />
          )}
          {(video || (workshop && p.workshopVideo)) && (
            <Range
              field="videoRate"
              label={t("视频速度", "Video speed")}
              min={0.25}
              max={2}
              step={0.25}
              unit="×"
            />
          )}
          {(image || video || workshop || cover) && (
            <>
              <Range
                label={t("背景浓度", "Intensity")}
                field={image || video || workshop ? "photoStrength" : "wash"}
                min={0}
                max={100}
                unit="%"
              />
              <Range
                label={t("模糊程度", "Blur")}
                field={image || video || workshop ? "photoBlur" : "blur"}
                min={0}
                max={45}
                unit="px"
              />
            </>
          )}
          {(image || video || workshop) && (
            <>
              <Range
                label={
                  workshop
                    ? t("壁纸缩放", "Wallpaper zoom")
                    : video
                      ? t("视频缩放", "Video zoom")
                      : t("图片缩放", "Zoom")
                }
                field="photoZoom"
                min={100}
                max={200}
                unit="%"
              />
              <Range
                label={t("水平位置", "Horizontal")}
                field="photoX"
                min={0}
                max={100}
                unit="%"
              />
              <Range
                label={t("垂直位置", "Vertical")}
                field="photoY"
                min={0}
                max={100}
                unit="%"
              />
            </>
          )}
          <Choice
            field="inkMode"
            label={t("文字与控件", "Text and controls")}
            values={[
              ["auto", "自动", "Auto"],
              ["light", "浅色", "Light"],
              ["dark", "深色", "Dark"],
            ]}
          />
          {(image || cover || gradient) && (
            <Toggle
              field="backMotion"
              label={t("背景缓慢流动", "Slow drift")}
            />
          )}
        </div>
      </Body>
      <div className="design-bottom">
        <button
          className="link"
          onClick={() => {
            const {
              coverRound,
              coverScale,
              discTime,
              lineGap,
              lyricWeight,
              lyricAlign,
              coverShadow,
              ...defaults
            } = designDefaults;
            update(defaults);
            setError("");
          }}
        >
          <RotateCcw size={14} />
          {t("还原背景", "Reset background")}
        </button>
        {compact ? (
          <button className="design-done" onClick={onDone}>
            {t("完成", "Done")}
          </button>
        ) : (
          <button className="secondary" onClick={showLyrics}>
            {t("查看播放器", "Preview player")}
          </button>
        )}
      </div>
    </div>
  );
}
export function DesignButton({ track, onOpen }) {
  const { t } = useUI();
  const [host, setHost] = useState(null);
  const id = useId(),
    trigger = useRef(null),
    panel = useRef(null);
  function close() {
    setHost(null);
    trigger.current?.querySelector("button")?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (!host) return;
    const node = panel.current;
    const anchor = trigger.current;
    node.focus({ preventScroll: true });
    const outside = (event) => {
      if (
        node.contains(event.target) ||
        anchor.contains(event.target) ||
        event.target.closest(".picker-menu")
      )
        return;
      setHost(null);
    };
    const key = (event) => {
      if (event.key !== "Escape" || document.querySelector(".picker-menu"))
        return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    document.addEventListener("click", outside, true);
    window.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("click", outside, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [host]);
  return (
    <div className="design-button" ref={trigger}>
      <Icon
        label={t("播放背景", "Background")}
        aria-expanded={!!host}
        aria-controls={host ? id : undefined}
        aria-haspopup="dialog"
        onClick={() => {
          if (!host) onOpen?.();
          setHost(host ? null : trigger.current.closest(".immersive"));
        }}
      >
        <Palette size={18} />
      </Icon>
      {/* 将面板挂在播放器根层，脱离工具栏的动画、拖动区域和层叠上下文。 */}
      {host &&
        createPortal(
          <aside
            className="design-pop"
            ref={panel}
            id={id}
            tabIndex={-1}
            role="dialog"
            aria-label={t("自定义播放背景", "Customize background")}
          >
            <header>
              <strong>{t("播放背景", "Background")}</strong>
              <Icon label={t("关闭背景设置", "Close settings")} onClick={close}>
                <X size={17} />
              </Icon>
            </header>
            <DesignSettings compact track={track} onDone={close} />
          </aside>,
          host,
        )}
    </div>
  );
}
