import { isNativeAndroid, phone } from "./androidBridge.mjs";
import { useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Dialog } from "./ui";
import { sourceOf, clean, unique } from "./core.mjs";
import { desktop, readData } from "./platform";

export function useSongDownloads({
  verified,
  guest,
  statuses,
  localTracks,
  importLocal,
}) {
  const [state, set] = useState(null),
    active = useRef(false),
    cancel = useRef(false);
  async function start(rows, title = "") {
    if (active.current) return;
    const list = unique(rows),
      total = list.length;
    active.current = true;
    cancel.current = false;
    let exporting = false;
    let done = 0,
      saved = 0,
      blocked = 0,
      unlinked = 0,
      matched = 0;
    const skipped = [];
    const update = (busy, error = "") =>
      set({
        busy,
        total,
        done,
        saved,
        blocked,
        unlinked,
        matched,
        error,
        skipped: skipped.slice(0, 6),
      });
    update(true);
    try {
      const library = new Map();
      const key = (t) => clean(t.title) + "|" + clean(t.artist);
      for (const t of localTracks) {
        if (
          !t.id.startsWith("file-") ||
          !clean(t.title) ||
          !clean(t.artist) ||
          !(t.duration > 0)
        )
          continue;
        const k = key(t);
        if (!library.has(k)) library.set(k, []);
        library.get(k).push(t);
      }
      for (let n = 0; n < total && !cancel.current; n += 8) {
        const part = list.slice(n, n + 8),
          items = [];
        for (const original of part) {
          const provider = sourceOf(original);
          let t = original;
          if (provider !== "local") {
            if (
              !verified ||
              guest ||
              !statuses.some(
                (x) => x.id === provider && (x.authenticated ?? x.connected),
              )
            ) {
              unlinked++;
              continue;
            }
            // 平台播放地址不作为下载链接。仅允许用户已导入的同版本原件。
            const candidates = (library.get(key(original)) || []).filter(
              (file) => Math.abs(file.duration - original.duration) <= 2,
            );
            const matchedAlbum = candidates.filter(
              (file) =>
                clean(original.album) &&
                clean(file.album) === clean(original.album),
            );
            t =
              matchedAlbum.length === 1
                ? matchedAlbum[0]
                : candidates.length === 1
                  ? candidates[0]
                  : null;
            if (!t || !(original.duration > 0)) {
              if (skipped.length < 6)
                skipped.push(
                  [original.title, original.artist].filter(Boolean).join(" · "),
                );
              blocked++;
              continue;
            }
            matched++;
          }
          const lyrics =
            (await readData("lyrics." + t.id).catch(() => null)) ||
            t.lyrics ||
            "";
          if (desktop)
            items.push({
              id: t.id,
              title: t.title || "未命名",
              artist: t.artist || "未知歌手",
              lyrics: typeof lyrics === "string" ? lyrics : "",
            });
          else if (t.id.startsWith("file-") && t.url?.startsWith("blob:")) {
            if (isNativeAndroid) {
              if (!exporting) exporting = await phone("exportFolder");
              const blob = await fetch(t.url).then(r=>r.blob());
              if (!blob.size) throw Error("本地文件为空");
              for (let n = 0; n < blob.size; n += 196608) {
                if (cancel.current) break;
                const chunk = await new Promise((resolve,reject)=>{
                  const reader = new FileReader();
                  reader.onload = ()=>resolve(reader.result.split(",")[1]);
                  reader.onerror = ()=>reject(Error("读取本地文件失败"));
                  reader.readAsDataURL(blob.slice(n,n+196608));
                });
                await phone("exportChunk",{chunk,...(n?{}:{name:t.filename||t.title,size:blob.size})});
              }
              if (cancel.current) break;
              saved++;
              continue;
            }
            const a = document.createElement("a");
            a.href = t.url;
            a.download = t.filename || t.title;
            a.click();
            saved++;
          }
        }
        if (items.length)
          saved += await invoke("save_songs", { items, folder: title || "" });
        done += part.length;
        update(true);
      }
      update(false);
    } catch (e) {
      update(false, e.message || String(e));
    } finally {
      if (exporting) await phone("exportEnd").catch(()=>{});
      active.current = false;
    }
  }
  return {
    start,
    panel: state && (
      <Dialog
        title={
          state.busy
            ? "正在下载"
            : state.done < state.total
              ? "下载已停止"
              : state.saved
                ? "下载完成"
                : "没有可下载的文件"
        }
        className="song-download"
        onClose={() => {
          if (state.busy) cancel.current = true;
          else set(null);
        }}
      >
        <p>
          {state.busy
            ? "正在处理 " + state.done + " / " + state.total
            : "已保存 " + state.saved + " / " + state.total + " 首"}
        </p>
        {state.busy && (
          <progress
            value={state.done}
            max={state.total || 1}
            aria-label="下载进度"
          />
        )}
        {!!state.unlinked && <p>{state.unlinked} 首需要先登录对应音源。</p>}
        {!!state.blocked && (
          <>
            <p>
              {state.blocked}{" "}
              首没有可用的下载文件，已跳过。已从浏览器保存的歌曲可直接导入本地音乐。
            </p>
            {state.total > 1 && (
              <ul>
                {state.skipped.map((name, i) => (
                  <li key={i}>{name}</li>
                ))}
                {state.blocked > state.skipped.length && (
                  <li>另有 {state.blocked - state.skipped.length} 首</li>
                )}
              </ul>
            )}
          </>
        )}
        {!!state.matched && (
          <p>{state.matched} 首使用了本机曲库中匹配的原文件。</p>
        )}
        {state.error && <p role="alert">{state.error}</p>}
        {!state.busy &&
          state.done > state.blocked + state.unlinked + state.saved && (
            <p>部分原文件不可用，请检查文件位置和磁盘空间。</p>
          )}
        <div className="actions-line">
          {!!state.blocked && !state.busy && importLocal && (
            <button
              className="secondary"
              onClick={() => {
                set(null);
                importLocal();
              }}
            >
              导入已下载文件
            </button>
          )}
          {!!state.saved && desktop && (
            <button
              className="secondary"
              onClick={() =>
                invoke("show_downloads").catch(() =>
                  set((v) => ({
                    ...v,
                    error: "请打开系统下载目录中的薄荷音乐文件夹",
                  })),
                )
              }
            >
              打开文件夹
            </button>
          )}
          <button
            className="primary"
            onClick={() => {
              if (state.busy) cancel.current = true;
              else set(null);
            }}
          >
            {state.busy ? "停止下载" : "完成"}
          </button>
        </div>
      </Dialog>
    ),
  };
}
