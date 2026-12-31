import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { visibleRange } from "./rowWindow.mjs";

function scrollParent(node) {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    if (/^(auto|scroll)$/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return document.scrollingElement;
}

export function useWindowedRows(count, self = false) {
  const ref = useRef(null);
  const scroll = useRef(null);
  const enabled = count > 100;
  const [range, setRange] = useState(null);
  const size = range?.row || (self ? 60 : 62);
  const start = enabled ? Math.min(range?.start || 0, Math.max(0,count - 1)) : 0;
  const end = enabled ? Math.min(count,Math.max(start + 1,range?.end || 36)) : count;
  const center = useCallback(index => scroll.current?.(index), []);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const parent = self ? node : scrollParent(node);
    const row = node.querySelector(self ? ".queue-row" : ".song");
    if (!row || !parent) return;
    let frame = 0, current, height, origin, rowHeight;
    const update = () => {
      frame = 0;
      if (!enabled || !rowHeight || !height) return;
      const next = visibleRange(count, rowHeight, parent.scrollTop - origin, height, current);
      if (next !== current) {
        current = next;
        setRange(next);
      }
    };
    const measure = () => {
      if (frame) cancelAnimationFrame(frame);
      const item = node.querySelector(self ? ".queue-row" : ".song");
      rowHeight = item?.offsetHeight || rowHeight;
      height = parent.clientHeight;
      origin = self ? 0 : node.getBoundingClientRect().top - parent.getBoundingClientRect().top + parent.scrollTop - parent.clientTop;
      update();
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scroll.current = (index) => {
      if (!rowHeight || index < 0 || index >= count) return;
      parent.scrollTop = Math.max(0, origin + (index + 0.5) * rowHeight - height / 2);
      if (frame) cancelAnimationFrame(frame);
      update();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    if (enabled) {
      if (!self) {
        observer.observe(node);
        if (node.parentElement !== parent) observer.observe(node.parentElement);
      }
      parent.addEventListener("scroll",schedule,{passive:true});
    }
    return () => {
      scroll.current = null;
      observer.disconnect();
      parent.removeEventListener("scroll",schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  },[count,self,enabled]);
  return { ref,start,end,center,before:start*size,after:(count-end)*size };
}
