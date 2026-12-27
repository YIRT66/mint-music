import { useEffect, useRef } from "react";

// 每条等高线在相邻采样点间平滑推进，远处的波纹更浅、速度更慢。
export function Wave({ still }) {
  const canvas = useRef(null);
  useEffect(() => {
    const c = canvas.current,
      ctx = c.getContext("2d");
    let w,
      h,
      raf,
      nextFrame = 0;
    function resize() {
      const d = Math.min(window.devicePixelRatio, 1.6);
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = w * d;
      c.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      if (still) draw(0);
    }
    function draw(ms) {
      const time = ms * 0.00043;
      ctx.clearRect(0, 0, w, h);
      for (let layer = 0; layer < 3; layer++) {
        const phase = layer * 2.15 + time * (0.62 + 0.16 * layer);
        const gradient = ctx.createLinearGradient(0, h * 0.38, 0, h);
        gradient.addColorStop(0, "rgba(190,211,210,.40)");
        gradient.addColorStop(0.51, "rgba(226,239,236,.66)");
        gradient.addColorStop(1, "rgba(255,255,255,.95)");
        const height = (x, z) =>
          h *
          (0.7 +
            layer * 0.064 +
            0.088 * Math.sin(x * 5.9 + phase + z * 1.8) +
            0.067 * Math.cos(x * 8.6 - phase * 0.74 + z * 0.58) +
            0.032 * Math.sin(x * 12 + time * 0.63 + layer * 0.9) +
            z * (0.3 + 0.09 * Math.cos(x * 4 + phase)));
        for (let line = 0; line <= 36; line++) {
          const z = line / 36;
          ctx.beginPath();
          for (let k = 0; k <= 88; k++) {
            const x = k / 88;
            ctx.lineTo(x * w, height(x, z));
          }
          if (!line) {
            ctx.lineTo(w, h);
            ctx.lineTo(0, h);
            ctx.closePath();
            ctx.fillStyle = gradient;
            ctx.fill();
          } else {
            ctx.strokeStyle = "rgba(255,255,255," + 0.74 * (1 - z) + ")";
            ctx.lineWidth = 1.05;
            ctx.stroke();
          }
        }
      }
    }
    function frame(ms) {
      if (ms + 1 >= nextFrame) {
        draw(ms);
        nextFrame = Math.max(nextFrame, ms - 8) + 1000 / 60;
      }
      raf = requestAnimationFrame(frame);
    }
    resize();
    window.addEventListener("resize", resize);
    if (!still) frame(0);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [still]);
  return <canvas className="waves" aria-hidden="true" ref={canvas} />;
}
