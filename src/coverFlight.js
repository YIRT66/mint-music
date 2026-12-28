// 先保留出发海报的实例；墙面缩放、换歌后再从可见的同曲海报中选落点。
export function posterFor(root, id, source) {
  if (!root) return null;
  const candidates = [...root.querySelectorAll(".mw-poster")].filter(
    (el) => el.dataset.track === String(id),
  );
  let best = null,
    score = -1;
  for (const item of candidates) {
    const box = item.getBoundingClientRect();
    const w = Math.min(innerWidth, box.right) - Math.max(0, box.left);
    const h = Math.min(innerHeight, box.bottom) - Math.max(0, box.top);
    if (w <= 0 || h <= 0) continue;
    if (item === source) return item;
    if (w * h > score) {
      score = w * h;
      best = item;
    }
  }
  return best;
}
export function snapshotArt(node) {
  const art = node?.querySelector("img.art");
  if (!art) return null;
  return { rect: node.getBoundingClientRect(), image: art.cloneNode(false) };
}
export function returnCover(host, shot, target) {
  if (!shot || !host) return;
  const { image, rect } = shot;
  const to = target?.getBoundingClientRect();
  if (!rect.width || !to?.width) return;
  const container = host.getBoundingClientRect();
  image.className = "mw-flight";
  image.setAttribute("aria-hidden", "true");
  Object.assign(image.style, {
    width: rect.width + "px",
    height: rect.height + "px",
    left: rect.left - container.left + "px",
    top: rect.top - container.top + "px",
  });
  host.appendChild(image);
  const run = image.animate(
    [
      { transform: "none", opacity: 1 },
      { opacity: 1, offset: 0.69 },
      {
        transform:
          "translate3d(" +
          (to.left - rect.left) +
          "px," +
          (to.top - rect.top) +
          "px,0) scale(" +
          to.width / rect.width +
          "," +
          to.height / rect.height +
          ")",
        opacity: 0,
      },
    ],
    { duration: 460, easing: "cubic-bezier(.2,.77,.2,1)" },
  );
  run.onfinish = run.oncancel = () => image.remove();
  return () => {
    run.cancel();
    image.remove();
  };
}
