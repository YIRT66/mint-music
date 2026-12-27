import peaks from "./peaks.js";
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const colors = ["#84efb0", "#ffab72", "#a6c8ff"];
const tracks = ["初晴", "落日骑行", "夜行列车"].map((title, i) => ({
  title,
  artist: "Mint Sessions",
  color: colors[i],
  duration: 30,
  peaks: peaks[i],
  file: "clip-" + i + ".js",
  serial: "MINT SESSIONS · 0" + (i + 1),
}));
// 官网单独部署精选试听音频，离线构建仍可使用内置曲目。
const featured =
  location.hostname === "music.tyxowo.top" ||
  document.documentElement.hasAttribute("data-featured")
    ? {
        title: "Time to Love",
        artist: "Mint Select",
        file: "featured-f126e3dd06bb.js",
        duration: 30,
        peaks: [
          0, 0, 6, 15, 11, 7, 9, 4, 9, 23, 18, 15, 20, 19, 22, 31, 23, 17, 15,
          12, 16, 16, 11, 18, 18, 14, 27, 29, 21, 18, 14, 9, 18, 12, 9, 21, 15,
          12, 22, 18, 16, 14, 11, 13, 17, 20, 20, 24, 25, 24, 20, 16, 16, 13,
          14, 21, 21, 18, 20, 20, 18, 32, 31, 21, 18, 13, 11, 22, 15, 13, 20,
          16, 18, 35, 27, 23, 22, 14, 18, 16, 10, 24, 30, 21, 24, 26, 21, 22,
          15, 12, 28, 25, 20, 27, 27, 29, 31, 21, 17, 20, 15, 17, 28, 21, 20,
          25, 23, 29, 40, 30, 21, 19, 15, 18, 18, 13, 20, 19, 15, 30, 31, 22,
          19, 15, 10, 19, 12, 9, 23, 16, 14, 23, 19, 17, 14, 11, 13, 19, 21, 21,
          25, 26, 25, 22, 17, 17, 13, 15, 21, 21, 18, 20, 20, 18, 32, 31, 21,
          18, 14, 12, 22, 15, 13, 20, 15, 19, 34, 26, 23, 20, 13, 17, 15, 10,
          24, 30, 21, 24, 25, 21, 22, 14, 12, 77, 34, 62, 74, 34, 67, 75, 38,
          69, 60, 42, 72, 67, 33, 28, 31, 29, 52, 42, 34, 30, 26, 66, 81, 43,
          23, 83, 42, 22, 47, 34, 28, 26, 23, 72, 82, 31, 23, 31, 26, 36, 35,
          26, 26, 22, 61, 80, 55, 30, 76, 53, 36, 47, 29, 27, 28, 26, 72, 88,
          35, 24, 26, 26, 26, 50, 30, 21, 17, 19, 31, 20, 5, 1,
        ],
      }
    : null;
if (featured)
  tracks.unshift({ ...featured, color: colors[0], serial: "MINT SELECT · 01" });
const root = document.documentElement,
  seek = $("#seek"),
  canvas = $("canvas"),
  ctx = canvas.getContext("2d"),
  rotor = $(".rotor");
const cache = new Map();
let length = tracks[0].duration;
// 内联媒体元素只播放音轨，便于浏览器按静音自动播放策略处理。
const audio = document.createElement("video");
audio.setAttribute("aria-hidden", "true");
audio.style.cssText =
  "position:fixed;left:0;bottom:0;width:1px;height:1px;pointer-events:none;opacity:0";
audio.preload = "auto";
audio.setAttribute("playsinline", "");
document.body.append(audio);
let source = false,
  position = 0,
  index = 0,
  request = 0,
  wantsPlay = false,
  muted = false,
  needsSound = false;

let spin = 0,
  speed = 0,
  lastFrame = 0,
  frame = 0,
  lastDraw = 0,
  visible = true;
const format = (t) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
const now = () =>
  source ? Math.min(length, Math.max(0, audio.currentTime)) : position;
