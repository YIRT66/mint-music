import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

// 菜单挂在根节点之外，避开滚动容器和入场动画的裁切。
export function Picker({
  label,
  options,
  value,
  onChange,
  className = "",
  menuClassName = "",
  heading,
  hint,
  menuWidth = 220,
  title,
}) {
  const anchor = useRef(null),
    panel = useRef(null),
    id = useId();
  const index = Math.max(
    0,
    options.findIndex((x) => x.value === value),
  );
  const [open, setOpen] = useState(false),
    [focus, setFocus] = useState(index);
  const selected = options[index] || {};
  function close() {
    setOpen(false);
    anchor.current?.focus({ preventScroll: true });
  }
  function pick(i) {
    const item = options[i];
    if (!item || item.disabled) return;
    close();
    onChange(item.value);
  }
  useLayoutEffect(() => {
    if (!open) return;
    const box = panel.current,
      button = anchor.current;
    function place() {
      const r = button.getBoundingClientRect(),
        gap = 7;
      const bottom = innerHeight - r.bottom - 16,
        top = r.top - 16;
      const above = bottom < Math.min(box.scrollHeight, 360) && top > bottom;
      const width = Math.min(
        innerWidth - 24,
        Math.min(300, Math.max(menuWidth, r.width)),
      );
      const left = Math.max(
        12,
        Math.min(
          innerWidth - width - 12,
          className.includes("source") && r.width > 300
            ? r.left
            : r.right - width,
        ),
      );
      Object.assign(box.style, {
        width: width + "px",
        left: left + "px",
        maxHeight: Math.min(380, Math.max(100, above ? top : bottom)) + "px",
        top: above ? "auto" : r.bottom + gap + "px",
        bottom: above ? innerHeight - r.top + gap + "px" : "auto",
        transformOrigin: above ? "bottom center" : "top center",
      });
    }
    function outside(e) {
      if (!box.contains(e.target) && !button.contains(e.target)) setOpen(false);
    }
    function scroll(e) {
      if (box.contains(e.target)) return;
      const r = button.getBoundingClientRect();
      const parent =
        e.target instanceof Element && e.target.contains(button)
          ? e.target.getBoundingClientRect()
          : { top: 0, bottom: innerHeight };
      if (
        r.bottom <= Math.max(0, parent.top) ||
        r.top >= Math.min(innerHeight, parent.bottom)
      )
        setOpen(false);
      else place();
    }
    place();
    box.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", scroll, true);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", scroll, true);
    };
  }, [open, options.length, menuWidth]);
  useLayoutEffect(() => {
    if (open)
      panel.current
        ?.querySelectorAll('[role="option"]')
        [focus]?.scrollIntoView({ block: "nearest" });
  }, [open, focus]);
  function key(e) {
    if (e.key === "Tab") {
      if (open) close();
      return;
    }
    if (
      !["ArrowUp", "ArrowDown", "Home", "End", "Enter", " ", "Escape"].includes(
        e.key,
      )
    )
      return;
    e.stopPropagation();
    e.preventDefault();
    if (e.key === "Escape") {
      close();
      return;
    }
    if (!open) {
      setFocus(index);
      setOpen(true);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      pick(focus);
      return;
    }
    let i = e.key === "Home" ? -1 : e.key === "End" ? options.length : focus;
    const delta = ["ArrowUp", "End"].includes(e.key) ? -1 : 1;
    for (let n = 0; n < options.length; n++) {
      i = (i + delta + options.length) % options.length;
      if (!options[i].disabled) break;
    }
    setFocus(i);
  }
  return (
    <>
      <button
        type="button"
        className={"picker " + className}
        title={title}
        ref={anchor}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="listbox"
        onKeyDown={key}
        onClick={() => {
          setFocus(index);
          setOpen(!open);
        }}
      >
        {selected.icon}
        <span>{selected.shortLabel ?? selected.label}</span>
        <ChevronDown size={16} />
      </button>
      {open &&
        createPortal(
          <div
            id={id}
            className={("picker-menu " + menuClassName).trim()}
            role="listbox"
            aria-label={label}
            aria-describedby={hint ? id + "-hint" : undefined}
            tabIndex={-1}
            aria-activedescendant={id + "-" + focus}
            onKeyDown={key}
            onBlur={(e) => {
              if (
                !e.currentTarget.contains(e.relatedTarget) &&
                e.relatedTarget !== anchor.current
              )
                setOpen(false);
            }}
            ref={panel}
          >
            {heading && (
              <div role="presentation" className="picker-heading">
                {heading}
              </div>
            )}
            {options.map((item, i) => (
              <button
                type="button"
                tabIndex={-1}
                role="option"
                id={id + "-" + i}
                aria-selected={item.value === value}
                key={item.value}
                disabled={item.disabled}
                className={focus === i ? "highlight" : ""}
                onPointerMove={(e) => {
                  if (e.movementX || e.movementY) setFocus(i);
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(i)}
              >
                {item.icon}
                <span>
                  {item.label}
                  {item.detail && <small>{item.detail}</small>}
                </span>
                {item.value === value && <Check size={17} />}
              </button>
            ))}
            {hint && (
              <div
                role="presentation"
                className="picker-hint"
                id={id + "-hint"}
              >
                {hint}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
