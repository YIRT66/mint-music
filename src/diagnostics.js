import { invoke } from "@tauri-apps/api/core";
import { desktop } from "./platform";
const last = new Map(),
  rows = [];
export const descriptions = {
  plugin: ["插件异常停止", "Plugin stopped"],
  start: ["应用启动", "App started"],
  clean: ["正常退出", "Clean exit"],
  unexpected: ["上次运行异常中断", "Previous session ended unexpectedly"],
  panic: ["原生进程发生异常", "Native panic"],
  script: ["界面运行异常", "UI error"],
  promise: ["未处理的异步错误", "Unhandled rejection"],
  render: ["界面渲染失败", "Rendering failed"],
  stall: ["播放等待缓冲", "Playback buffering"],
  audio: ["音频输出异常", "Audio output error"],
  resume: ["缓冲后恢复播放", "Playback resumed"],
  source: ["音源解析失败", "Stream resolution failed"],
  net_connect: ["服务器连接未建立", "Server connection failed"],
  net_timeout: ["接口等待超时", "API request timed out"],
  net_gateway: ["网关或上游服务异常", "Gateway or upstream error"],
  net_recovered: ["重试后连接恢复", "Request recovered on retry"],
  frame: ["界面长帧", "Long frame"],
  output_exit: ["音频进程异常退出", "Audio process exited"],
};
export function report(event) {
  if (!Object.hasOwn(descriptions, event)) return;
  const now = Date.now();
  if (now - (last.get(event) || 0) < 5000) return;
  last.set(event, now);
  if (desktop) invoke("diagnostics", { action: "log", event }).catch(() => {});
  else {
    rows.unshift({ time: now, event });
    rows.length = Math.min(rows.length, 150);
  }
}
export async function logs(action = "read") {
  if (desktop) return invoke("diagnostics", { action });
  if (action === "clear") rows.length = 0;
  return rows.slice();
}
export function startDiagnostics() {
  const error = (e) => {
    if (e instanceof ErrorEvent) report("script");
  };
  const rejection = (e) => {
    if (e.reason?.name !== "AbortError") report("promise");
  };
  const output = () => report("audio");
  const network = (e) => report(e.detail);
  window.addEventListener("mint-network", network);
  window.addEventListener("error", error);
  window.addEventListener("unhandledrejection", rejection);
  window.addEventListener("mint-output-error", output);
  if (!desktop) report("start");
  let observer;
  if (
    globalThis.PerformanceObserver?.supportedEntryTypes?.includes("longtask")
  ) {
    observer = new PerformanceObserver((records) => {
      if (
        !document.hidden &&
        records.getEntries().some((x) => x.duration > 180)
      )
        report("frame");
    });
    observer.observe({ type: "longtask" });
  }
  return () => {
    observer?.disconnect();
    window.removeEventListener("mint-network", network);
    window.removeEventListener("error", error);
    window.removeEventListener("unhandledrejection", rejection);
    window.removeEventListener("mint-output-error", output);
  };
}
