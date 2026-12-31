import { android } from "./androidBridge.mjs";
import { SlidingGroup } from "./SlidingGroup";
import { getWallCache } from "./wallCache.mjs";
import { matches } from "./shortcuts.mjs";
import {
  memo,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  useLayoutEffect,
} from "react";
import {
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  GalleryVerticalEnd,
  Heart,
  History,
  LibraryBig,
  ListMusic,
  ListPlus,
  LocateFixed,
  Play,
  Search,
  X,
  Clapperboard,
  PanelLeftClose,
  PanelLeftOpen,
  Minus,
  Plus,
} from "lucide-react";
import { useUI, Art, Icon, artwork, artworkTile } from "./ui";
import { unique } from "./core.mjs";
import { formatTime } from "./lyrics.mjs";
import { pinyin } from "pinyin-pro";
import { posterFor, returnCover, snapshotArt } from "./coverFlight";
import "./wall.css";

const template = [
  [0, 0, 3, 3],
  [3, 0, 2, 2],
  [5, 0, 1, 2],
  [3, 2, 3, 1],
  [0, 3, 2, 2],
  [2, 3, 2, 2],
  [4, 3, 2, 3],
  [0, 5, 2, 1],
  [2, 5, 2, 1],
];
const mod = (n, size) => ((n % size) + size) % size;
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/\s+/g, "");
const srcText = (t) => [t.title, t.artist, t.album].filter(Boolean).join(" ");
const readings = new WeakMap();
function matchSong(song, q) {
  if (!q) return true;
  const text = srcText(song);
  if (norm(text).includes(q)) return true;
  if (!/^[a-z]+$/.test(q) || !/[\u3400-\u9fff]/.test(text)) return false;
  if (!readings.has(song)) {
    const parts = pinyin(text, { toneType: "none", type: "array" });
    readings.set(
      song,
      norm(parts.join("")) + " " + norm(parts.map((p) => p[0]).join("")),
    );
  }
  return readings.get(song).includes(q);
}
const Poster = memo(
  function Poster({ track, num, style, tile, active, open, start }) {
    return (
      <button
        className={"mw-poster" + (active ? " now" : "")}
        style={style}
        data-tile={tile}
        data-track={track.id}
        title={track.title + " · " + track.artist}
        onClick={(e) => open(track, e.currentTarget)}
        onDoubleClick={(e) => start(track, "single", e.currentTarget)}
      >
        <Art track={track} decoding="async" tile />
        <span className="mw-number">
          {String(num + 1).padStart(2, "0")}
          {active && <AudioLines size={15} />}
        </span>
        <span className="mw-label">
          <strong>{track.title}</strong>
          <small>{track.artist}</small>
        </span>
      </button>
    );
  },
  (a, b) =>
    a.track === b.track &&
    a.num === b.num &&
    a.active === b.active &&
    a.tile === b.tile &&
    a.open === b.open &&
    a.start === b.start &&
    a.style?.width === b.style?.width &&
    a.style?.height === b.style?.height &&
    a.style?.left === b.style?.left &&
    a.style?.top === b.style?.top,
);
// 拖动只更新合成层。画面跨过预留边界时才重新计算可见海报。
function useWallCamera(wall, store, unit, enabled, reduced, fold) {
  const [area, setArea] = useState(store.current);
  const limits = useRef(area);
  const previous = useRef(unit);
  useLayoutEffect(() => {
    const node = wall.current,
      root = node.closest(".mw");
    const world = node.querySelector(".mw-world");
    const spine = !android && root.querySelector(".mw-spine");
    const foldButton = !android && root.querySelector(".mw-fold");
    if (!enabled || !world) {
      if (spine) spine.style.transform = "";
      if (foldButton) foldButton.style.transform = "";
      return;
    }
    let dragFrame = 0,
      dragX = 0,
      dragY = 0,
      padTimer,
      frame = 0,
      last = 0,
      drag = null,
      suppress = false,
      pendingX = 0,
      pendingY = 0,
      tau = 0;
    let wheelTime = -Infinity,
      pad = false,
      width = node.clientWidth;
    const observer = new ResizeObserver(([e]) => {
      if (e.contentRect.width) {
        width = e.contentRect.width;
        paint();
      }
    });
    const paint = () => {
      const { x, y } = store.current;
      const dx = x * unit;
      world.style.transform = "translate3d(" + dx + "px," + y * unit + "px,0)";
      if (spine) spine.style.transform = "translate3d(" + dx + "px,0,0)";
      const away = !android && Math.abs(dx) > width / 2 - 80;
      if (root.hasAttribute("data-away") !== (away && !fold))
        root.toggleAttribute("data-away", away && !fold);
      if (foldButton)
        foldButton.style.transform =
          fold || away ? "" : "translate3d(" + dx + "px,0,0)";
      if (
        Math.abs(x - limits.current.x) > 2.1 ||
        Math.abs(y - limits.current.y) > 2.1
      ) {
        const next = {
          x,
          y,
          leadX: Math.sign(x - limits.current.x),
          leadY: Math.sign(y - limits.current.y),
        };
        limits.current = next;
        startTransition(() => setArea(next));
      }
    };
    const move = (x, y) => {
      store.current = {
        x: store.current.x + x / unit,
        y: store.current.y + y / unit,
      };
      paint();
    };
    const flushDrag = () => {
      cancelAnimationFrame(dragFrame);
      dragFrame = 0;
      if (dragX || dragY) move(dragX, dragY);
      dragX = dragY = 0;
    };
    const queueMove = (dx, dy) => {
      dragX += dx;
      dragY += dy;
      if (!dragFrame) dragFrame = requestAnimationFrame(flushDrag);
    };
    const cancel = () => {
      clearTimeout(padTimer);
      flushDrag();
      cancelAnimationFrame(frame);
      frame = 0;
      pendingX = pendingY = 0;
      node.classList.remove("moving");
    };
    const advance = (now) => {
      const dt = Math.max(1, Math.min(40, now - last));
      last = now;
      const step =
        Math.hypot(pendingX, pendingY) < 0.45 ? 1 : 1 - Math.exp(-dt / tau);
      move(pendingX * step, pendingY * step);
      pendingX *= 1 - step;
      pendingY *= 1 - step;
      if (step === 1) cancel();
      else frame = requestAnimationFrame(advance);
    };
    const glide = (x, y, ms) => {
      if (reduced) {
        move(x, y);
        return;
      }
      if (ms !== tau) cancel();
      tau = ms;
      pendingX += x;
      pendingY += y;
      if (!frame) {
        node.classList.add("moving");
        last = performance.now();
        frame = requestAnimationFrame(advance);
      }
    };
    const down = (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      cancel();
      suppress = false;
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: e.timeStamp,
        vx: 0,
        vy: 0,
      };
    };
    const pointer = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!suppress && Math.hypot(dx, dy) < 5) return;
      if (!suppress) {
        node.setPointerCapture(e.pointerId);
        suppress = true;
        node.classList.add("dragging", "moving");
      }
      const dt = Math.max(6, e.timeStamp - drag.t);
      const weight = 1 - Math.exp(-dt / 32);
      drag.vx += (dx / dt - drag.vx) * weight;
      drag.vy += (dy / dt - drag.vy) * weight;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.t = e.timeStamp;
      queueMove(dx, dy);
    };
    const up = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      flushDrag();
      const { vx, vy, t } = drag;
      drag = null;
      node.classList.remove("dragging", "moving");
      if (
        suppress &&
        !reduced &&
        e.type === "pointerup" &&
        e.timeStamp - t < 85
      ) {
        const speed = Math.hypot(vx, vy);
        if (speed > 0.045) {
          const k = 230 * Math.min(1, 3.6 / speed);
          glide(vx * k, vy * k, 235);
        }
      }
    };
    const block = (e) => {
      if (suppress && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const wheel = (e) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const factor =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? node.clientHeight : 1;
      const x = -(e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * factor;
      const y = e.shiftKey ? 0 : -e.deltaY * factor;
      if (e.timeStamp - wheelTime > 140) pad = false;
      wheelTime = e.timeStamp;
      pad ||=
        !e.deltaMode && (Math.max(Math.abs(x), Math.abs(y)) < 48 || !!(x && y));
      if (pad) {
        if (frame) cancel();
        node.classList.add("moving");
        clearTimeout(padTimer);
        padTimer = setTimeout(() => node.classList.remove("moving"), 95);
        queueMove(x, y);
      } else glide(x, y, 78);
    };
    const center = () => {
      cancel();
      glide(-store.current.x * unit, 0, 105);
    };
    const events = {
      pointerdown: down,
      pointermove: pointer,
      pointerup: up,
      pointercancel: up,
      lostpointercapture: up,
      wheel,
      click: block,
      dblclick: block,
    };
    for (const [k, fn] of Object.entries(events))
      node.addEventListener(k, fn, { capture: true, passive: false });
    root.addEventListener("mw-center", center);
    paint();
    observer.observe(node);
    const ratio = previous.current / unit;
    if (!reduced && ratio !== 1) {
      world.querySelectorAll(".mw-plane").forEach((layer) => {
        layer
          .getAnimations()
          .filter((a) => a.id === "mw-zoom")
          .forEach((a) => a.cancel());
        layer.animate([{ scale: String(ratio) }, { scale: "1" }], {
          id: "mw-zoom",
          duration: 310,
          easing: "cubic-bezier(.19,.85,.28,1)",
        });
      });
    }
    previous.current = unit;
    return () => {
      observer.disconnect();
      dragX = dragY = 0;
      cancel();
      node.classList.remove("dragging");
      root.removeAttribute("data-away");
      root.removeEventListener("mw-center", center);
      for (const [k, fn] of Object.entries(events))
        node.removeEventListener(k, fn, true);
    };
  }, [enabled, unit, store, wall, reduced, fold]);
  return area;
}

