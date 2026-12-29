import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useRef, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { useUI } from "./ui";
import { effects, option } from "./pvEffects.mjs";
import { loadArtwork, loadFace } from "./pvCollection.mjs";
import { makeType, paintWords } from "./pvType";
import { paintFrame } from "./pvFrames";
import { paintForeground } from "./pvForeground";
import { reveal } from "./pvReveal";
import { printModes } from "./stageProgram.mjs";

const art = {
  garden: "blossom",
  film: "dawn",
  orbitarium: "stars",
  lake: "lilies",
  facets: "crab",
  plain: "wave",
};
// 缩略图直接调用播放时的渲染器。仅在指针悬停或键盘聚焦时重播。
function Preview({ field, value, label, active, pick }) {
  const ref = useRef(null);
  const { reduced, t } = useUI();
  useEffect(() => {
    const el = ref.current,
      c = el.getContext("2d"),
      btn = el.parentElement;
    const texture = loadArtwork(art[value] || "stars"),
      other = loadArtwork("blossom");
    const shot = {
      scene: value === "garden" ? "letterpress" : "festival",
      time: 0,
      span: 2.4,
      id: 0,
      seed: 7,
      hero: 1,
      words: Array.from(t("星河", "Aa"), (text, i) => ({
        text,
        start: 0.37 + i * 0.31,
        duration: 0.45,
      })),
      power: 1,
      motion: "wave",
      font: "xiao",
      layout: "wide",
      entry: "sail",
      exit: "wind",
      finish: "plain",
      accent: "#ffcd82",
      [field]: value,
    };
    let raf,
      disposed = false,
      start = 0,
      last = -100,
      layout;
    const draw = (elapsed, animated) => {
      c.setTransform(el.width / 1600, 0, 0, el.height / 900, 0, 0);
      c.fillStyle = "#17213a";
      c.fillRect(0, 0, 1600, 900);
      const phase = animated ? (elapsed / 1700) % 1 : 0.5;
      if (field === "foreground") {
        c.save();
        c.translate(800, 450);
        c.scale(1.32, 1.18);
        c.translate(-800, -450);
        paintForeground(c, 1600, shot, 4 + phase * 3);
        c.restore();
      } else if (field === "composition" || field === "transition") {
        if (!texture.ready) return;
        c.drawImage(texture.img, 0, 0, 1600, 900);
        if (field === "composition")
          paintFrame(c, 1600, shot, 3 + phase * 3, texture.img, null, true);
        else if (other.ready) {
          c.save();
          reveal(c, 1600, shot, animated ? phase : 0.405);
          c.drawImage(other.img, 0, 0, 1600, 900);
          c.restore();
        }
      } else {
        const time =
          field === "entry"
            ? animated
              ? phase * 1.42
              : 0.32
            : field === "exit"
              ? 1.3
              : 0.66 + phase * 0.95;
        const out =
          field === "exit"
            ? animated
              ? Math.max(0, phase * 1.3 - 0.2)
              : 0.45
            : 0;
        layout ??= makeType(c, shot, {}, 1600, 1.55);
        c.save();
        c.translate(800, 455);
        c.scale(1.36, 1.36);
        c.translate(-800, -407);
        paintWords(c, 1600, layout, {}, time, { karaoke: false }, false, out);
        c.restore();
      }
    };
    const tick = (now) => {
      if (now - last > 32) {
        draw(Math.max(0, now - start), true);
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    function play() {
      if (reduced || raf) return;
      start = performance.now();
      raf = requestAnimationFrame(tick);
    }
    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      draw(0, false);
    }
    draw(0, false);
    Promise.all([texture.promise, other.promise, loadFace("xiao")]).then(() => {
      if (!disposed) {
        layout = null;
        if (!raf) draw(0, false);
      }
    });
    btn.addEventListener("pointerenter", play);
    btn.addEventListener("pointerleave", stop);
    btn.addEventListener("focus", play);
    btn.addEventListener("blur", stop);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      btn.removeEventListener("pointerenter", play);
      btn.removeEventListener("pointerleave", stop);
      btn.removeEventListener("focus", play);
      btn.removeEventListener("blur", stop);
    };
  }, [field, value, reduced, t]);
  return (
    <button aria-pressed={active} onClick={pick} className="pv-fx-card">
      <canvas ref={ref} width="224" height="126" aria-hidden />
      <span>{label}</span>
      {active && <Check size={14} strokeWidth={3} />}
    </button>
  );
}
export function StageEffects({ selected, choose }) {
  const { prefs, t } = useUI();
  const [field, setField] = useState("composition");
  const settings = prefs.stageEffects || {};
  const values = effects.find(([id]) => id === field)[3];
  const current = option(field, settings[field]);
  function change(value) {
    const patch = { stageEffects: { ...settings, [field]: value } };
    if (field === "foreground" && value !== "auto" && value !== "none")
      patch.stageParticles = true;
    if (!printModes.includes(selected[0]) && selected[0] !== "auto")
      patch.stageScene = "auto";
    if (
      field === "composition" &&
      prefs.stagePalette === "custom" &&
      value !== "auto"
    )
      patch.stagePalette = "midnight";
    choose(patch);
  }
  return (
    <div className="pv-fx">
      <SlidingGroup className="pv-fx-tabs">
        {effects.map(([id, zh, en]) => (
          <button
            key={id}
            onClick={() => setField(id)}
            aria-pressed={field === id}
            data-set={option(id, settings[id]) !== "auto"}
          >
            {t(zh, en)}
          </button>
        ))}
      </SlidingGroup>
      <div className="pv-fx-header">
        <button
          className="pv-fx-follow"
          aria-pressed={current === "auto"}
          onClick={() => change("auto")}
        >
          {current === "auto" && <Check size={13} />}
          {t("跟随分镜", "Automatic")}
        </button>
        <button onClick={() => choose({ stageEffects: {} })}>
          <RotateCcw size={13} />
          {t("重置动效", "Reset effects")}
        </button>
      </div>
      <div key={field} className="pv-fx-grid">
        {values.map(([value, zh, en]) => (
          <Preview
            key={value}
            label={t(zh, en)}
            field={field}
            value={value}
            active={value === current}
            pick={() => change(value)}
          />
        ))}
      </div>
    </div>
  );
}
