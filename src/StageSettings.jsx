import { SlidingGroup } from "./SlidingGroup";
import { artworks, faces, layouts, loadFace } from "./pvCollection.mjs";
import { useState, useEffect, useRef } from "react";
import { Check, Sparkles, AudioLines } from "lucide-react";
import { useUI, Art, Toggle } from "./ui";
import { StageCamera } from "./StageCamera";
import { StageEffects } from "./StageEffects";
import { StageDirector } from "./StageDirector";
import { createScenery, paintScene } from "./pvScenery";
import { EngineTabs, FoliaSettings } from "./FoliaStage";
import { printModes } from "./stageProgram.mjs";

function SceneThumb({ scene, track, active, choose }) {
  const { prefs, t, reduced } = useUI();
  const [id, zh, en] = scene;
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current,
      ctx = el.getContext("2d"),
      art = el.parentElement.querySelector("img.art");
    let layers,
      frame,
      hover = false,
      last = -100;
    const shot = {
      scene: id,
      flip: false,
      hero: 0,
      id: 0,
      seed: 110,
      power: 1,
      words: [{ start: 1 }],
    };
    function paint(ms = 0) {
      if (!layers) return;
      if (hover && !reduced) frame = requestAnimationFrame(paint);
      if (ms - last < 48 && ms !== 0) return;
      last = ms;
      ctx.setTransform(0.24, 0, 0, 0.24, 0, 0);
      paintScene(
        ctx,
        1500,
        layers,
        shot,
        1.82 + ms * 0.001,
        110,
        prefs.stageParticles,
        false,
      );
      if (["clockwork", "silk", "noir", "mesh", "kinetic"].includes(id)) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const ink = id === "silk" ? "#45283f" : "#e5f9f5";
        ctx.fillStyle = ink;
        const title = Array.from(track.title || zh)
          .slice(0, 9)
          .join("");
        ctx.translate(id === "clockwork" ? 927 : 750, 410);
        if (id === "silk") ctx.rotate(-0.16);
        if (id === "noir" || id === "clockwork") {
          ctx.globalAlpha = 0.24;
          ctx.font = '68px "Microsoft YaHei Light",sans-serif';
          ctx.fillText(track.artist || zh, 0, -170, 880);
          ctx.fillText(track.artist || zh, 0, 170, 880);
        }
        ctx.globalAlpha = 0.94;
        ctx.font =
          (id === "kinetic" ? "900 203px " : "300 122px ") +
          '"Microsoft YaHei Light","Microsoft YaHei",sans-serif';
        ctx.shadowBlur = id === "kinetic" ? 6 : 0;
        ctx.shadowColor = "#ffe3ff";
        ctx.fillText(title, 0, Math.sin(ms * 0.002) * 18, 905);
        ctx.restore();
      }
    }
    const init = () => {
      cancelAnimationFrame(frame);
      layers = createScenery(1500, 0.24, prefs.stagePalette, art, 110);
      paint();
    };
    const start = () => {
      hover = true;
      cancelAnimationFrame(frame);
      if (!reduced) frame = requestAnimationFrame(paint);
    };
    const stop = () => {
      hover = false;
      cancelAnimationFrame(frame);
    };
    const button = el.parentElement;
    button.addEventListener("pointerenter", start);
    button.addEventListener("pointerleave", stop);
    art?.addEventListener("load", init);
    const timer = setTimeout(init, 35 * printModes.indexOf(id));
    return () => {
      clearTimeout(timer);
      stop();
      button.removeEventListener("pointerenter", start);
      button.removeEventListener("pointerleave", stop);
      art?.removeEventListener("load", init);
    };
  }, [
    id,
    track.id,
    track.title,
    track.artist,
    track.cover,
    prefs.stagePalette,
    prefs.stageParticles,
    reduced,
  ]);
  return (
    <button
      data-preview={id}
      aria-pressed={active}
      className="pv-thumb"
      onClick={choose}
    >
      <canvas ref={ref} width="360" height="216" aria-hidden />
      {(id === "cutout" || id === "gallery") && (
        <span hidden>
          <Art track={track} />
        </span>
      )}
      <span className="pv-scene-title">{t(zh, en)}</span>
      {active && (
        <span className="pv-check">
          <Check size={13} strokeWidth={3} />
        </span>
      )}
    </button>
  );
}
export function StageSettings({
  scenes,
  palettes,
  current,
  direction,
  lines,
  selected,
  folia,
  foliaError,
  retry,
  choose,
}) {
  const [tab, setTab] = useState("view");
  if (folia)
    return (
      <>
        <EngineTabs retry={retry} />
        <FoliaSettings active={folia[0]} />
      </>
    );
  return (
    <>
      <EngineTabs error={foliaError} retry={retry} />
      <MintSettings
        {...{
          scenes,
          palettes,
          current,
          direction,
          lines,
          selected,
          choose,
          tab,
          setTab,
        }}
      />
    </>
  );
}
function MintSettings({
  scenes,
  palettes,
  current,
  direction,
  lines,
  selected,
  choose,
  tab,
  setTab,
}) {
  const { prefs, t, update } = useUI();
  const auto = selected[0] === "auto";
  const groups = [
    ["文字", "Type", ["kinetic", "clockwork", "noir", "silk", "mesh"]],
    ["风景", "Scenery", ["coast", "snow", "rail", "eclipse"]],
    ["空间", "Space", ["tunnel", "gallery", "ripple", "prismfield"]],
    ["经典", "Classic", ["lumen", "festival", "letterpress", "cutout"]],
  ];
  const [group, setGroup] = useState(() =>
    Math.max(
      0,
      groups.findIndex((g) => g[2].includes(selected[0])),
    ),
  );
  const state =
    direction.status === "deepseek"
      ? t("DeepSeek 已编排", "Directed by DeepSeek")
      : direction.status === "offline"
        ? t("本机接管", "Local fallback")
        : direction.status === "pending"
          ? t("分析中…", "Analyzing…")
          : direction.status === "ready"
            ? t("已编排", "Ready")
            : prefs.stageDirector === "off"
              ? t("自动分镜", "Auto cuts")
              : prefs.stageDirector === "model" && direction.plan
                ? t("歌曲分镜", "Song plan")
                : prefs.stageDirector === "local"
                  ? t("本机分析", "On device")
                  : t("逐曲匹配", "Per song");
  return (
    <>
      <SlidingGroup className="pv-tabs">
        {[
          ["view", "画面", "Scenes"],
          ["material", "素材", "Library"],
          ["camera", "镜头", "Lens"],
          ["motion", "动效", "Motion"],
          ["ai", "AI 导演", "AI director"],
        ].map(([id, zh, en]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {t(zh, en)}
          </button>
        ))}
      </SlidingGroup>
      <div key={tab} className="pv-slot">
        {tab === "view" ? (
          <>
            <button
              className="pv-auto"
              data-preview="auto"
              aria-pressed={auto}
              onClick={() => choose({ stageScene: "auto" })}
            >
              <Art track={current} />
              <span>
                <b>
                  <Sparkles size={14} />
                  {t("自动分镜", "Auto scenes")}
                </b>
                <small>
                  {current.title} · {state}
                </small>
              </span>
              {auto ? (
                <span className="pv-check">
                  <Check size={14} strokeWidth={3} />
                </span>
              ) : (
                <AudioLines size={17} />
              )}
            </button>
            <SlidingGroup className="pv-scene-groups">
              {groups.map(([zh, en], i) => (
                <button
                  key={en}
                  aria-pressed={i === group}
                  onClick={() => setGroup(i)}
                >
                  {t(zh, en)}
                </button>
              ))}
            </SlidingGroup>
            <div
              className={"pv-grid " + (group === 0 ? "pv-typographic" : "")}
              key={group}
            >
              {groups[group][2]
                .map((key) => scenes.find((s) => s[0] === key))
                .map((s) => (
                  <SceneThumb
                    key={s[0]}
                    scene={s}
                    track={current}
                    active={selected[0] === s[0]}
                    choose={() =>
                      choose({
                        stageScene: s[0],
                        stageArtwork: "auto",
                        stageEffects: {
                          ...prefs.stageEffects,
                          composition: "auto",
                          foreground: "auto",
                        },
                        ...(prefs.stagePalette === "custom"
                          ? { stagePalette: "midnight" }
                          : {}),
                      })
                    }
                  />
                ))}
            </div>
            <div className="pv-simple">
              {scenes
                .filter((s) => s[0] !== "auto" && !printModes.includes(s[0]))
                .map(([id, zh, en, I]) => (
                  <button
                    key={id}
                    data-preview={id}
                    onClick={() => choose({ stageScene: id })}
                    aria-pressed={selected[0] === id}
                  >
                    <I size={19} />
                    {t(zh, en)}
                  </button>
                ))}
            </div>
            <div className="pv-gap-style">
              <h3>{t("纯音乐与间奏", "Instrumental & breaks")}</h3>
              <SlidingGroup className="pv-camera-options">
                {[
                  ["auto", "自动", "Auto"],
                  ["photo", "实景", "Photo"],
                  ["album", "封面", "Cover"],
                  ["classic", "经典", "Classic"],
                ].map(([id, zh, en]) => (
                  <button
                    key={id}
                    aria-pressed={prefs.stageInterlude === id}
                    onClick={() => choose({ stageInterlude: id })}
                  >
                    {t(zh, en)}
                  </button>
                ))}
              </SlidingGroup>
            </div>
            <div className="ast-tones">
              <span>{t("背景色调", "Palette")}</span>
              {palettes.map(([id, zh, en, color]) => (
                <button
                  key={id}
                  aria-label={t(zh, en)}
                  title={t(zh, en)}
                  aria-pressed={prefs.stagePalette === id}
                  style={{ "--swatch": color }}
                  onClick={() => update({ stagePalette: id })}
                >
                  {!color && <Art track={current} />}
                </button>
              ))}
            </div>
          </>
        ) : tab === "material" ? (
          <Materials choose={choose} selected={selected} />
        ) : tab === "camera" ? (
          <StageCamera choose={choose} selected={selected} current={current} />
        ) : tab === "ai" ? (
          <StageDirector
            key={direction.key}
            direction={direction}
            track={current}
            lines={lines}
            apply={(stageDirector) =>
              choose({ stageDirector, stageScene: "auto" })
            }
          />
        ) : (
          <>
            <StageEffects selected={selected} choose={choose} />
            {[
              ["stageStrength", "动效力度", "Motion intensity", 30, 140],
              ["lyricScale", "歌词字号", "Lyric size", 75, 145],
            ].map(([name, zh, en, min, max]) => (
              <label className="pv-level" key={name}>
                <span>
                  {t(zh, en)}
                  <output>{prefs[name]}%</output>
                </span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={5}
                  value={prefs[name]}
                  style={{
                    "--played": ((prefs[name] - min) * 100) / (max - min) + "%",
                  }}
                  onChange={(e) => update({ [name]: +e.target.value })}
                />
              </label>
            ))}
            <Toggle field="karaoke" label={t("逐字高亮", "Highlight words")} />
            <Toggle field="translation" label={t("显示译文", "Translations")} />
            <Toggle
              field="stageParticles"
              label={t("舞台粒子", "Stage particles")}
            />
            <Toggle
              field="stageHide"
              label={t("自动隐藏控件", "Auto-hide controls")}
            />
          </>
        )}
      </div>
    </>
  );
}
function Materials({ choose, selected }) {
  const { prefs, t } = useUI();
  useEffect(() => {
    faces.forEach((f) => loadFace(f[0]));
  }, []);
  function set(patch) {
    choose({
      ...patch,
      ...(!printModes.includes(selected[0]) && selected[0] !== "auto"
        ? { stageScene: "auto" }
        : {}),
      ...(patch.stageArtwork && prefs.stagePalette === "custom"
        ? { stagePalette: "midnight" }
        : {}),
    });
  }
  return (
    <div className="pv-material">
      <h3>
        {t("背景画廊", "Backgrounds")}
        <button
          onClick={() =>
            set({
              stageArtwork: "auto",
              stageFace: "auto",
              stageLayout: "auto",
            })
          }
        >
          {t("全部跟随分镜", "Reset to scene")}
        </button>
      </h3>
      <div className="pv-art-list">
        {[
          ["auto", "跟随分镜", "Auto"],
          ["stage", "原生场景", "Scene"],
          ...artworks,
        ].map(([id, zh, en]) => (
          <button
            className="pv-art-card"
            key={id}
            aria-pressed={prefs.stageArtwork === id}
            onClick={() => set({ stageArtwork: id })}
          >
            {id === "auto" ? (
              <Sparkles size={21} />
            ) : id === "stage" ? (
              <AudioLines size={21} />
            ) : (
              <img src={"/stage-art/" + id + ".jpg"} alt="" />
            )}
            <span>{t(zh, en)}</span>
          </button>
        ))}
      </div>
      <h3>{t("歌词字体", "Typeface")}</h3>
      <SlidingGroup className="pv-face-list">
        {[["auto", "跟随分镜", "Auto"], ...faces].map(
          ([id, zh, en, family]) => (
            <button
              key={id}
              aria-pressed={prefs.stageFace === id}
              onClick={() => set({ stageFace: id })}
              style={{
                fontFamily: family ? '"' + family + '",sans-serif' : "inherit",
              }}
            >
              {t(zh, en)}
            </button>
          ),
        )}
      </SlidingGroup>
      <h3>{t("文字排版", "Layout")}</h3>
      <SlidingGroup className="pv-layout-list">
        {layouts.map(([id, zh, en]) => (
          <button
            key={id}
            aria-pressed={prefs.stageLayout === id}
            onClick={() => set({ stageLayout: id })}
          >
            {t(zh, en)}
          </button>
        ))}
      </SlidingGroup>
    </div>
  );
}