const animate = (el, frames, ms = 540) => {
  if (!reduce.matches)
    el.animate(frames, { duration: ms, easing: "cubic-bezier(.22,1,.36,1)" });
};
function waveform(t) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight,
    ratio = Math.min(devicePixelRatio || 1, 2);
  if (!width || !height) return;
  if (
    canvas.width !== Math.round(width * ratio) ||
    canvas.height !== Math.round(height * ratio)
  ) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const n = Math.min(256, Math.floor(width / 4)),
    data = tracks[index].peaks,
    step = width / n;
  ctx.lineWidth = Math.min(2.6, step * 0.55);
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step,
      h = Math.min(
        height * 0.42,
        Math.max(
          1.2,
          (height * 0.49 * data[Math.floor((i / n) * data.length)]) / 100,
        ),
      );
    ctx.strokeStyle = x <= (t / length) * width ? "#168354" : "#b1b5ab";
    ctx.beginPath();
    ctx.moveTo(x, height / 2 - h);
    ctx.lineTo(x, height / 2 + h);
    ctx.stroke();
  }
  if (t > 0 && t < length) {
    ctx.fillStyle = "#136a45";
    ctx.fillRect((width * t) / length - 1, height * 0.085, 2, height * 0.83);
  }
}
function paint() {
  const t = now(),
    stamp = format(t);
  if ($("#elapsed").textContent !== stamp) $("#elapsed").textContent = stamp;
  seek.value = t;
  seek.setAttribute("aria-valuetext", stamp + " / " + format(length));
  waveform(t);
  $(".arm").style.setProperty("--needle", 26 + (t / length) * 18 + "deg");
}
new ResizeObserver(paint).observe(canvas);
function schedule() {
  if (!frame && visible && !document.hidden)
    frame = requestAnimationFrame(update);
}
function update(time) {
  frame = 0;
  if (!visible || document.hidden) return;
  const dt = Math.min(70, time - (lastFrame || time));
  lastFrame = time;
  if (!reduce.matches) {
    speed = source
      ? Math.min(1, speed + dt / 720)
      : Math.max(0, speed - dt / 1020);
    spin = (spin + speed * dt * 0.2) % 360;
    rotor.style.transform = "rotate(" + spin + "deg)";
  } else {
    speed = 0;
    rotor.style.transform = "none";
  }
  if (time - lastDraw > 65) {
    paint();
    lastDraw = time;
  }
  if (source || speed > 0) schedule();
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible) {
    paint();
    schedule();
  }
}).observe($(".first"));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    paint();
    schedule();
    syncLyrics();
  } else clearInterval(lyricTimer);
});
function state() {
  document.body.classList.toggle("playing", !!source);
  document.body.classList.toggle("loading", wantsPlay && !source);
  all("[data-toggle]").forEach((el) => {
    el.setAttribute(
      "aria-label",
      source ? "暂停试听" : wantsPlay ? "取消加载" : "播放试听",
    );
  });
  paint();
  schedule();
}
function volumeState() {
  audio.muted = muted || needsSound;
  const volume = $("#volume");
  volume.classList.toggle("muted", audio.muted);
  volume.setAttribute("aria-label", audio.muted ? "开启声音" : "静音");
  $("#artist").textContent = needsSound ? "点击开启声音" : tracks[index].artist;
  $(".record").setAttribute(
    "aria-label",
    needsSound
      ? "开启声音"
      : source
        ? "暂停试听"
        : wantsPlay
          ? "取消加载"
          : "播放试听",
  );
}
function stop() {
  request++;
  position = now();
  wantsPlay = false;
  source = false;
  needsSound = false;
  audio.pause();
  state();
  volumeState();
}
function audioUrl(track) {
  if (!cache.has(track.file)) {
    const pending = import("./" + track.file).then(({ default: encoded }) => {
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      return URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
    });
    cache.set(
      track.file,
      pending.catch((error) => {
        cache.delete(track.file);
        throw error;
      }),
    );
  }
  return cache.get(track.file);
}
function autoplay() {
  if (request !== 0) return;
  if (document.hidden) {
    document.addEventListener("visibilitychange", autoplay, { once: true });
    return;
  }
  play(true);
}
async function play(automatic = false) {
  const token = ++request;
  wantsPlay = true;
  if (position >= length) position = 0;
  $("#audio-error").textContent = "";
  state();
  try {
    const url = await audioUrl(tracks[index]);
    if (token !== request) return;
    if (audio.src !== url) audio.src = url;
    audio.currentTime = position;
    volumeState();
    try {
      await audio.play();
    } catch (error) {
      if (token !== request) return;
      if (!automatic || error.name !== "NotAllowedError") throw error;
      // 仅在浏览器拒绝有声播放时尝试静音自动播放。
      needsSound = true;
      volumeState();
      await audio.play();
    }
    if (token !== request) return;
    source = !audio.paused;
    wantsPlay = source;
    state();
    volumeState();
  } catch (error) {
    if (token !== request) return;
    stop();
    if (error.name === "NotAllowedError") {
      needsSound = true;
      volumeState();
    } else
      $("#audio-error").textContent =
        "暂时无法播放这段试听，请检查网络后重试。";
  }
}
function enableSound() {
  if (!needsSound) return;
  needsSound = false;
  muted = false;
  volumeState();
  if (!wantsPlay || audio.paused) play();
}
audio.addEventListener("ended", () => {
  if (!audio.ended) return;
  stop();
  position = 0;
  paint();
});
audio.addEventListener("pause", () => {
  if (audio.paused && source && !audio.ended) stop();
});
audio.addEventListener("timeupdate", () => {
  if (source && audio.currentTime >= length) {
    stop();
    position = 0;
    paint();
  }
});
function selectTrack() {
  const track = tracks[index];
  length = track.duration;
  seek.max = String(length);
  $("#duration").textContent = format(length);
  root.style.setProperty("--accent", track.color);
  $("#title").textContent = $(".label-name").textContent = track.title;
  $("#artist").textContent = track.artist;
  $(".disc-number span").textContent = String(index + 1).padStart(2, "0");
  $(".serial").textContent = track.serial;
  $(".label-a").textContent = "SIDE " + "ABCD"[index];
  $(".label-name").style.letterSpacing = track.title.length > 8 ? "0" : "";
  $(".label-name").style.fontSize = track.title.length > 8 ? "2.04cqw" : "";
}
selectTrack();
function change(delta) {
  const resume = wantsPlay;
  stop();
  position = 0;
  index = (index + tracks.length + delta) % tracks.length;
  selectTrack();
  animate(
    $(".label"),
    [
      { transform: "scale(.85) rotate(-32deg)", opacity: 0.35 },
      { transform: "none", opacity: 1 },
    ],
    700,
  );
  animate($(".track"), [
    { opacity: 0, translate: "0 7px" },
    { opacity: 1, translate: "0 0" },
  ]);
  animate(canvas, [{ scale: "1 .2" }, { scale: "1 1" }]);
  $("#audio-error").textContent = "";
  paint();
  if (resume) play();
}
all("[data-toggle]").forEach((button) => {
  button.onclick = () => {
    if (needsSound && (button.matches(".record") || !wantsPlay)) enableSound();
    else if (wantsPlay) stop();
    else play();
  };
});
$("#next").onclick = () => change(1);
$("#prev").onclick = () => change(-1);
$("#volume").onclick = () => {
  if (needsSound) {
    enableSound();
    return;
  }
  muted = !muted;
  volumeState();
};
// 首次交互才解除自动静音，用户手动静音或暂停后不再干预。
document.addEventListener("click", (event) => {
  if (
    event.isTrusted &&
    !event.target.closest("button[data-toggle],#volume,#prev,#next,#seek")
  )
    enableSound();
});
document.addEventListener("keydown", (event) => {
  if (
    event.isTrusted &&
    !event.repeat &&
    event.key === "Enter" &&
    !event.target.closest("button,a,input,summary")
  )
    enableSound();
});
let dragging = false,
  restore = false;