const Mosaic = memo(function Mosaic({
  rows,
  current,
  open,
  start,
  store,
  zoom,
  finite,
  fold,
  visible,
}) {
  const { reduced, t, prefs } = useUI();
  const wall = useRef(null);
  const compact = rows.length <= 3;
  const [box, setBox] = useState({ width: innerWidth, height: innerHeight });
  const unit = Math.max(
    android ? 46 : 72,
    Math.round((android ? Math.min(box.height / 5.1,box.width / 5.8) : Math.min(box.height / 6.2, box.width / 9.6)) * zoom),
  );
  const rail = android || fold ? 0 : Math.max(84, Math.min(112, box.width * 0.087));
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width && height)
        setBox((prev) =>
          prev.width === width && prev.height === height
            ? prev
            : { width, height },
        );
    });
    observer.observe(wall.current);
    return () => observer.disconnect();
  }, [compact, !!rows.length]);
  const area = useWallCamera(
    wall,
    store,
    unit,
    visible && !compact && !finite,
    reduced,
    fold,
  );

  const { tiles, nearby } = useMemo(() => {
    if (compact || finite) return { tiles: [], nearby: [] };
    const out = [[], []],
      near = new Map(),
      margin = android ? 2.65 : 3.45;
    const l = -area.x - box.width / (2 * unit) - margin,
      r = -area.x + box.width / (2 * unit) + margin;
    const top = 1.5 - area.y - (box.height * 0.47) / unit - margin,
      bottom = 1.5 - area.y + (box.height * 0.53) / unit + margin;
    const columns = Math.max(2, Math.ceil(Math.sqrt(rows.length / 9)));
    const aheadX = (area.leadX || 0) * 4.5,
      aheadY = (area.leadY || 0) * 4.5;
    // 以完整拼贴块的边界为零点。左、右两组各自让出半个导航宽度，不复制跨缝海报。
    for (
      let v = Math.floor((top - 5) / 6);
      v <= Math.floor((bottom + 5) / 6);
      v++
    )
      for (let u = Math.floor((l - 5) / 6); u <= Math.floor((r + 5) / 6); u++) {
        const side = Number(u >= 0);
        const mirror = mod(u, 2) === 1;
        template.forEach(([x, y, w, h], j) => {
          const px = u * 6 + (mirror ? 6 - x - w : x);
          const py = v * 6 + y;

          const block = u + 1 + v * columns;
          const i = mod(block * (rows.length <= 9 ? 5 : 9) + j, rows.length);
          const dist =
            Math.abs(px + w / 2 + area.x + aheadX) +
            Math.abs(py + h / 2 - 1.5 + area.y + aheadY);
          if (dist < (near.get(i) ?? Infinity)) near.set(i, dist);
          if (
            px + w < l - Math.max(0, aheadX) * 0.45 ||
            px > r - Math.min(0, aheadX) * 0.45 ||
            py + h < top - Math.max(0, aheadY) * 0.45 ||
            py > bottom - Math.min(0, aheadY) * 0.45
          )
            return;
          out[side].push({
            id: u + "_" + v + "_" + j,
            i,
            style: {
              left: px * unit,
              top: (py - 1.5) * unit,
              width: w * unit,
              height: h * unit,
              "--delay":
                Math.round(Math.hypot(px + w / 2, py + h / 2 - 1.5) * 32) +
                "ms",
            },
          });
        });
      }
    return {
      tiles: out,
      nearby: [...near]
        .sort((a, b) => a[1] - b[1])
        .slice(0, Math.min(android ? 80 : 240, Math.round((prefs.wallMemory || 96) * 1.65)))
        .map(([i]) => i),
    };
  }, [area, box, unit, rows.length, finite, compact, prefs.wallMemory]);
  useEffect(() => {
    const tracks =
      visible && prefs.preload && !navigator.connection?.saveData
        ? nearby.map((i) => rows[i]).filter(Boolean)
        : [];
    const warm = () => getWallCache(prefs.wallMemory).warm(
      tracks.map((t) => [
        artworkTile(t),
        ["netease", "bilibili"].includes(t.provider),
      ]),
    );
    // 快速连续拖动只预取最后一次落点，不和当前可见封面争用解码线程。
    if (!android || !tracks.length || !area.leadX && !area.leadY) {warm();return;}
    const delay = setTimeout(warm, 96);
    return () => clearTimeout(delay);
  }, [rows, nearby, visible, prefs.wallMemory, prefs.preload, area]);
  const landed = useRef(false);
  useLayoutEffect(() => {
    if (!visible || reduced || finite || compact || landed.current) return;
    landed.current = true;
    const node = wall.current;
    const animations = [...node.querySelectorAll(".mw-poster")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.right > 0 &&
          r.bottom > 0 &&
          r.top < innerHeight &&
          r.left < innerWidth
        );
      })
      .map((el) =>
        el.animate(
          [
            { opacity: 0, transform: "translate3d(0,-48px,0) scale(.94)" },
            { opacity: 1, transform: "none" },
          ],
          {
            duration: 460,
            delay: parseFloat(el.style.getPropertyValue("--delay")) || 0,
            easing: "cubic-bezier(.17,.82,.23,1)",
            fill: "backwards",
          },
        ),
      );
    const finish = () => animations.forEach((anim) => anim.cancel());
    node.addEventListener("pointerdown", finish, { once: true });
    node.addEventListener("wheel", finish, { once: true });
    return () => {
      finish();
      node.removeEventListener("pointerdown", finish);
      node.removeEventListener("wheel", finish);
    };
  }, [visible, reduced, finite, compact]);
  const [count, more] = useState(60);
  useLayoutEffect(() => {
    if (finite) {
      wall.current.scrollTop = 0;
      more(60);
    }
  }, [finite, rows]);
  if (compact && rows.length)
    return (
      <div
        className="mw-short"
        data-count={rows.length}
        style={{ "--spine": rail + "px" }}
        ref={wall}
      >
        <Art track={rows[0]} className="mw-blur" />
        {rows.map((track, num) => (
          <Poster
            key={track.id}
            {...{ track, num, open, start }}
            active={track.id === current.id}
          />
        ))}
        {rows.length === 1 && (
          <div className="mw-solo">
            <h2>{rows[0].title}</h2>
            <p>{rows[0].artist}</p>
            <div>
              <button
                onClick={() =>
                  start(
                    rows[0],
                    "single",
                    wall.current.querySelector(".mw-poster"),
                  )
                }
              >
                <Play size={17} fill="currentColor" />
                {t("播放", "Play")}
              </button>
              <button onClick={() => start(rows[0], "pv")}>
                <Clapperboard size={17} />
                PV
              </button>
            </div>
          </div>
        )}
      </div>
    );
  return (
    <div
      ref={wall}
      className={"mw-mosaic" + (finite ? " finite" : "")}
      style={{ "--spine": rail + "px" }}
      onScroll={(e) => {
        const el = e.currentTarget;
        if (
          finite &&
          count < rows.length &&
          el.scrollTop + el.clientHeight > el.scrollHeight - 500
        )
          more((c) => c + 60);
      }}
    >
      {finite ? (
        rows
          .slice(0, count)
          .map((track, i) => (
            <Poster
              key={track.id}
              num={i}
              track={track}
              active={track.id === current.id}
              open={open}
              start={start}
            />
          ))
      ) : (
        <div className="mw-world">
          <div className="mw-zoom">
            {tiles.map((side, i) => (
              <div className="mw-plane" key={i}>
                {side.map(({ id, i: num, style }) => (
                  <Poster
                    key={id}
                    num={num}
                    tile={id}
                    style={style}
                    track={rows[num]}
                    active={rows[num].id === current.id}
                    open={open}
                    start={start}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

export function CoverWall({ player: p, collection, go, visible, blocked }) {
  const { t, reduced, prefs } = useUI(),
    { current } = p;
  const [section, choose] = useState("all"),
    [query, filter] = useState(""),
    [searching, search] = useState(false),
    [fold, collapse] = useState(false),
    [zoom, setZoom] = useState(1),
    [focus, select] = useState(null),
    [rev, reset] = useState(0);
  const pending = useRef(null),
    startTile = useRef(null);
  function dismiss() {
    clearTimeout(pending.current);
    if (!reduced && focus)
      returnCover(
        root.current,
        snapshotArt(card.current),
        posterFor(root.current, focus.id, startTile.current),
      );
    select(null);
  }
  useEffect(() => () => clearTimeout(pending.current), []);
  const camera = useRef({ x: 0, y: 0 }),
    input = useRef(null),
    origin = useRef(null),
    card = useRef(null),
    root = useRef(null);
  const tabs = [
    ["all", "曲库", "Library", LibraryBig],
    ["queue", "队列", "Queue", ListMusic],
    ["liked", "喜欢", "Liked", Heart],
    ["recent", "最近", "Recent", History],
  ];
  const library = useMemo(
    () => unique([...collection.tracks, ...collection.radio, ...p.queue]),
    [collection.tracks, collection.radio, p.queue],
  );
  const base =
    section === "all"
      ? library
      : section === "queue"
        ? p.queue
        : collection[section];
  const rows = useMemo(() => {
    const q = norm(query);
    return q ? base.filter((s) => matchSong(s, q)) : base;
  }, [base, query]);
  const focusIndex = focus ? rows.findIndex((s) => s.id === focus.id) : -1;
  function home() {
    camera.current = { x: 0, y: 0 };
    reset((n) => n + 1);
  }
  function open(track, node) {
    clearTimeout(pending.current);
    startTile.current = node;
    origin.current = node?.getBoundingClientRect();
    pending.current = setTimeout(() => select(track), 165);
  }
  function start(track, destination, source = card.current) {
    clearTimeout(pending.current);
    if (track.id !== current.id || p.pendingRadio || p.problem)
      p.play(track, rows, section === "queue" && p.radio);
    else if (!p.playing && !p.busy) p.toggle();
    select(null);
    go(
      destination,
      source?.getBoundingClientRect(),
      source?.matches(".mw-poster") ? source : startTile.current,
    );
  }
  const actions = useRef(null);
  useLayoutEffect(() => {
    actions.current = { open, start };
  });
  const commands = useMemo(
    () => ({
      open: (...args) => actions.current.open(...args),
      start: (...args) => actions.current.start(...args),
    }),
    [],
  );
  function enqueue(track) {
    if (!p.queue.some((s) => s.id === track.id)) p.enqueue(track, false);
  }
  useLayoutEffect(() => {
    if (!focus || !card.current) return;
    const b = origin.current;
    origin.current = null;
    if (!b) return;
    const parent = card.current.parentElement;
    const target = card.current;
    const width = target.offsetWidth;
    const x = Math.min(
      innerWidth - width / 2 - 16,
      Math.max(width / 2 + 16, b.left + b.width / 2),
    );
    const y = Math.min(
      innerHeight - width / 2 - 14,
      Math.max(width / 2 + 14, b.top + b.height / 2),
    );
    parent.style.setProperty("--cx", x + "px");
    parent.style.setProperty("--cy", y + "px");
    if (reduced) return;
    const a = target.getBoundingClientRect();
    card.current.animate(
      [
        {
          transform:
            "translate(" +
            (b.x + b.width / 2 - a.x - a.width / 2) +
            "px," +
            (b.y + b.height / 2 - a.y - a.height / 2) +
            "px) scale(" +
            Math.min(b.width, b.height) / a.width +
            ")",
          opacity: 0.7,
        },
        { transform: "none", opacity: 1 },
      ],
      { duration: 510, easing: "cubic-bezier(.19,.83,.2,1)" },
    );
  }, [focus, reduced]);
  useEffect(() => {
    if (!visible) {
      clearTimeout(pending.current);
      select(null);
      return;
    }
    function key(e) {
      if (
        blocked ||
        e.defaultPrevented ||
        e.isComposing ||
        document.documentElement.hasAttribute("data-binding")
      )
        return;
      const typing = e.target.closest("input,textarea");
      if (matches(e, prefs, "back") && (focus || searching)) {
        e.preventDefault();
        e.stopPropagation();
        if (focus) dismiss();
        else if (query) filter("");
        else search(false);
        return;
      }
      if (typing) return;
      if (matches(e, prefs, "filter") && !focus) {
        e.preventDefault();
        search(true);
        return;
      }
      if (
        !rows.length ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        [
          "prev",
          "next",
          "toggle",
          "faster",
          "slower",
          "normal",
          "full",
          "wall",
          "pv",
          "back",
          "search",
        ].some((id) => matches(e, prefs, id))
      )
        return;
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        e.stopPropagation();
        const step = {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowDown: 3,
          ArrowUp: -3,
        }[e.key];
        select(rows[mod(focusIndex < 0 ? 0 : focusIndex + step, rows.length)]);
        return;
      }
      if (e.key === "Enter" && !e.target.closest("button")) {
        e.preventDefault();
        if (e.shiftKey) enqueue(focus || rows[0]);
        else if (focus) start(focus, "single");
        else select(rows[0]);
      }
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  useEffect(() => {
    if (searching) input.current?.focus();
  }, [searching]);
  function switchTab(id) {
    clearTimeout(pending.current);
    choose(id);
    filter("");
    select(null);
    search(false);
    home();
  }
  function foldWall() {
    if (root.current.hasAttribute("data-away")) {
      root.current.dispatchEvent(new Event("mw-center"));
      return;
    }
    if (fold) camera.current = { ...camera.current, x: 0 };
    collapse(!fold);
  }
  const added = focus && p.queue.some((s) => s.id === focus.id);
  return (
    <div
      className="mw"
      ref={root}
      data-fold={fold || searching}
      hidden={!visible}
      aria-label={t("封面墙", "Cover wall")}
    >
      <Mosaic
        key={rev}
        rows={rows}
        current={current}
        {...commands}
        store={camera}
        zoom={zoom}
        finite={searching}
        fold={fold || searching}
        visible={visible}
      />
      {!rows.length && (
        <div className="mw-empty">
          {query
            ? t("没有匹配的歌曲", "No matching songs")
            : t("这里还没有歌曲", "No songs here yet")}
          <button onClick={() => switchTab("all")}>
            {t("返回曲库", "Back to library")}
          </button>
        </div>
      )}
      {!fold && !searching && (
        <div className="mw-spine">
          <button
            className="mw-brand"
            onClick={() => collapse(true)}
            title={t("收起导航", "Fold navigation")}
          >
            <GalleryVerticalEnd size={20} />
            {t("薄荷", "Mint")}
          </button>
          <SlidingGroup className="mw-sections">
            {tabs.map(([id, zh, en, I]) => (
              <button
                key={id}
                aria-label={t(zh, en)}
                title={t(zh, en)}
                aria-pressed={section === id}
                onClick={() => switchTab(id)}
              >
                <I size={17} />
                <span>{t(zh, en)}</span>
              </button>
            ))}
          </SlidingGroup>
          <strong>
            {rows.length} <small>{t("首", "tracks")}</small>
          </strong>
          <div className="mw-tools">
            <Icon
              label={t("搜索墙面", "Filter wall")}
              onClick={() => search(true)}
            >
              <Search />
            </Icon>
            <Icon
              label={t("定位当前歌曲", "Locate playing song")}
              onClick={() => {
                if (!current.id) return;
                if (rows.some((s) => s.id === current.id)) select(current);
                else {
                  switchTab("all");
                  select(current);
                }
              }}
            >
              <LocateFixed />
            </Icon>
            <Icon
              label={t("缩小封面", "Zoom out")}
              disabled={rows.length <= 3 || zoom <= 0.7}
              onClick={() => setZoom(Math.max(0.7, zoom - 0.15))}
            >
              <Minus />
            </Icon>
            <Icon
              label={t("放大封面", "Zoom in")}
              disabled={rows.length <= 3 || zoom >= 1.6}
              onClick={() => setZoom(Math.min(1.6, zoom + 0.15))}
            >
              <Plus />
            </Icon>
          </div>
        </div>
      )}
      {!searching && (
        <Icon
          className="mw-fold"
          label={
            fold
              ? t("展开导航", "Expand navigation")
              : t("收起导航", "Fold navigation")
          }
          onClick={foldWall}
        >
          {fold ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Icon>
      )}
      {searching && (
        <div className="mw-search">
          <Search size={18} />
          <input
            ref={input}
            aria-label={t("筛选歌曲", "Filter songs")}
            value={query}
            placeholder={t("歌名、歌手、专辑或拼音", "Song, artist or album")}
            onChange={(e) => filter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && rows[0]) {
                e.preventDefault();
                select(rows[0]);
                input.current.blur();
              }
            }}
          />
          <small>
            {rows.length} / {base.length}
          </small>
          <Icon
            label={t("退出筛选", "Close filter")}
            onClick={() => {
              search(false);
              filter("");
            }}
          >
            <X />
          </Icon>
        </div>
      )}
      {focus && (
        <div
          className="mw-shade"
          onClick={(e) => {
            if (e.target === e.currentTarget) dismiss();
          }}
        >
          <button
            className="mw-step"
            aria-label={t("上一张海报", "Previous poster")}
            onClick={() => select(rows[mod(focusIndex - 1, rows.length)])}
          >
            <ChevronLeft />
          </button>
          <article
            ref={card}
            className="mw-focus"
            onClick={(e) => {
              if (e.target.closest("button:not(.mw-return)")) return;
              clearTimeout(pending.current);
              if (e.detail > 1) start(focus, "single");
              else if (e.detail === 0) dismiss();
              else pending.current = setTimeout(dismiss, 170);
            }}
          >
            <Art key={focus.id} track={focus} />
            <button
              className="mw-return"
              aria-label={t("缩回封面", "Collapse artwork")}
            />
            <Icon
              className="mw-dismiss"
              label={t("收起海报", "Close poster")}
              onClick={dismiss}
            >
              <X />
            </Icon>
            <div key={focus.id + "-info"} className="mw-summary">
              <small>
                {String(focusIndex + 1).padStart(2, "0")}　/　{rows.length}
              </small>
              <h2>{focus.title}</h2>
              <p>
                {[
                  focus.artist,
                  focus.album,
                  focus.duration && formatTime(focus.duration),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div>
                <button
                  className="mw-start"
                  onClick={() => start(focus, "single")}
                >
                  <Play size={17} fill="currentColor" />
                  {t("播放", "Play")}
                </button>
                <button onClick={() => start(focus, "pv")}>
                  <Clapperboard size={17} />
                  PV
                </button>
                <button disabled={added} onClick={() => enqueue(focus)}>
                  {added ? <Check size={17} /> : <ListPlus size={17} />}
                  {added ? t("已在队列", "Queued") : t("加入队列", "Queue")}
                </button>
              </div>
            </div>
          </article>
          <button
            className="mw-step"
            aria-label={t("下一张海报", "Next poster")}
            onClick={() => select(rows[mod(focusIndex + 1, rows.length)])}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  );
}
