// 一些 Android System WebView 支持 AbortController，但还没有组合信号接口。
const nativeAny = globalThis.AbortSignal?.any?.bind(AbortSignal);
export function anySignal(inputs) {
  if (nativeAny) return nativeAny(inputs);
  const child = new AbortController();
  const sources = new Set(inputs);
  function cancel(event) {
    for (const signal of sources) signal.removeEventListener("abort", cancel);
    sources.clear();
    child.abort(event.target.reason);
  }
  for (const signal of sources) {
    if (signal.aborted) {
      cancel({target:signal});
      break;
    }
    signal.addEventListener("abort", cancel, {once:true});
  }
  return child.signal;
}
const nativeTimeout = globalThis.AbortSignal?.timeout?.bind(AbortSignal);
export function timeoutSignal(ms) {
  if (nativeTimeout) return nativeTimeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException("请求超时", "TimeoutError")), ms);
  return controller.signal;
}
