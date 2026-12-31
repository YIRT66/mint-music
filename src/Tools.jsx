import { Picker } from "./Picker";
import { ShortcutSettings } from "./ShortcutSettings";
import { globalKeys, nextSpeed } from "./shortcuts.mjs";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Trash2 } from "lucide-react";
import { useUI, Toggle } from "./ui";
import { clearCache, storageStats } from "./cache";
import { desktop } from "./platform";
import { load, save } from "./core.mjs";

export function useKeys(player, notify) {
  const { prefs, update } = useUI();
  const latest = useRef(player);
  latest.current = { player, prefs, update, notify };
  const [recording, setRecording] = useState(false);
  useEffect(() => {
    const recordingChanged = () =>
      setRecording(document.documentElement.hasAttribute("data-binding"));
    const watch = new MutationObserver(recordingChanged);
    watch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-binding"],
    });
    return () => watch.disconnect();
  }, []);
  const bindings = JSON.stringify(globalKeys(prefs));

  useEffect(() => {
    if (!desktop || !prefs.globalKeys || recording) return;
    let active = true;
    const off = listen("mint-shortcut", (e) => {
      if (active) {
        const { player: p, prefs, update, notify } = latest.current;
        if (document.documentElement.hasAttribute("data-binding")) return;
        if (e.payload >= 2) {
          const speed = nextSpeed(
            prefs.speed,
            ["faster", "slower", "normal"][e.payload - 2],
          );
          update({ speed });
          notify(speed + " ×");
        } else if (e.payload) p.skip(e.payload);
        else p.toggle();
      }
    });
    invoke("global_keys", {
      enabled: true,
      bindings: JSON.parse(bindings),
    }).catch((e) => {
      if (active) {
        notify(String(e));
        update({ globalKeys: false });
      }
    });
    return () => {
      active = false;
      off.then((fn) => fn());
      invoke("global_keys", { enabled: false }).catch(() => {});
    };
  }, [prefs.globalKeys, bindings, recording, notify, update]);
}
export function CacheSettings({ notify }) {
  const { t, prefs, update } = useUI();
  const [stats, setStats] = useState(null),
    [clearing, setClearing] = useState(false);
  useEffect(() => {
    let active = true;
    const read = () =>
      storageStats().then((s) => {
        if (active) setStats(s);
      });
    read();
    const timer = setInterval(read, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [prefs.cacheMB, clearing]);
  return (
    <section>
      <h2 data-section="cache">{t("缓存管理", "Cache")}</h2>
      <Toggle
        field="preferLocalAudio"
        label={t("自动音质优先播放已导入的同版本歌曲", "Prefer matching local files on Auto")}
      />
      <Toggle
        field="preloadAudio"
        label={t("缓存可用的歌曲音频", "Cache eligible audio")}
      />
      <Toggle
        field="preload"
        label={t(
          "预载歌单、封面和下一首",
          "Preload playlists, artwork and next track",
        )}
      />
      {[
        ["preloadCount", t("预载曲目数", "Preload tracks"), [1, 2, 3, 5], ""],
        [
          "wallMemory",
          t("封面解码缓存", "Artwork memory"),
          [48, 96, 160, 256],
          " MB",
        ],
        [
          "cacheMB",
          t("音频缓存上限", "Audio cache limit"),
          [256, 512, 1024, 2048, 4096],
          " MB",
        ],
      ].map(([field, label, values, unit]) => (
        <div className="setting-line" key={field}>
          {label}
          <Picker
            className="push option-picker"
            label={label}
            value={prefs[field]}
            options={values.map((value) => ({ value, label: value + unit }))}
            onChange={(value) => update({ [field]: Number(value) })}
          />
        </div>
      ))}
      <div className="setting-line">
        {t("已解码封面", "Decoded artwork")}
        <span className="push">
          {stats
            ? stats.wallCount +
              " · " +
              (stats.wallBytes / 1048576).toFixed(1) +
              " MB"
            : "–"}
        </span>
      </div>
      <div className="setting-line">
        {t("音频缓存", "Audio cache")}
        <span className="push">
          {stats ? (stats.size / 1048576).toFixed(1) : "–"} MB / {prefs.cacheMB}{" "}
          MB
        </span>
      </div>
      <div className="setting-line">
        {t("资料和歌词", "Data and lyrics")}
        <span className="push">
          {stats?.count ?? "–"}
          {t(" 项", " items")}
        </span>
      </div>
      <button
        className="secondary"
        disabled={clearing}
        onClick={async () => {
          setClearing(true);
          try {
            await clearCache();
            setStats(await storageStats());
            notify(t("缓存已清理", "Cache cleared"));
          } finally {
            setClearing(false);
          }
        }}
      >
        <Trash2 size={17} />
        {t("清理缓存", "Clear cache")}
      </button>
    </section>
  );
}
export function Tools({ tool, submit }) {
  const { t } = useUI();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const labels = {
    browser: t("内置浏览器", "Browser"),
    hotkeys: t("快捷键", "Shortcuts"),
    ai: t("AI 引擎", "AI engine"),
  };
  const config = load("smart-search", {});
  async function run(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (tool === "browser") {
        const url = new URL(values.address);
        if (url.protocol !== "https:")
          throw Error(t("仅支持 HTTPS 地址", "Use HTTPS"));
        if (desktop) await invoke("open_browser", { address: url.href });
        else window.open(url.href, "_blank", "noopener");
      } else {
        const query = await invoke("smart_search", values);
        save("smart-search", {
          model: values.model,
          endpoint: values.endpoint,
        });
        submit(query);
      }
      if (tool === "browser") setError("");
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  }
  if (!labels[tool]) return null;
  return (
    <div className="settings tool-page">
      <h1>{tool === "ai" ? t("智能找歌", "Smart search") : labels[tool]}</h1>
      {tool === "hotkeys" ? (
        <ShortcutSettings />
      ) : (
        <form className="auth" onSubmit={run}>
          {tool === "browser" ? (
            <>
              <label>
                {t("在独立窗口浏览网页", "Browse in a separate window")}
              </label>
              <input
                autoFocus
                required
                type="url"
                name="address"
                aria-label={t("网址", "URL")}
                placeholder="https://"
              />
            </>
          ) : (
            <>
              <label>{t("想听什么？", "What do you want to hear?")}</label>
              <input
                name="query"
                required
                maxLength={300}
                placeholder={t("描述想找的歌曲", "Describe a song")}
              />
              <h2>{t("AI 引擎", "AI engine")}</h2>
              <input
                aria-label={t("接口地址", "API URL")}
                name="endpoint"
                type="url"
                required
                defaultValue={config.endpoint || "http://127.0.0.1:11434/v1"}
              />
              <input
                name="model"
                placeholder={t("模型名", "Model")}
                required
                defaultValue={config.model || ""}
              />
              <input
                type="password"
                name="apiKey"
                autoComplete="off"
                placeholder={t(
                  "API 密钥，仅本次使用",
                  "API key for this request",
                )}
              />
              <p className="muted">
                {t(
                  "仅将这次描述发送到你填写的接口，不上传曲库。",
                  "Only this query is sent to your chosen endpoint.",
                )}
              </p>
            </>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? t("正在连接…", "Connecting…")
              : tool === "browser"
                ? t("打开", "Open")
                : t("查找歌曲", "Find a song")}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
