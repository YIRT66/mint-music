import { useState, useEffect } from "react";
import { isTauri, invoke, convertFileSrc } from "@tauri-apps/api/core";
import { Layers, Check, ChevronDown, RefreshCw, Film } from "lucide-react";
import { useUI } from "./ui";

export function useWorkshop(id) {
  const [entry, setEntry] = useState(null);
  useEffect(() => {
    let active = true;
    if (!id || !isTauri()) return;
    invoke("wallpaper_engine", { id })
      .then(([row]) => {
        if (active)
          setEntry(
            row
              ? {
                  id,
                  src: convertFileSrc(row.file || row.preview),
                  video: !!row.file,
                }
              : { id, missing: true },
          );
      })
      .catch(() => {
        if (active) setEntry({ id, missing: true });
      });
    return () => {
      active = false;
    };
  }, [id]);
  return id && entry?.id === id ? entry : null;
}
export function WorkshopPicker() {
  const { t, prefs: p, update, reduced } = useUI();
  const [open, toggle] = useState(false),
    [items, setItems] = useState(null),
    [query, search] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  if (!isTauri()) return null;
  const selected = p.backdrop === "workshop";
  async function scan() {
    setBusy(true);
    setError("");
    try {
      setItems(await invoke("wallpaper_engine"));
    } catch {
      setError(
        t(
          "未能读取 Steam 壁纸库，请重试。",
          "Unable to read the Steam library.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const shown = items?.filter((row) =>
    row.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="workshop">
      <button
        className="workshop-toggle"
        aria-expanded={open}
        onClick={() => {
          if (!open && !items) scan();
          toggle(!open);
        }}
      >
        <Layers size={18} />
        <strong>Wallpaper Engine</strong>
        <span>{selected ? p.workshopTitle : t("本机壁纸库", "Installed")}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <>
          <div className="workshop-tools">
            <input
              type="search"
              value={query}
              placeholder={t("搜索已安装的壁纸", "Search installed wallpapers")}
              onChange={(e) => search(e.target.value)}
            />
            <button
              onClick={scan}
              disabled={busy}
              aria-label={t("重新扫描壁纸", "Scan again")}
            >
              <RefreshCw size={16} className={busy ? "loading" : ""} />
            </button>
          </div>
          {error ? (
            <p role="alert">{error}</p>
          ) : busy ? (
            <p>{t("正在读取 Steam 壁纸库…", "Reading Steam library…")}</p>
          ) : !shown?.length ? (
            <p>
              {items?.length
                ? t("没有匹配的壁纸", "No matches")
                : t(
                    "未找到壁纸，请先在 Wallpaper Engine 中下载。",
                    "Download a wallpaper in Wallpaper Engine first.",
                  )}
            </p>
          ) : (
            <div className="workshop-grid">
              {shown.map((row) => (
                <button
                  key={row.id}
                  data-type={row.file ? "video" : "preview"}
                  aria-pressed={selected && p.workshopId === row.id}
                  onClick={() => {
                    update({
                      backdrop: "workshop",
                      workshopId: row.id,
                      workshopTitle: row.title,
                      workshopVideo: !!row.file,
                    });
                    toggle(false);
                  }}
                >
                  <span>
                    {row.preview &&
                    (!reduced ||
                      !row.preview.toLowerCase().endsWith(".gif")) ? (
                      <img
                        alt=""
                        loading="lazy"
                        src={convertFileSrc(row.preview)}
                      />
                    ) : (
                      <Film size={19} />
                    )}
                    {selected && p.workshopId === row.id && <Check size={17} />}
                  </span>
                  <strong>{row.title}</strong>
                  <small>
                    {row.file
                      ? t("视频壁纸", "Video")
                      : t("仅预览图", "Preview only")}
                  </small>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
