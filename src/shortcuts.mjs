export const shortcuts = [
  ["search", "搜索", "Search", "Ctrl+KeyK"],
  ["toggle", "播放或暂停", "Play / pause", "Space"],
  ["prev", "上一首", "Previous track", "Ctrl+ArrowLeft"],
  ["next", "下一首", "Next track", "Ctrl+ArrowRight"],
  ["faster", "提高倍速", "Speed up", "Equal"],
  ["slower", "降低倍速", "Slow down", "Minus"],
  ["normal", "恢复原速", "Normal speed", "Digit0"],
  ["back", "返回", "Back", "Escape"],
  ["full", "全屏播放", "Full screen", "F11"],
  ["wall", "封面墙与单曲", "Cover wall / track", "KeyB"],
  ["pv", "进入 PV 或切换样式", "PV / next style", "KeyV"],
  ["filter", "搜索封面墙", "Search cover wall", "Slash"],
  ["globalPrev", "上一首", "Previous track", "Ctrl+Alt+ArrowLeft"],
  ["globalToggle", "播放或暂停", "Play / pause", "Ctrl+Alt+Space"],
  ["globalNext", "下一首", "Next track", "Ctrl+Alt+ArrowRight"],
  ["globalFaster", "提高倍速", "Speed up", "Ctrl+Alt+Equal"],
  ["globalSlower", "降低倍速", "Slow down", "Ctrl+Alt+Minus"],
  ["globalNormal", "恢复原速", "Normal speed", "Ctrl+Alt+Digit0"],
];
const defaults = Object.fromEntries(
  shortcuts.map(([id, , , key]) => [id, key]),
);
export const keyFor = (prefs, id) => prefs.shortcuts?.[id] ?? defaults[id];
const vk = {
  Space: 32,
  Escape: 27,
  Enter: 13,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  Home: 36,
  End: 35,
  PageUp: 33,
  PageDown: 34,
  Insert: 45,
  Delete: 46,
  Minus: 189,
  Equal: 187,
  Comma: 188,
  Period: 190,
  Slash: 191,
  Semicolon: 186,
  Quote: 222,
  BracketLeft: 219,
  BracketRight: 221,
  Backquote: 192,
  Backslash: 220,
  NumpadAdd: 107,
  NumpadSubtract: 109,
  NumpadMultiply: 106,
  NumpadDivide: 111,
  NumpadDecimal: 110,
};
const names = {
  Space: "Space",
  Escape: "Esc",
  ArrowLeft: "←",
  ArrowUp: "↑",
  ArrowRight: "→",
  ArrowDown: "↓",
  Minus: "−",
  Equal: "=",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Backquote: "\x60",
  Backslash: "\\",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num −",
};
export function virtualKey(code) {
  if (/^(Key[A-Z]|Digit\d)$/.test(code)) return code.at(-1).charCodeAt(0);
  if (/^Numpad\d$/.test(code)) return 96 + Number(code.at(-1));
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return 111 + Number(code.slice(1));
  return vk[code] || 0;
}
export const labelKey = (key) =>
  key
    .split("+")
    .map((code) => names[code] || code.replace(/^(Key|Digit)/, ""))
    .join(" + ");
export function chord(e) {
  if (e.isComposing || e.metaKey || !virtualKey(e.code)) return "";
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.code]
    .filter(Boolean)
    .join("+");
}
export function matches(e, prefs, id) {
  if (e.isComposing || e.defaultPrevented || documentCapture()) return false;
  const value = keyFor(prefs, id);
  return !!value && chord(e) === value;
}
const documentCapture = () =>
  typeof document !== "undefined" &&
  document.documentElement.hasAttribute("data-binding");
export const globalKeys = (prefs) =>
  shortcuts
    .filter(([id]) => id.startsWith("global"))
    .map(([id]) => {
      const keys = keyFor(prefs, id).split("+");
      return [
        (keys.includes("Ctrl") ? 2 : 0) |
          (keys.includes("Alt") ? 1 : 0) |
          (keys.includes("Shift") ? 4 : 0),
        virtualKey(keys.at(-1)),
      ];
    });
export function conflict(prefs, id, key) {
  return (
    key &&
    shortcuts.find(([other]) => other !== id && keyFor(prefs, other) === key)
  );
}
export const nextSpeed = (speed, action) =>
  action === "normal"
    ? 1
    : Math.min(
        2,
        Math.max(
          0.5,
          Math.round(
            (Number(speed) || 1) * 4 + (action === "faster" ? 1 : -1),
          ) / 4,
        ),
      );