seek.addEventListener("pointerdown", () => {
  dragging = true;
  restore = wantsPlay;
  stop();
});
seek.addEventListener("input", () => {
  const next = Number(seek.value),
    resume = wantsPlay;
  if (resume) stop();
  position = next;
  paint();
  if (!dragging && resume && next < length) play();
});
function endSeek() {
  if (!dragging) return;
  dragging = false;
  if (restore && position < length) play();
}
window.addEventListener("pointerup", endSeek);
window.addEventListener("pointercancel", endSeek);
window.addEventListener("blur", endSeek);
autoplay();
reduce.addEventListener("change", () => {
  schedule();
  syncLyrics();
});
const demo = $(".demo"),
  modes = all("[data-mode]"),
  scenes = all(".scene"),
  lines = all(".lines p");
const captions = [
  $(".caption").textContent,
  "登录后，把平台收藏和歌单导入曲库。再次导入时会自动跳过已有歌曲。",
  "在直播软件或虚拟声卡里单独选择 MintAudio.exe，让听众只听见音乐。",
];
for (let i = 0; i < 44; i++) {
  const bar = document.createElement("i");
  bar.style.height =
    18 + Math.abs(Math.sin(i * 2.33)) * 68 + Math.sin(i * 0.37) * 12 + "%";
  bar.style.animationDuration = 0.34 + (i % 9) * 0.062 + "s";
  bar.style.animationDelay = -i * 0.176 + "s";
  $(".meters").append(bar);
}
// 在首尾各补一组歌词，循环时保持相同的滚动方向。
const lyricList = $(".lines");
for (const p of lines) {
  const copy = p.cloneNode(true);
  copy.setAttribute("aria-hidden", "true");
  lyricList.append(copy);
}
for (const p of [...lines].reverse()) {
  const copy = p.cloneNode(true);
  copy.setAttribute("aria-hidden", "true");
  lyricList.prepend(copy);
}
const rows = all(".lines p");
let mode = 0,
  line = lines.length + 2,
  lyricTimer;
