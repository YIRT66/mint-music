// 先于 React 载入。只在主窗口启动一次，主界面并行初始化。
(function () {
  "use strict";
  if (location.hash === "#mini-player" || location.hash === "#desktop-lyrics") return;
  var root = document.documentElement, done = false, active;
  var script = document.currentScript;
  var base = new URL(".", script.src);
  var options = {};
  try { options = JSON.parse(localStorage.getItem("mint2.preferences") || "{}") || {}; } catch (_) {}
  function theme() {
    if (root.dataset.theme) return root.dataset.theme;
    if (options.theme === "system") return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    return options.theme === "dark" ? "dark" : "light";
  }
  function show(preview) {
    if (active) active();
    var dark = theme() === "dark";
    var panel = document.createElement("div"), title = document.createElement("img");
    panel.id = "mint-intro";
    panel.setAttribute("aria-hidden","true");
    panel.style.cssText = "position:fixed;inset:0;z-index:2147483640;display:grid;place-items:center;isolation:isolate;contain:strict;overflow:hidden;pointer-events:auto;background:"+(dark?"#121413":"#fafbfa")+";transition:opacity 230ms cubic-bezier(.22,.66,.31,1)";
    title.alt = "";
    title.draggable = false;
    title.style.cssText = "display:block;width:clamp(246px,38vw,642px);max-width:77vw;height:auto;aspect-ratio:1664/448;object-fit:contain;opacity:0;transition:opacity 120ms ease,transform 240ms cubic-bezier(.32,0,.22,1);";
    var timer, guard, finished = false, hiding = false;
    function remove() {
      clearTimeout(timer); clearTimeout(guard);
      panel.remove();
      window.removeEventListener("keydown",skip,true);
      window.removeEventListener("mint:ready",finish);
      if (active === remove) active = null;
    }
    function close() {
      if (hiding) return;
      hiding = true;
      panel.style.opacity = "0";
      panel.style.pointerEvents = "none";
      title.style.transform = "translateY(-5px) scale(1.035)";
      title.style.opacity = "0";
      clearTimeout(guard);
      guard = setTimeout(remove,255);
    }
    function skip(e) {
      if (hiding || e.isComposing || e.key === "Control" || e.key === "Shift" || e.key === "Alt" || e.key === "Meta") return;
      if (e.key === "Escape" || e.key === " ") {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      close();
    }
    function finish() {
      if (finished && (preview || done)) close();
    }
    active = remove;
    panel.appendChild(title);
    document.body.appendChild(panel);
    panel.addEventListener("pointerdown",skip);
    window.addEventListener("keydown",skip,true);
    window.addEventListener("mint:ready",finish);
    title.addEventListener("error",remove,{once:true});
    title.addEventListener("load",function () {
      if (hiding) return;
      title.style.opacity = "1";
      timer = setTimeout(function () { finished = true; finish(); }, 1130);
    }, {once:true});
    guard = setTimeout(remove,3700);
    title.src = new URL("mint-"+(dark?"dark":"light")+".webp",base).href;
  }
  window.addEventListener("mint:ready",function () {done = true;},{once:true});
  window.addEventListener("mint:preview-startup",function () { show(true); });
  var reduced = options.reduce || options.motion === "reduced" ||
    (options.motion === "system" && options.motionChosen && matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (!reduced && options.startupMotion !== false && !document.hidden) show(false);
})();
