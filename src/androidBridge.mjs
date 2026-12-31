import {anySignal,timeoutSignal} from "./abortSignals.mjs";
export const android = import.meta.env?.MODE === "android";
// 同时覆盖动态加载的 PV 渲染依赖。
if (android) {
  if (!AbortSignal.any) Object.defineProperty(AbortSignal,"any",{value:anySignal,configurable:true,writable:true});
  if (!AbortSignal.timeout) Object.defineProperty(AbortSignal,"timeout",{value:timeoutSignal,configurable:true,writable:true});
  if (!AbortSignal.prototype.throwIfAborted) Object.defineProperty(AbortSignal.prototype,"throwIfAborted",{configurable:true,writable:true,value(){
    if(this.aborted) throw this.reason ?? new DOMException("操作已取消","AbortError");
  }});
}
const native = android && location.hostname === "appassets.androidplatform.net";
let port;
const waiting = new Map();
if (native) {
  window.addEventListener("message", (e) => {
    if (e.data !== "mint-android" || !e.ports[0] || (e.source && e.source !== window)) return;
    port = e.ports[0];
    port.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.event) {
        window.dispatchEvent(new CustomEvent("mint-android-control", {detail: msg}));
        return;
      }
      const job = waiting.get(msg.id);
      if (!job) return;
      if (msg.error) job.reject(Object.assign(Error(msg.error), {status:msg.status}));
      else job.resolve(msg.result);
    };
    for (const job of waiting.values()) port.postMessage(job.message);
  });
}
export const isNativeAndroid = native;
export function phone(action, data = {}, signal) {
  if (!native) return Promise.resolve(false);
  const id=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
    signal?.throwIfAborted();
    const done=()=>{
      clearTimeout(timer);
      waiting.delete(id);
      signal?.removeEventListener("abort",cancel);
    };
    const cancel=()=>{
      port?.postMessage(JSON.stringify({id:crypto.randomUUID(),action:"cancel",data:{id}}));
      done();
      reject(signal?.reason ?? Error("请求超时"));
    };
    const timer=setTimeout(cancel,(action==="platform"||action==="exportFolder")?600000:Math.max(15000,(data.timeoutMs||30000)+3000));
    const message=JSON.stringify({id,action,data});
    waiting.set(id,{message,resolve:value=>{done();resolve(value)},reject:e=>{done();reject(e)}});
    signal?.addEventListener("abort",cancel,{once:true});
    port?.postMessage(message);
  });
}
export const androidBrowser = url => native ? phone("browser",{url}) : window.open(url,"_blank","noopener");
