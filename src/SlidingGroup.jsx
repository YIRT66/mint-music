import { useLayoutEffect, useRef } from "react";
import "./slidingGroup.css";

// 保留原按钮和键盘焦点，在容器的坐标系里移动同一个选中标记。
export function SlidingGroup({ children, className = "", ...props }) {
  const root = useRef(null);
  useLayoutEffect(() => {
    const group = root.current;
    let current;
    function place() {
      const button = group.querySelector(
        ':scope > button[aria-pressed="true"]',
      );
      if (!button || !button.offsetWidth) {
        group.removeAttribute("data-marker");
        current = undefined;
        return;
      }
      const rect = [
        button.offsetLeft,
        button.offsetTop,
        button.offsetWidth,
        button.offsetHeight,
      ];
      if (
        current?.button === button &&
        rect.every((v, i) => v === current.rect[i])
      )
        return;
      group.dataset.marker =
        current && current.button !== button ? "slide" : "still";
      rect.forEach((value, i) =>
        group.style.setProperty("--mark-" + "xywh"[i], value + "px"),
      );
      current = { button, rect };
    }
    const size = new ResizeObserver(place);
    function watch() {
      size.disconnect();
      size.observe(group);
      for (const button of group.children) size.observe(button);
      place();
    }
    const content = new MutationObserver((records) => {
      if (records.some((r) => r.type === "childList" && r.target === group))
        watch();
      else place();
    });
    content.observe(group, {
      attributes: true,
      attributeFilter: ["aria-pressed"],
      childList: true,
      subtree: true,
    });
    watch();
    return () => {
      content.disconnect();
      size.disconnect();
    };
  }, []);
  return (
    <div {...props} ref={root} className={className + " sliding-group"}>
      {children}
    </div>
  );
}
