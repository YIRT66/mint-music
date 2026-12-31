import { useEffect } from "react";

// 只在全屏播放中收起工具栏。指针移动时不让播放器整树重新渲染。
export function usePlayerChrome(enabled) {
  useEffect(() => {
    if (!enabled) return;
    const shell = document.querySelector(".shell");
    if (!shell) return;
    const controls = ".lyric-top, .playerbar, .design-pop, .drawer, .picker-menu, .discussion-panel, .follow, .scrim, dialog, .track-popover";
    let timer, last = 0, held = false, quiet = false;
    function show() {
      if (!quiet) return;
      quiet = false;
      delete shell.dataset.quiet;
    }
    function check() {
      const remaining = 3000 - (performance.now() - last);
      if (remaining > 0) {
        timer = setTimeout(check, Math.ceil(remaining));
        return;
      }
      timer = 0;
      if (held || document.hidden || document.querySelector("dialog[open],.design-pop,.drawer,.picker-menu,.discussion-panel,.track-popover") ||
          shell.querySelector(":is(.lyric-top,.playerbar,.follow):hover") ||
          document.activeElement?.matches?.(":focus-visible") && document.activeElement.closest(controls)) {
        timer = setTimeout(check, 600);
        return;
      }
      shell.dataset.quiet = "true";
      quiet = true;
    }
    function wake(e) {
      if (e?.type === "pointerdown") held = true;
      if (e && ["pointercancel","pointerup","blur"].includes(e.type)) held = false;
      show();
      last = performance.now();
      if (!timer) timer = setTimeout(check, 3000);
    }
    const events = ["pointermove","pointerdown","pointerup","pointercancel","focusin","keydown","wheel","blur","visibilitychange"];
    events.forEach(event => window.addEventListener(event, wake, {capture:true, passive:true}));
    wake();
    return () => {
      clearTimeout(timer);
      events.forEach(event=>window.removeEventListener(event,wake,true));
      show();
    };
  }, [enabled]);
}
