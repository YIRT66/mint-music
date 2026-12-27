import { useCallback, useLayoutEffect, useRef } from "react";

const parts = [
  ".immersive .sleeve",
  ".immersive .lyric-content",
  ".listening-art",
  ".listen-queue",
  ".playerbar .track-info",
  ".playerbar .transport",
  ".playerbar .extras",
];

// 用布局坐标记录终点，避免把正在播放的入场动画算进下一次位移。
function measure(shell) {
  const boxes = new Map();
  const centerX = shell.clientWidth / 2,
    centerY = shell.clientHeight / 2;
  for (const selector of parts) {
    const node = shell.querySelector(selector);
    if (!node) continue;
    const width = node.offsetWidth,
      height = node.offsetHeight;
    if (!width || !height) continue;
    let x = width / 2 - centerX;
    let y =
      height / 2 - (selector.startsWith(".playerbar") ? centerY * 2 : centerY);
    for (
      let parent = node;
      parent && parent !== shell;
      parent = parent.offsetParent
    ) {
      x += parent.offsetLeft;
      y += parent.offsetTop;
    }
    boxes.set(selector, { node, x, y, width });
  }
  return boxes;
}

export function usePlayerMotion(
  reduced,
  fullscreen,
  lyrics,
  list,
  style,
  drawer,
) {
  const motion = useRef(null);
  useLayoutEffect(() => {
    const shell = document.querySelector(".shell");
    if (reduced || !shell) return;
    let previous = measure(shell);
    const running = new Map();
    let resizeFrame = 0,
      lastResize = 0;
    const play = (node, frames, duration) => {
      running.get(node)?.cancel();
      const animation = node.animate(frames, {
        duration,
        easing: "cubic-bezier(.2,.78,.2,1)",
      });
      running.set(node, animation);
      animation.oncancel = animation.onfinish = () => {
        if (running.get(node) === animation) running.delete(node);
      };
    };
    const update = (rapid = false) => {
      const next = measure(shell);
      for (const [node, animation] of running)
        if (!node.isConnected || document.hidden) {
          animation.cancel();
          running.delete(node);
        }
      if (document.hidden) {
        previous = next;
        return;
      }
      const moves = [];
      for (const [selector, box] of next) {
        const last = previous.get(selector);
        if (!last || last.node !== box.node) continue;
        let dx = last.x - box.x,
          dy = last.y - box.y;
        const art = box.node.matches(".sleeve, .listening-art");
        let ratio = art ? last.width / box.width : 1;
        if (
          Math.abs(dx) < 0.5 &&
          Math.abs(dy) < 0.5 &&
          Math.abs(ratio - 1) < 0.001
        )
          continue;
        // 连续切换时从上一帧实际显示的位置接续。
        if (running.has(box.node)) {
          const computed = getComputedStyle(box.node);
          const [x, y] = computed.translate.split(" ").map(parseFloat);
          dx += x || 0;
          dy += y || 0;
          ratio *= parseFloat(computed.scale) || 1;
        }
        const scale = Math.max(0.68, Math.min(1.36, ratio));
        moves.push([
          box.node,
          [
            { translate: dx + "px " + dy + "px", scale: String(scale) },
            { translate: "0px 0px", scale: "1" },
          ],
          rapid ? (art ? 155 : 125) : art ? 405 : 320,
        ]);
      }
      previous = next;
      for (const move of moves) play(...move);
    };
    motion.current = {
      update,
      capture: () => {
        previous = measure(shell);
      },
    };
    const observer = new ResizeObserver(() => {
      if (resizeFrame) return;
      resizeFrame = requestAnimationFrame((now) => {
        resizeFrame = 0;
        update(lastResize > 0 && now - lastResize < 85);
        lastResize = now;
      });
    });
    observer.observe(shell);
    const onFullscreen = () => {
      update();
      const video = shell.querySelector(".bili-picture video");
      if (video && video.offsetWidth)
        play(
          video,
          [
            { scale: ".965", opacity: 0.8 },
            { scale: "1", opacity: 1 },
          ],
          280,
        );
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      motion.current = null;
      observer.disconnect();
      cancelAnimationFrame(resizeFrame);
      document.removeEventListener("fullscreenchange", onFullscreen);
      for (const animation of running.values()) animation.cancel();
      running.clear();
    };
  }, [reduced]);
  useLayoutEffect(() => {
    motion.current?.update();
  }, [fullscreen, lyrics, list, style, drawer]);
  return useCallback(() => motion.current?.capture(), []);
}
