// 此页面仅承载独立的插件线程。只接受父窗口一次性传入的消息通道。
window.addEventListener("message", function start(e) {
  if (e.source !== parent || !e.ports[0] || typeof e.data !== "string") return;
  window.removeEventListener("message", start);
  const port = e.ports[0];
  const sdk = `
 const pending=new Map(), listeners=new Map();let seq=0;
 const mint=Object.freeze({
  call(method,...args){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});postMessage({id,method,args})})},
  on(name,handler){const set=listeners.get(name)||new Set();listeners.set(name,set);set.add(handler);return ()=>set.delete(handler)}
 });
 onmessage=({data})=>{if(data.event){for(const f of listeners.get(data.event)||[])f(data.value);return}
 const p=pending.get(data.id);if(!p)return;pending.delete(data.id);data.error?p.reject(Error(data.error)):p.resolve(data.result)};
 self.addEventListener("unhandledrejection",()=>postMessage({fault:true}));
 `;
  let worker, url, timer;
  const fail = () => {
    worker?.terminate();
    port.postMessage({ fault: true });
    clearTimeout(timer);
  };
  try {
    url = URL.createObjectURL(
      new Blob(
        [
          sdk,
          "\n;(async()=>{\n",
          e.data,
          "\n})();\npostMessage({ready:true});",
        ],
        { type: "text/javascript" },
      ),
    );
    worker = new Worker(url);
    let since = Date.now(),
      count = 0;
    timer = setTimeout(fail, 7000);
    worker.onmessage = ({ data }) => {
      if (Date.now() - since > 1000) {
        since = Date.now();
        count = 0;
      }
      if (++count > 80 || data?.fault) return fail();
      if (data?.ready) {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
      }
      port.postMessage(data);
    };
    worker.onerror = fail;
    port.onmessage = ({ data }) => worker.postMessage(data);
    window.addEventListener("pagehide", () => worker.terminate(), {
      once: true,
    });
  } catch {
    fail();
  }
});
