import { useRef, useLayoutEffect, useMemo, useState } from "react";
import { Art, useUI } from "./ui";
import {
  dress,
  loadFace,
  loadArtwork,
  paintCollection,
} from "./pvCollection.mjs";
import { automaticCut, editionKey } from "./pvAuto.mjs";
import { directShots } from "./pvDirection.mjs";
import { scoreTrack } from "./stageProgram.mjs";
import { lyricIndexAt } from "./lyrics.mjs";
import { createScenery, paintScene, ease } from "./pvScenery";
import { makeType, paintWords, decorateGlyph } from "./pvType";
import "./print.css";

import { orchestrate, departure } from "./pvEffects.mjs";
import { reveal, transitionOf } from "./pvReveal.js";
import { paintForeground } from "./pvForeground";
import { cameraProgram, cameraPose, applyCamera } from "./pvCamera.mjs";
import { typeSurround } from "./pvGraphics";
import { buildTracking, trackingText } from "./pvTracking";
import {
  cinemaPlan,
  cinemaTitle,
  paintPhoto,
  colorFamily,
  vocalLines,
  isPhoto,
} from "./pvCinema.mjs";
import { readStageEnergy } from "./audioOutput";
import { interlude } from "./pvInterlude";
import { paintJourney } from "./pvJourneyPaint";
import { routeShots, arrangeJourney, flight } from "./pvJourney.mjs";
import { paintFrame } from "./pvFrames.js";
export function MotionPrint({
  player,
  lines,
  mode,
  showLyrics,
  plan,
  settingsOpen,
}) {
  const { audio, current } = player;
  const { prefs, reduced, t } = useUI();
  const canvas = useRef(null),
    root = useRef(null);
  const inspection = useRef({ open: false, change: null });
  useLayoutEffect(() => {
    inspection.current.open = settingsOpen;
    inspection.current.change?.();
  }, [settingsOpen]);
  const previousPlan = useRef();
  const [duration, setDuration] = useState(audio.duration);
  const [coverColor, setCoverColor] = useState(null);
  const tint = coverColor?.key === current.cover ? coverColor.tint : "";
  const vocals = useMemo(
    () => vocalLines(lines, current),
    [lines, current.title, current.artist],
  );
  const edition = prefs.stageEditions?.[editionKey(current)] || 0;
  const program = useMemo(() => {
    const directed = directShots(
      scoreTrack(current, vocals, mode, current.duration || duration),
      mode,
      current,
      prefs.stageDirector,
      plan,
      prefs.stageStrength,
    );
    const automatic =
      mode === "auto" &&
      (prefs.stageDirector === "local" ||
        prefs.stageDirector === "cloud" ||
        (prefs.stageDirector === "model" && !plan?.length));
    const arranged = automatic
      ? automaticCut(
          directed,
          current,
          edition,
          prefs.stageDirector === "cloud" && !!plan?.length,
        )
      : directed;
    return routeShots(
      cameraProgram(
        cinemaPlan(
          orchestrate(
            dress(
              arranged,
              prefs.stageArtwork,
              prefs.stageFace,
              prefs.stageLayout,
            ),
            prefs.stageEffects,
          ),
          current,
          prefs.stageInterlude,
          mode === "auto" && prefs.stageArtwork === "auto",
          edition,
          tint,
        ),
        prefs.stageCamera,
        prefs.stageMotion,
      ),
      prefs.stageCameraStrength === 0 && prefs.stageRoute !== "page"
        ? "single"
        : prefs.stageRoute,
      prefs.stageDistance,
    );
  }, [
    edition,
    tint,
    vocals,
    prefs.stageInterlude,
    current.artist,
    current.provider,
    current.id,
    current.title,
    current.duration,
    lines,
    mode,
    duration,
    prefs.stageDirector,
    prefs.stageStrength,
    prefs.stageArtwork,
    prefs.stageFace,
    prefs.stageLayout,
    prefs.stageEffects,
    prefs.stageCamera,
    prefs.stageMotion,
    prefs.stageRoute,
    prefs.stageDistance,
    prefs.stageCameraStrength === 0,
    plan,
  ]);
  const { stagePalette, lyricScale, stageParticles, translation, karaoke } =
    prefs;
  useLayoutEffect(() => {
    const el = canvas.current,
      host = root.current,
      art = host.querySelector("img.art");
    const c = el.getContext("2d", { alpha: true });
    // 云端结果到达时保留旧画面，避免整帧闪回默认场景。
    let dissolve;
    if (
      previousPlan.current?.id === current.id &&
      (previousPlan.current.plan !== plan ||
        previousPlan.current.hasLyrics !== !!vocals.length ||
        previousPlan.current.edition !== edition ||
        previousPlan.current.tint !== tint) &&
      !reduced &&
      !audio.paused &&
      el.width > 300
    ) {
      dissolve = el.cloneNode(false);
      dissolve.removeAttribute("role");
      dissolve.removeAttribute("aria-label");
      dissolve.className = "print-transition";
      dissolve.tabIndex = -1;
      dissolve.setAttribute("aria-hidden", "true");
      dissolve.getContext("2d").drawImage(el, 0, 0);
      host.appendChild(dissolve);
      const fade = dissolve.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 440,
        easing: "ease-out",
        fill: "forwards",
      });
      fade.onfinish = () => dissolve.remove();
    }
    previousPlan.current = {
      id: current.id,
      plan,
      hasLyrics: !!vocals.length,
      edition,
      tint,
    };
    const display = {
      karaoke,
      translation,
      particles: stageParticles,
      cameraStrength: prefs.stageCameraStrength,
      decorate: decorateGlyph,
    };
    const types = new Map();
    let w,
      scale,
      layer,
      frame = 0,
      previousTime = -1,
      previousIndex = -1,
      preload;
    const pending = new Set();
    function hydrate(shot) {
      if (!shot) return;
      const key = shot.font + "|" + shot.background;
      if (pending.has(key) && !isPhoto(shot.background)) return;
      if (pending.has(key) && loadArtwork(shot.background)?.ready) return;
      pending.add(key);
      Promise.all([
        loadFace(shot.font),
        loadArtwork(shot.background)?.promise,
      ]).then(() => {
        if (mounted) {
          types.clear();
          refresh();
        }
      });
    }
    function prepare(shot) {
      if (!types.has(shot.id)) {
        if (types.size >= 12) types.delete(types.keys().next().value);
        const layout = makeType(c, shot, current, w, lyricScale / 100);
        if ((shot.scene === "kinetic" || shot.journey) && !shot.interlude)
          layout.tracking = buildTracking(c, layout, w, lyricScale / 100);
        if (shot.journey) layout.journey = arrangeJourney(layout, w);
        types.set(shot.id, layout);
      }
      return types.get(shot.id);
    }
    let left = inspection.current.offset ?? 0,
      from = left,
      to = left,
      started = 0;
    function focusPanel() {
      from = left;
      const panel = host.closest(".lyric-stage")?.querySelector(".pv-settings");
      to =
        inspection.current.open && panel && host.clientWidth > 690
          ? Math.min(0.54, (panel.offsetWidth + 34) / host.clientWidth)
          : 0;
      started = performance.now();
      refresh();
    }
    inspection.current.change = focusPanel;
    function render() {
      cancelAnimationFrame(frame);
      if (document.hidden || !layer) return;
      const now = audio.currentTime || 0;
      const moving = left !== to;
      if (moving)
        left =
          from +
          (to - from) *
            (reduced ? 1 : ease((performance.now() - started) / 360));
      if (reduced || Math.abs(left - to) < 0.0001) left = to;
      inspection.current.offset = left;
      if ((!audio.paused && !reduced) || left !== to)
        frame = requestAnimationFrame(render);
      if (
        !moving &&
        (now === previousTime ||
          (!audio.paused &&
            now > previousTime &&
            now - previousTime < 0.014 * (audio.playbackRate || 1)))
      )
        return;
      previousTime = now;
      const index = Math.max(0, lyricIndexAt(program, now));
      const shot = program[index],
        old = program[index - 1];
      if (!shot) return;
      if (index !== previousIndex) {
        previousIndex = index;
        host.className = "motion-print print-" + shot.scene;
        host.dataset.shot = String(shot.id);
        hydrate(shot);
        hydrate(old);
        hydrate(program[index + 1]);
        host.dataset.motion = shot.motion;
        host.dataset.camera = shot.take.lens;
        host.dataset.route = shot.journey?.path || "single";
        host.dataset.travel = shot.journey?.move || "";
        host.dataset.distance = String(shot.journey?.extent || 0);
        for (const id of [
          "composition",
          "foreground",
          "entry",
          "exit",
          "finish",
          "transition",
        ])
          host.dataset[id] = shot[id];
        host.dataset.cinema = shot.cinema
          ? shot.cinema.full
            ? "instrumental"
            : "bridge"
          : "";
        host.dataset.art = shot.background;
        host.dataset.face = shot.font;
        host.dataset.layout = shot.layout;
        host.dataset.accent = shot.accent || "";
        host.dataset.interlude = String(!!shot.interlude);
        el.setAttribute(
          "aria-label",
          shot.words?.map((word) => word.text).join("") ||
            current.title ||
            t("歌词列表", "Lyrics list"),
        );
        clearTimeout(preload);
        const next = program
          .slice(index + 1, index + 9)
          .find((n) => n.scene !== shot.scene);
        if (next)
          preload = setTimeout(() => {
            if (!document.hidden && !next.cinema && !isPhoto(next.background))
              layer(next.scene);
          }, 370);
      }
      const still = reduced || (audio.paused && now === 0);
      const sceneTime = reduced ? 2.7 : now;
      const filmChange = shot.cinema || old?.cinema;
      const span = Math.min(
        filmChange ? 2.4 : 0.76,
        shot.span * 0.36,
        (old?.span || 2) * 0.42,
      );
      const progress = !old || still ? 1 : ease((now - shot.time) / span);
      const changed =
        old &&
        (filmChange ||
          old.scene !== shot.scene ||
          old.background !== shot.background ||
          old.foreground !== shot.foreground ||
          old.composition !== shot.composition);
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.clearRect(0, 0, w, 900);
      const camera = (s) =>
        cameraPose(
          s,
          now,
          prefs.stageCameraStrength,
          still || s.journey?.fixed,
        );
      const energy =
        filmChange && !still && stageParticles
          ? readStageEnergy(audio, now)
          : 0;
      const backdrop = (s) => {
        c.save();
        if (
          s.cinema &&
          s.cinema.images !== "scene" &&
          stagePalette !== "custom"
        ) {
          const image = loadArtwork(s.background);
          const cover = s.cinema.images === "album" && art?.naturalWidth;
          paintPhoto(
            c,
            w,
            cover ? art : image?.ready ? image.img : art,
            s,
            now,
            still,
            energy,
            prefs.stageCameraStrength,
            stageParticles,
          );
          c.restore();
          return;
        }
        if (s.journey && !still && !s.journey.fixed) {
          const { parallaxX: x, parallaxY: y } = flight(
            program,
            s.id,
            now,
            prefs.stageCameraStrength,
          );
          if (x || y) applyCamera(c, w, { x, y, z: 1, r: 0 });
        }
        applyCamera(c, w, camera(s));
        const custom = stagePalette === "custom";
        if (
          custom ||
          !paintCollection(c, w, s, sceneTime, stageParticles, art, still)
        ) {
          paintScene(c, w, layer, s, sceneTime, s.seed, stageParticles, custom);
          if (!custom)
            paintFrame(c, w, s, sceneTime, layer(s.scene), art, still);
        }
        if (stageParticles) paintForeground(c, w, s, sceneTime);
        c.restore();
      };
      if (changed && progress < 1) {
        backdrop(old);
        c.save();
        if (filmChange) c.globalAlpha *= progress;
        else reveal(c, w, shot, progress);
        backdrop(shot);
        c.restore();
        if (!filmChange && transitionOf(shot) === "iris") {
          c.save();
          c.strokeStyle = "#ffdfa6";
          c.lineWidth = 3;
          c.globalAlpha = Math.sin(progress * Math.PI) * 0.8;
          c.beginPath();
          c.arc(
            w * (shot.flip ? 0.33 : 0.67),
            390,
            Math.hypot(0.68 * w, 520) * progress,
            0,
            Math.PI * 2,
          );
          c.stroke();
          c.restore();
        }
      } else backdrop(shot);
      c.save();
      if (left > 0) {
        c.translate(w * 0.5 * (1 - left), 422);
        c.scale(1 - left, 1 - left);
        c.translate(-w * 0.5, -422);
      }
      const paintSubject = (s, exit) => {
        if (s.cinema) return cinemaTitle(c, w, s, current, now, still);
        applyCamera(c, w, camera(s), true);
        if (s.interlude)
          return interlude(c, w, s, current, art, now, still, exit);
        const layout = prepare(s);
        if (s.journey && !still)
          return paintJourney(c, w, program, s.id, now, display, prepare);
        if (layout.tracking && !still)
          return trackingText(c, w, layout, now, display, exit);
        paintWords(c, w, layout, current, now, display, still, exit);
      };
      const continuous =
        !still && shot.journey && old?.journey?.group === shot.journey.group;
      if (!shot.cinema && (!shot.journey || still))
        typeSurround(c, w, program, index, now, still);
      const leaving = still || !old ? 1 : departure(old, shot, now);
      const swap =
        !still && old && !continuous && (shot.journey || old.journey);
      const cross = swap
        ? (now - shot.time) / Math.min(0.26, shot.span * 0.23, old.span * 0.26)
        : 1;
      if (!continuous && leaving < 1 && (!swap || cross < 0.52)) {
        c.save();
        c.globalAlpha = swap
          ? 1 - ease(cross / 0.52)
          : 1 - ease((leaving - 0.23) / 0.67);
        if (!old.journey?.fixed) c.translate(0, -68 * leaving * leaving);
        paintSubject(old, leaving);
        c.restore();
      }
      c.save();
      const out = still ? 0 : departure(shot, program[index + 1], now);
      c.globalAlpha =
        still || !old || continuous
          ? 1
          : swap
            ? ease((cross - 0.34) / 0.66)
            : ease((now - shot.time) / Math.min(0.25, shot.span * 0.16));
      paintSubject(shot, out);
      c.restore();
      c.restore();
    }
    function refresh() {
      previousTime = -1;
      render();
    }
    function resize(force = false) {
      const width = host.clientWidth,
        height = host.clientHeight;
      if (!width || !height) return;
      const d = Math.min(
        devicePixelRatio || 1,
        1.75,
        Math.sqrt(3200000 / (width * height)),
      );
      const nextWidth = Math.round(width * d),
        nextHeight = Math.round(height * d);
      if (
        force !== true &&
        layer &&
        el.width === nextWidth &&
        el.height === nextHeight
      )
        return;
      el.width = nextWidth;
      el.height = nextHeight;
      scale = el.height / 900;
      w = el.width / scale;
      types.clear();
      layer = createScenery(
        w,
        scale,
        stagePalette,
        art,
        program[0]?.seed || 32,
      );
      if (inspection.current.open || left) focusPanel();
      else refresh();
    }
    const metadata = () => setDuration(audio.duration);
    const events = [
      "playing",
      "pause",
      "seeked",
      "seeking",
      "ratechange",
      "loadedmetadata",
    ];
    audio.addEventListener("timeupdate", render);
    events.forEach((name) => audio.addEventListener(name, refresh));
    audio.addEventListener("loadedmetadata", metadata);
    document.addEventListener("visibilitychange", refresh);
    function sampleCover() {
      if (
        art?.naturalWidth &&
        current.cover &&
        coverColor?.key !== current.cover
      )
        setCoverColor({ key: current.cover, tint: colorFamily(art) });
    }
    const loaded = () => {
      sampleCover();
      resize(true);
    };
    sampleCover();
    art?.addEventListener("load", loaded);
    let mounted = true;
    hydrate(program[0]);
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(preload);
      mounted = false;
      dissolve?.remove();
      inspection.current.change = null;
      observer.disconnect();
      art?.removeEventListener("load", loaded);
      audio.removeEventListener("timeupdate", render);
      events.forEach((name) => audio.removeEventListener(name, refresh));
      audio.removeEventListener("loadedmetadata", metadata);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [
    program,
    audio,
    current.id,
    current.cover,
    current.artist,
    current.title,
    stagePalette,
    lyricScale,
    prefs.stageCameraStrength,
    stageParticles,
    karaoke,
    translation,
    reduced,
    t,
  ]);
  return (
    <div className="motion-print" ref={root}>
      <div hidden>
        <Art track={current} />
      </div>
      <canvas
        ref={canvas}
        aria-label={current.title}
        role="button"
        tabIndex={0}
        className="print-camera"
        onClick={showLyrics}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            showLyrics();
          }
        }}
      />
    </div>
  );
}
