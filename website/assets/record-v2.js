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
let audio,
  output,
  source,
  started = 0,
  position = 0,
  index = 0,
  request = 0,
  wantsPlay = false,
  muted = false;
let spin = 0,
  speed = 0,
  lastFrame = 0,
  frame = 0,
  lastDraw = 0,
  visible = true;
const format = (t) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
const now = () =>
  source
    ? Math.min(length, Math.max(0, audio.currentTime - started))
    : position;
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
function stop() {
  request++;
  wantsPlay = false;
  position = now();
  if (source) {
    const old = source;
    source = null;
    old.onended = null;
    old.stop();
    old.disconnect();
  }
  state();
}
function openAudio() {
  if (audio) return;
  audio = new AudioContext();
  output = audio.createGain();
  output.gain.value = muted ? 0 : 1;
  output.connect(audio.destination);
}
// 首次访问时浏览器可能一直挂起 resume()，此时保留可操作的播放按钮。
function autoplay() {
  if (!featured || request !== 0) return;
  if (document.hidden) {
    document.addEventListener("visibilitychange", autoplay, { once: true });
    return;
  }
  try {
    openAudio();
    const start = () => {
      if (request === 0 && !document.hidden && audio.state === "running")
        play();
    };
    if (audio.state === "running") start();
    else
      audio
        .resume()
        .then(start)
        .catch(() => {});
  } catch {
    /* 用户点击后可以重试。 */
  }
}
async function play() {
  const token = ++request;
  wantsPlay = true;
  if (position >= length) position = 0;
  $("#audio-error").textContent = "";
  state();
  try {
    openAudio();
    const id = index;
    const resume =
      audio.state === "running" ? Promise.resolve() : audio.resume();
    if (!cache.has(id)) {
      const load = import("./" + tracks[id].file).then((mod) =>
        audio.decodeAudioData(
          Uint8Array.from(atob(mod.default), (c) => c.charCodeAt(0)).buffer,
        ),
      );
      cache.set(
        id,
        load.catch((err) => {
          cache.delete(id);
          throw err;
        }),
      );
    }
    const [buffer] = await Promise.all([cache.get(id), resume]);
    if (token !== request) return;
    const node = audio.createBufferSource();
    node.buffer = buffer;
    node.connect(output);
    node.onended = () => {
      if (source !== node) return;
      node.disconnect();
      source = null;
      position = 0;
      wantsPlay = false;
      state();
    };
    started = audio.currentTime - position;
    node.start(0, position, length - position);
    source = node;
    state();
  } catch (err) {
    if (token === request) {
      stop();
      $("#audio-error").textContent =
        "暂时无法播放这段试听，请检查网络后重试。";
    }
  }
}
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
all("[data-toggle]").forEach(
  (button) => (button.onclick = () => (wantsPlay ? stop() : play())),
);
$("#next").onclick = () => change(1);
$("#prev").onclick = () => change(-1);
$("#volume").onclick = () => {
  muted = !muted;
  $("#volume").classList.toggle("muted", muted);
  $("#volume").setAttribute("aria-label", muted ? "取消静音" : "静音");
  if (output)
    output.gain.setTargetAtTime(muted ? 0 : 1, audio.currentTime, 0.012);
};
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
