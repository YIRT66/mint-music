import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useMemo, useRef, useState } from "react";
import { useUI, artwork, Toggle } from "./ui";
import { lyricIndexAt } from "./lyrics.mjs";
import { readStageBands } from "./audioOutput";
import { foliaLines, foliaModes } from "./foliaBridge.mjs";
import { Picker } from "./Picker";
import { Check, RotateCw } from "lucide-react";
import "./folia.css";

const src = new URL("/folia-local/engine.mjs", document.baseURI).href;
export function useFoliaSong(lines, track, enabled) {
  return useMemo(
    () => (enabled ? foliaLines(lines, track, track.duration) : []),
    [enabled, lines, track.id, track.title, track.artist, track.duration],
  );
}

export function FoliaStage({ player, rows, mode, failed }) {
  const { prefs, reduced } = useUI();
  const host = useRef(null),
    engine = useRef(null),
    latest = useRef(null);
  const { audio, current } = player;
  const [duration, setDuration] = useState(audio.duration);
  const opts = useMemo(
    () => ({
      mode,
      lines: rows,
      title: current.title,
      artist: current.artist,
      album: current.album,
      cover: artwork(current),
      duration: current.duration || (Number.isFinite(duration) ? duration : 0),
      seed: [
        current.provider,
        current.id,
        current.title,
        prefs.foliaEdition,
      ].join(":"),
      scale: prefs.lyricScale / 100,
      translation: prefs.translation,
      reduced,
      lang: prefs.language === "en" ? "en" : "zh-CN",
      background: prefs.foliaBackground,
      tone: prefs.foliaTone,
      seek: (time) => {
        if (Number.isFinite(time) && audio.duration)
          audio.currentTime = Math.max(0, time);
      },
    }),
    [
      mode,
      rows,
      current.id,
      current.provider,
      current.title,
      current.artist,
      current.album,
      current.cover,
      current.duration,
      duration,
      prefs.foliaEdition,
      prefs.lyricScale,
      prefs.translation,
      reduced,
      prefs.language,
      prefs.foliaBackground,
      prefs.foliaTone,
      audio,
    ],
  );
  latest.current = opts;
  function apply() {
    const p = latest.current,
      time = audio.currentTime || 0;
    engine.current?.update({
      ...p,
      time,
      index: lyricIndexAt(p.lines, time),
      paused: audio.paused || document.hidden,
    });
  }
  useEffect(() => {
    apply();
  }, [opts]);
  useEffect(() => {
    let live = true,
      frame;
    const el = host.current;
    function stop(e) {
      if (live) {
        console.warn("Folia 舞台加载失败", e);
        failed(true);
      }
    }
    function tick(event) {
      // 播放中的 timeupdate 与屏幕刷新可能落在同一帧，只让 RAF 驱动画面。
      if (event?.type === "timeupdate" && frame && !audio.paused && !document.hidden) return;
      cancelAnimationFrame(frame);
      frame = 0;
      if (!live || !engine.current) return;
      const time = audio.currentTime || 0,
        paused = audio.paused || document.hidden;
      engine.current.tick(
        time,
        lyricIndexAt(latest.current.lines, time),
        paused,
        paused ? null : readStageBands(audio, time),
      );
      if (!paused) frame = requestAnimationFrame(tick);
    }
    function metadata() {
      setDuration(audio.duration);
    }
    const events = [
      "playing",
      "play",
      "pause",
      "seeked",
      "seeking",
      "ended",
      "timeupdate",
    ];
    import(/* @vite-ignore */ src)
      .then((lib) => {
        if (!live) return;
        if (!foliaModes.every(([id]) => lib.modes.includes(id)))
          throw Error("Folia 样式清单不完整");
        engine.current = lib.mount(el, stop);
        // Paper Shaders 把样式放在文档头部，无法穿透舞台的 Shadow DOM。
        // 内部纹理可以限制在 720p，显示尺寸始终跟随窗口。
        const paper = new CSSStyleSheet();
        paper.replaceSync(`
        /* WebView2 在 Shadow DOM 中不会注册 Tailwind 的 @property 默认值。 */
        [class~="-translate-x-1/2"]{translate:-50% var(--tw-translate-y,0)}
        [class~="-translate-y-1/2"]{translate:var(--tw-translate-x,0) -50%}
        [class~="-translate-x-1/2"][class~="-translate-y-1/2"]{translate:-50% -50%}
        [data-paper-shader]{position:relative;isolation:isolate}
        [data-paper-shader]>canvas{
          position:absolute;inset:0;width:100%;height:100%;display:block;
          z-index:-1;contain:strict;border-radius:inherit;
        }
      `);
        el.shadowRoot.adoptedStyleSheets.push(paper);
        apply();
        tick();
        events.forEach((k) => audio.addEventListener(k, tick));
        audio.addEventListener("durationchange", metadata);
        document.addEventListener("visibilitychange", tick);
      })
      .catch(stop);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      events.forEach((k) => audio.removeEventListener(k, tick));
      audio.removeEventListener("durationchange", metadata);
      document.removeEventListener("visibilitychange", tick);
      const old = engine.current;
      engine.current = null;
      if (old) queueMicrotask(() => old.destroy());
    };
  }, [audio, failed]);
  return (
    <div
      ref={host}
      className="folia-stage"
      data-mode={mode}
      aria-label={"Folia · " + mode}
    />
  );
}