function showLine() {
  $(".lines").style.transform = "translateY(" + -(line + 0.5) * 9 + "cqw)";
  rows.forEach((p, i) => p.classList.toggle("current", i === line));
}
function syncLyrics() {
  clearInterval(lyricTimer);
  if (
    reduce.matches ||
    document.hidden ||
    mode !== 0 ||
    !demo.classList.contains("in-view")
  )
    return;
  lyricTimer = setInterval(() => {
    if (line === lines.length * 2) {
      lyricList.style.transition = "none";
      line = lines.length;
      showLine();
      void lyricList.offsetHeight;
      lyricList.style.transition = "";
    }
    line++;
    showLine();
  }, 3300);
}
showLine();
new IntersectionObserver(
  ([entry]) => {
    demo.classList.toggle("in-view", entry.isIntersecting);
    syncLyrics();
  },
  { threshold: 0.1 },
).observe(demo);
function scene(n) {
  if (n === mode) return;
  mode = n;
  scenes.forEach((el, i) => {
    el.hidden = i !== n;
    modes[i].setAttribute("aria-pressed", String(i === n));
  });
  demo.style.setProperty("--tint", colors[n]);
  $("#scene-number").textContent = "0" + (n + 1) + " / 03";
  $(".caption").textContent = captions[n];
  animate($(".caption"), [
    { opacity: 0.1, translate: "0 8px" },
    { opacity: 1, translate: "0 0" },
  ]);
  syncLyrics();
}
modes.forEach((button, i) => {
  button.onclick = () => scene(i);
  button.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    scene((i + (e.key === "ArrowRight" ? 1 : 2)) % 3);
    modes[mode].focus();
  };
});
const deck = $(".deck"),
  light = $(".shine");
deck.addEventListener("pointermove", (e) => {
  if (reduce.matches || e.pointerType !== "mouse") return;
  const box = deck.getBoundingClientRect();
  light.style.transform =
    "rotate(" + ((e.clientX - box.left) / box.width - 0.5) * 22 + "deg)";
});
deck.addEventListener("pointerleave", () => {
  light.style.transform = "none";
});
const observer = new IntersectionObserver(
  (entries) =>
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      observer.unobserve(target);
      animate(
        target,
        [
          { opacity: 0, translate: "0 35px" },
          { opacity: 1, translate: "0 0" },
        ],
        850,
      );
    }),
  { threshold: 0.08 },
);
all(".feature-copy,.demo,.tools>div,.packages a,.get h2").forEach((el) =>
  observer.observe(el),
);
fetch("/releases/latest.json", { cache: "no-cache" })
  .then((r) => r.json())
  .then((info) => {
    const valid = (v) => /^\d+\.\d+\.\d+$/.test(v);
    function link(raw, ext) {
      if (typeof raw !== "string") return null;
      const u = new URL(raw, location.origin);
      return u.origin === "https://music.tyxowo.top" &&
        !u.username &&
        !u.password &&
        u.pathname.startsWith("/releases/") &&
        u.pathname.endsWith(ext)
        ? u.href
        : null;
    }
    const setup = link(info.downloadUrl, ".exe"),
      zip = link(info.portableUrl, ".zip"),
      apk = link(info.android?.downloadUrl, ".apk");
    if (valid(info.version) && setup && zip) {
      all("[data-version]").forEach((el) => (el.textContent = info.version));
      all("[data-install]").forEach((el) => (el.href = setup));
      $("[data-portable]").href = zip;
    }
    if (valid(info.android?.version) && apk) {
      $("#android-v").textContent = info.android.version;
      $("[data-android]").href = apk;
    }
  })
  .catch(() => {});
