import { useEffect } from "react";

// 滚动动画仅绑定实际滚动的面板。触控板、横向手势和嵌套列表保留浏览器行为。
export function useSmoothWheel(ref, enabled, resetKey) {
  useEffect(() => {
    const node = ref.current;
    if (!enabled || !node) return;
    let frame = 0,
      target = 0,
      last = 0;
    function cancel() {
      if (frame) cancelAnimationFrame(frame);
      frame = last = 0;
    }
    function tick(now) {
      target = Math.min(
        target,
        Math.max(0, node.scrollHeight - node.clientHeight),
      );
      const diff = target - node.scrollTop;
      const dt = last ? Math.min(50, now - last) : 16;
      last = now;
      const step = diff * (1 - Math.exp(-dt / 54));
      if (Math.abs(diff) < 1.5 || Math.abs(step) < 0.5) {
        node.scrollTop = target;
        frame = last = 0;
        return;
      }
      node.scrollTop += step;
      frame = requestAnimationFrame(tick);
    }
    function wheel(e) {
      if (
        e.defaultPrevented ||
        !e.cancelable ||
        e.ctrlKey ||
        e.shiftKey ||
        e.deltaX ||
        !e.deltaY ||
        e.target.closest(
          "textarea,select,.settings-nav,.import-toolbar,.workshop-list,[role=listbox],dialog",
        )
      )
        return;
      if (!e.deltaMode && Math.abs(e.deltaY) < 55) {
        cancel();
        return;
      }
      for (
        let child = e.target;
        child && child !== node;
        child = child.parentElement
      ) {
        if (
          child.scrollHeight > child.clientHeight + 1 &&
          /^(auto|scroll)$/.test(getComputedStyle(child).overflowY)
        )
          return;
      }
      const max = node.scrollHeight - node.clientHeight;
      if (max <= 0) return;
      const delta =
        e.deltaY *
        (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? node.clientHeight : 1);
      const base =
        frame && (target - node.scrollTop) * delta > 0
          ? target
          : node.scrollTop;
      target = Math.max(0, Math.min(max, base + delta));
      e.preventDefault();
      if (!frame) frame = requestAnimationFrame(tick);
    }
    node.addEventListener("wheel", wheel, { passive: false });
    node.addEventListener("pointerdown", cancel, { passive: true });
    return () => {
      cancel();
      node.removeEventListener("wheel", wheel);
      node.removeEventListener("pointerdown", cancel);
    };
  }, [ref, enabled, resetKey]);
}
