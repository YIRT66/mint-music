import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useRef, useState } from "react";
import { useUI } from "./ui";
import { distances, routes, routeShots, arrangeJourney } from "./pvJourney.mjs";
import { buildTracking } from "./pvTracking";
import { paintJourney } from "./pvJourneyPaint";
import { lenses, moves, cameraPose, applyCamera } from "./pvCamera.mjs";
import { paintScene, createScenery } from "./pvScenery";
import { printModes } from "./stageProgram.mjs";
import { paintWords, makeType, decorateGlyph } from "./pvType";
import { orchestrate } from "./pvEffects.mjs";
export function StageCamera({ choose, selected, current }) {
  const { prefs, t, reduced } = useUI();
  const ref = useRef(null);
  const [preview, show] = useState(null);
  const lens = preview?.lens || prefs.stageCamera,
    motion = preview?.motion || prefs.stageMotion;
  const amount = prefs.stageCameraStrength;
  const distance = preview?.distance ?? prefs.stageDistance;
  const route =
    preview?.route ??
    (preview?.distance
      ? ["page", "single"].includes(prefs.stageRoute)
        ? "wander"
        : prefs.stageRoute
      : preview ||
          ((lens === "lock" || amount === 0) && prefs.stageRoute !== "page")
        ? "single"
        : prefs.stageRoute);
  useEffect(() => {
    const el = ref.current,
      c = el.getContext("2d");
    const layer = createScenery(1600, 0.45, prefs.stagePalette, null, 11);
    const start = performance.now();
    let last = -100,
      raf;
    const [shot] = orchestrate([
      {
        scene: "coast",
        background: "stage",
        span: 4.2,
        time: 0,
        end: 4.2,
        hero: 1,
        flip: true,
        id: 0,
        power: 1,
        seed: 31,
        layout: "wide",
        font: "smiley",
        motion: motion === "auto" ? "wave" : motion,
        words: Array.from(t("海上微光", "Glow"), (text, i) => ({
          text,
          start: 0.26 + i * 0.45,
          duration: 0.48,
        })),
      },
    ]);
    shot.take = {
      lens: lens === "auto" ? "slide" : lens,
      start: 0,
      stop: 4.2,
      sign: 1,
    };
    const layout = makeType(c, shot, current, 1600, 1);
    const cycle = route && route !== "single" ? 7.8 : 4.2;
    const samples = [
      t("海上有微光", "Ocean glows"),
      t("向远方航行", "Sailing away"),
      t("越过了山谷", "Over the hills"),
      t("直到天亮时", "At daybreak"),
    ];
    const take = {
      ...shot.take,
      stop: cycle,
      lens: preview?.route && lens === "lock" ? "float" : shot.take.lens,
    };
    const reel = routeShots(
      samples.map((line, i) => ({
        ...shot,
        take,
        id: i,
        time: i * 1.95,
        end: (i + 1) * 1.95,
        span: 1.95,
        layout: "wide",
        font: "tracking",
        words: Array.from(line, (text, j) => ({
          text,
          start: i * 1.95 + (j * 1.65) / line.length,
          duration: 1.65 / line.length,
        })),
      })),
      route,
      distance,
    );
    const pages = reel.map((s) => {
      if (!s.journey) return null;
      const page = makeType(c, s, current, 1600, 1);
      page.tracking = buildTracking(c, page, 1600, 1);
      page.journey = arrangeJourney(page, 1600);
      return page;
    });
    function frame(ms) {
      if (!reduced) raf = requestAnimationFrame(frame);
      if (ms - last < 33) return;
      last = ms;
      const age = reduced ? 2.8 : (Math.max(0, ms - start) / 1000) % cycle;
      const pose = cameraPose(
        pages[0] ? reel[0] : shot,
        age,
        amount,
        reduced || route === "page",
      );
      c.setTransform(0.45, 0, 0, 0.45, 0, 0);
      c.save();
      applyCamera(c, 1600, pose);
      paintScene(c, 1600, layer, shot, age + 1, 11, false, false);
      c.restore();
      c.save();
      applyCamera(c, 1600, pose, true);
      if (pages[0]) {
        c.globalAlpha = reduced
          ? 1
          : Math.min(1, age / 0.19, (cycle - age) / 0.32);
        paintJourney(
          c,
          1600,
          reel,
          Math.min(3, Math.floor(age / 1.95)),
          age,
          {
            cameraStrength: amount || 100,
            karaoke: true,
            particles: prefs.stageParticles,
            decorate: decorateGlyph,
          },
          (s) => pages[s.id],
        );
      } else
        paintWords(
          c,
          1600,
          layout,
          current,
          age,
          { karaoke: true },
          reduced,
          Math.max(0, (age - 3.58) / 0.62),
        );
      c.restore();
    }
    frame(start);
    return () => cancelAnimationFrame(raf);
  }, [
    current.id,
    prefs.stagePalette,
    amount,
    lens,
    motion,
    route,
    distance,
    prefs.stageParticles,
    reduced,
    t,
  ]);
  function set(patch) {
    choose({
      ...patch,
      ...(patch.stageCamera === "lock" ? { stageRoute: "single" } : {}),
      ...(!printModes.includes(selected[0]) && selected[0] !== "auto"
        ? { stageScene: "auto" }
        : {}),
    });
  }
  const options = (list, key, name) => (
    <SlidingGroup className="pv-camera-options">
      {list.map(([id, zh, en]) => (
        <button
          key={id}
          aria-pressed={prefs[key] === id}
          onPointerEnter={() => show({ [name]: id })}
          onPointerLeave={() => show(null)}
          onClick={() => set({ [key]: id })}
        >
          {t(zh, en)}
        </button>
      ))}
    </SlidingGroup>
  );
  return (
    <div className="pv-material pv-camera">
      <canvas
        ref={ref}
        width={720}
        height={405}
        aria-label={t("镜头预览", "Camera preview")}
      />
      <h3>
        {t("运镜方式", "Camera")}
        <button
          onClick={() => {
            show(null);
            set({
              stageRoute: "auto",
              stageDistance: "auto",
              stageCamera: "auto",
              stageCameraStrength: 100,
              stageMotion: "auto",
            });
          }}
        >
          {t("恢复自动", "Reset")}
        </button>
      </h3>
      {options(lenses, "stageCamera", "lens")}
      <h3>{t("连续运镜", "Lyric path")}</h3>
      <SlidingGroup className="pv-camera-options pv-routes">
        {routes.map(([id, zh, en]) => (
          <button
            key={id}
            aria-pressed={prefs.stageRoute === id}
            onPointerEnter={() => show({ route: id })}
            onPointerLeave={() => show(null)}
            onFocus={() => show({ route: id })}
            onBlur={() => show(null)}
            onClick={() =>
              set({
                stageRoute: id,
                ...(id !== "single" &&
                (prefs.stageCamera === "lock" || amount === 0)
                  ? { stageCamera: "auto", stageCameraStrength: 100 }
                  : {}),
              })
            }
          >
            {t(zh, en)}
          </button>
        ))}
      </SlidingGroup>
      <h3>{t("句间距离", "Travel distance")}</h3>
      <SlidingGroup className="pv-camera-options pv-distance">
        {distances.map(([id, zh, en]) => (
          <button
            key={id}
            aria-pressed={prefs.stageDistance === id}
            onPointerEnter={() => show({ distance: id })}
            onPointerLeave={() => show(null)}
            onFocus={() => show({ distance: id })}
            onBlur={() => show(null)}
            onClick={() =>
              set({
                stageDistance: id,
                ...(["page", "single"].includes(prefs.stageRoute)
                  ? { stageRoute: "wander" }
                  : {}),
                ...(lens === "lock" || !amount
                  ? { stageCamera: "auto", stageCameraStrength: 100 }
                  : {}),
              })
            }
          >
            {t(zh, en)}
          </button>
        ))}
      </SlidingGroup>
      <label className="pv-level">
        <span>
          {t("运镜幅度", "Camera movement")}
          <output>{amount}%</output>
        </span>
        <input
          type="range"
          min="0"
          max="160"
          step="5"
          value={amount}
          style={{ "--played": amount / 1.6 + "%" }}
          onChange={(e) => set({ stageCameraStrength: +e.target.value })}
        />
      </label>
      <h3>{t("文字运动", "Type motion")}</h3>
      {options(moves, "stageMotion", "motion")}
    </div>
  );
}
