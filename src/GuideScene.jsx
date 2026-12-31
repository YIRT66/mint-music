import {android} from "./androidBridge.mjs";
import { useEffect, useRef } from "react";
import { useUI, accentColors } from "./ui";
// 与 PV 的浮名模式使用相同的图形、笔触与视差。引导不载入歌词引擎和用户的自定义壁纸。
export function GuideScene({ step }) {
  const { prefs, reduced } = useUI();
  const canvas = useRef(),
    sceneState = useRef();
  sceneState.current = { step, accent: prefs.accent };
  useEffect(() => {
    if (!__FOLIA_AVAILABLE__) return;
    const el = canvas.current,
      ctx = el.getContext("2d");
    if (!ctx) return;
    let stopped = false,
      frame,
      observer;
    const url = new URL("/folia-local/intro.mjs", document.baseURI).href;
    import(/* @vite-ignore */ url)
      .then(({ buildFumeBackgroundScene, drawFumeBackground }) => {
        if (stopped) return;
        let w,
          h,
          scene,
          progress = 0,
          last = 0,
          scale = 1;
        function size() {
          w = el.clientWidth;
          h = el.clientHeight;
          scale = Math.min(devicePixelRatio, android ? 1 : 1.4, 1600 / Math.max(1, w));
          el.width = Math.round(w * scale);
          el.height = Math.round(h * scale);
          scene = buildFumeBackgroundScene({
            viewport: { width: w, height: h },
            world: { width: w * 1.72, height: h * 1.76 },
            seed: "mint-music-print-23",
          });
          if (reduced) paint(0);
        }
        function paint(now) {
          if (stopped) return;
          if (!reduced) frame = requestAnimationFrame(paint);
          const { step, accent } = sceneState.current;
          if (!reduced && now - last < (android && step > 0 && step < 6 ? 64 : 32)) return;
          const delta = Math.min(64, now - last);
          last = now;
          progress +=
            ((step > 0 && step < 6 ? 1 : 0) - progress) *
            (reduced ? 1 : 1 - Math.exp(-delta / 420));
          const time = now * 0.001;
          const theme = {
            secondaryColor: "#3b8be1",
            accentColor: accent === "ink" ? "#00ac86" : accentColors[accent],
          };
          ctx.setTransform(scale, 0, 0, scale, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.save();
          ctx.translate(w * (0.5 + progress * 0.21), h * 0.5);
          const z = 0.93 + Math.cos(time * 0.22) * 0.07 + progress * 0.12;
          ctx.scale(z, z);
          ctx.translate(
            -scene.width * (0.5 + 0.072 * Math.sin(time * 0.24)),
            -scene.height * (0.5 + 0.068 * Math.cos(time * 0.22)),
          );
          drawFumeBackground({
            context: ctx,
            scene,
            theme,
            time,
            objectOpacityMultiplier: 1.85,
            audioLevels: {
              power: 0.45,
              mid: 0.35,
              bass: 0.45,
              treble: 0.4,
              vocal: 0.38,
              lowMid: 0.4,
            },
          });
          ctx.restore();
        }
        observer = new ResizeObserver(size);
        observer.observe(el);
        size();
        if (!reduced) frame = requestAnimationFrame(paint);
      })
      .catch(() => {
        if (!stopped) el.hidden = true;
      });
    return () => {
      stopped = true;
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [reduced, reduced ? step : 0, reduced ? prefs.accent : ""]);
  return (
    <div className="guide-scene" aria-hidden="true">
      <div className="guide-landscape" />
      <canvas ref={canvas} />
      <div className="guide-print" />
    </div>
  );
}