export function EngineSetting() {
  const { prefs, t, update } = useUI();
  if (!__FOLIA_AVAILABLE__) return null;
  const fields = [
    ["folia", "Folia 原版", "Folia"],
    ["mint", "薄荷", "Mint"],
  ];
  return (
    <>
      <div className="setting-line">
        {t("PV 引擎", "PV engine")}
        <Picker
          label={t("PV 引擎", "PV engine")}
          options={fields.map(([value, zh, en]) => ({
            value,
            label: t(zh, en),
          }))}
          value={prefs.stageEngine}
          onChange={(stageEngine) => update({ stageEngine })}
        />
      </div>
      {prefs.stageEngine === "folia" && (
        <div className="setting-line">
          {t("Folia 样式", "Folia style")}
          <Picker
            label={t("Folia 样式", "Folia style")}
            value={prefs.foliaMode}
            options={[["auto", "自动", "Auto"], ...foliaModes].map(
              ([value, zh, en]) => ({ value, label: t(zh, en) }),
            )}
            onChange={(foliaMode) => update({ foliaMode })}
          />
        </div>
      )}
    </>
  );
}
export function EngineTabs({ error, retry }) {
  const { prefs, update, t } = useUI();
  if (!__FOLIA_AVAILABLE__) return null;
  return (
    <>
      <SlidingGroup className="pv-tabs engine-tabs">
        {[
          ["folia", "Folia 原版", "Folia"],
          ["mint", "薄荷", "Mint"],
        ].map(([id, zh, en]) => (
          <button
            key={id}
            aria-pressed={prefs.stageEngine === id}
            onClick={() => {
              retry(false);
              update({ stageEngine: id });
            }}
          >
            {t(zh, en)}
          </button>
        ))}
      </SlidingGroup>
      {error && (
        <button className="folia-retry" onClick={() => retry(false)}>
          {t("Folia 加载失败，当前使用薄荷。重试", "Folia unavailable. Retry")}{" "}
          <RotateCw size={14} />
        </button>
      )}
    </>
  );
}
const tones = [
  ["dark", "午夜", "Night", "#292932"],
  ["light", "素白", "Ivory", "#f5f5f4"],
  ["sun", "日落", "Sunset", "#ff7744"],
  ["blue", "深海", "Ocean", "#6ee6fa"],
];
const backgrounds = [
  ["latent", "隐现", "Latent"],
  ["sora", "空", "Sora"],
  ["monet", "莫奈", "Monet"],
  ["nomand", "漫游", "Nomand"],
  ["common", "通用", "Common"],
  ["url", "嵌入", "Embed"],
];
function FoliaPanel({ kind, mode }) {
  const { prefs, t, reduced } = useUI(),
    ref = useRef(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true,
      dispose;
    const fail = (e) => {
      if (live) {
        console.warn("Folia 设置加载失败", e);
        setError(true);
      }
    };
    setError(false);
    import(/* @vite-ignore */ src)
      .then((lib) => {
        if (live)
          dispose = lib.panel(
            ref.current,
            { kind, mode, tone: prefs.foliaTone, reduced },
            fail,
          );
      })
      .catch(fail);
    return () => {
      live = false;
      if (dispose) queueMicrotask(dispose);
    };
  }, [kind, mode, prefs.foliaTone, reduced]);
  return (
    <>
      {error && (
        <span role="alert">
          {t("参数面板加载失败", "Cannot open settings")}
        </span>
      )}
      <div
        ref={ref}
        className="folia-inspector"
        data-kind={kind}
        data-mode={mode}
      />
    </>
  );
}
export function FoliaSettings({ active }) {
  const { prefs, update, t } = useUI();
  const [tab, setTab] = useState("list");
  const style = prefs.foliaMode;
  const current = foliaModes.find(([id]) => active === id);
  return (
    <>
      <SlidingGroup className="pv-tabs folia-tabs">
        {[
          ["list", "歌词样式", "Styles"],
          ["style", "样式参数", "Details"],
          ["bg", "背景", "Background"],
        ].map(([id, zh, en]) => (
          <button
            key={id}
            data-folia-tab={id}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {t(zh, en)}
          </button>
        ))}
      </SlidingGroup>
      <div className="pv-slot folia-settings" key={tab}>
        {tab === "list" ? (
          <>
            <div className="folia-head">
              <h3>{t("歌词样式", "Lyric style")}</h3>
              <button
                onClick={() => update({ foliaEdition: prefs.foliaEdition + 1 })}
              >
                <RotateCw size={13} />
                {t("换一版", "Reshuffle")}
              </button>
            </div>
            <button
              className="folia-auto"
              aria-pressed={style === "auto"}
              onClick={() => update({ foliaMode: "auto" })}
            >
              <span>{t("自动", "Auto")}</span>
              <small>
                {t(
                  "有歌词用商籁，纯音乐用绘光",
                  "Sonnet for lyrics, Lumière for instrumentals",
                )}
              </small>
              {style === "auto" && <Check size={16} />}
            </button>
            <div className="folia-grid">
              {foliaModes.map(([id, zh, en]) => (
                <button
                  key={id}
                  data-folia={id}
                  title={zh + " · " + en}
                  aria-pressed={style === id}
                  onClick={() => update({ foliaMode: id })}
                >
                  <span
                    className="folia-glyph"
                    style={{
                      maskImage: "url(/folia-local/glyphs/" + id + ".svg)",
                    }}
                  />
                  {t(zh, en)}
                </button>
              ))}
            </div>
            <Toggle
              field="translation"
              label={t("原词下方显示译文", "Translation below lyrics")}
            />
            <label className="setting-line volume-line">
              {t("歌词提前量", "Timing offset")}
              <input
                type="range"
                min="-3000"
                max="3000"
                step="100"
                value={prefs.lyricsOffset}
                onChange={(e) =>
                  update({ lyricsOffset: Number(e.target.value) })
                }
              />
              <span>{prefs.lyricsOffset} ms</span>
            </label>
            <h3>{t("配色", "Palette")}</h3>
            <SlidingGroup className="folia-row">
              {tones.map(([id, zh, en, c]) => (
                <button
                  key={id}
                  aria-pressed={prefs.foliaTone === id}
                  onClick={() => update({ foliaTone: id })}
                >
                  <i style={{ background: c }} />
                  {t(zh, en)}
                </button>
              ))}
            </SlidingGroup>
            <div className="folia-credit">
              Folia v0.8.6 · chthollyphile · AGPL-3.0
            </div>
          </>
        ) : tab === "style" ? (
          <>
            <div className="folia-head">
              <h3>{t(current[1], current[2])}</h3>
            </div>
            {active === "still" ? (
              <span className="folia-credit">
                {t("静止样式没有额外参数", "Still has no extra settings")}
              </span>
            ) : (
              <FoliaPanel kind="style" mode={active} />
            )}
          </>
        ) : (
          <>
            <div className="folia-row folia-bg">
              {backgrounds.map(([id, zh, en]) => (
                <button
                  data-background={id}
                  key={id}
                  aria-pressed={prefs.foliaBackground === id}
                  onClick={() => update({ foliaBackground: id })}
                >
                  {t(zh, en)}
                </button>
              ))}
            </div>
            {prefs.foliaBackground === "url" && (
              <span className="folia-credit">
                {t(
                  "使用允许嵌入的 HTTPS 网页。网页会连接对应网站。",
                  "Use an embeddable HTTPS page. It will contact the selected site.",
                )}
              </span>
            )}
            <FoliaPanel
              key={prefs.foliaBackground}
              kind="bg"
              mode={prefs.foliaBackground}
            />
          </>
        )}
      </div>
    </>
  );
}
