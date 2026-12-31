import { timeoutSignal } from "./abortSignals.mjs";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowUpRight,
  RefreshCw,
  ArrowUpCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { desktop } from "./platform";
import { webPlayer } from "./webMode.mjs";
import { load, save } from "./core.mjs";
import { Toggle, Dialog, useUI } from "./ui";
import { releaseInfo, shouldPrompt } from "./releases.mjs";
import { version } from "../package.json";
import changes from "./changes.md?raw";
import "./updates.css";

const releasePage = "https://github.com/YIRT66/mint-music/releases/latest";
const hour = 3600000;

function readCache() {
  const cache = load("releaseCache", null);
  try {
    return { release: releaseInfo(cache.data, version), checked: cache.time };
  } catch {
    return {};
  }
}
async function latest() {
  if (desktop) return invoke("latest_release");
  const response = await fetch(
    "https://api.github.com/repos/YIRT66/mint-music/releases/latest",
    {
      credentials: "omit",
      cache: "no-store",
      signal: timeoutSignal(12000),
    },
  );
  if (!response.ok) throw Error();
  return response.json();
}
export function useUpdates() {
  const { prefs, t } = useUI();
  const [{ release, checked }, result] = useState(readCache);
  const [checking, busy] = useState(false),
    [failed, fail] = useState(false),
    [notice, prompt] = useState(false),
    [open, show] = useState(false),
    [linkError, setLinkError] = useState(false);
  const running = useRef(false);
  const enabled = useRef(prefs.autoUpdates);
  enabled.current = prefs.autoUpdates;
  const canShow = (r) => shouldPrompt(r, load("updateDecision", null));
  async function check(manual = false) {
    if (running.current) return;
    running.current = true;
    busy(true);
    fail(false);
    try {
      const raw = await latest();
      const data = {
        tag_name: raw.tag_name,
        published_at: raw.published_at,
        draft: raw.draft,
        prerelease: raw.prerelease,
        body: typeof raw.body === "string" ? raw.body.slice(0, 16000) : "",
      };
      const info = releaseInfo(data, version);
      const time = Date.now();
      result({ release: info, checked: time });
      try {
        save("releaseCache", { data, time });
      } catch {}
      prompt(!manual && enabled.current && canShow(info));
    } catch {
      fail(true);
    } finally {
      running.current = false;
      busy(false);
    }
  }
  useEffect(() => {
    if (webPlayer || !prefs.autoUpdates) {
      prompt(false);
      return;
    }
    const run = () => {
      const cache = readCache();
      const age = Date.now() - cache.checked;
      if (age >= 0 && age < 6 * hour) prompt(canShow(cache.release));
      else check();
    };
    const timer = setTimeout(run, 3500);
    const interval = setInterval(run, 6 * hour);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [prefs.autoUpdates]);
  function dismiss(skip = false) {
    if (release)
      save("updateDecision", {
        version: release.version,
        skip,
        until: Date.now() + 24 * hour,
      });
    prompt(false);
    show(false);
  }
  async function download() {
    setLinkError(false);
    try {
      if (desktop) await invoke("open_project", { project: "releases" });
      else window.open(releasePage, "_blank", "noopener,noreferrer");
      if (release?.newer) dismiss();
    } catch {
      setLinkError(true);
    }
  }
  const status = checking
    ? t("正在检查更新…", "Checking for updates…")
    : failed
      ? t("检查失败，请稍后重试", "Check failed. Try again later.")
      : release?.newer
        ? t("发现新版本", "Update available") + " " + release.version
        : release
          ? t("已是最新版本", "Up to date")
          : t("版本更新", "Software update");
  return {
    release,
    checked,
    checking,
    failed,
    notice,
    open,
    show,
    check,
    download,
    dismiss,
    status,
    linkError,
  };
}
export function UpdatesPanel({ state: s }) {
  const { t } = useUI();
  return (
    <section className="updates-panel">
      <div className="update-row">
        <div>
          <strong role="status">{s.status}</strong>
          <p>
            {t("当前版本", "Installed")} {version}
            {s.release && (
              <>
                {" "}
                ·{" "}
                {s.failed
                  ? t("上次检测", "Last result")
                  : t("最新正式版", "Latest stable")}{" "}
                {s.release.version}
              </>
            )}
          </p>
        </div>
        <button
          className="secondary"
          disabled={s.checking}
          onClick={() => s.check(true)}
        >
          <RefreshCw className={s.checking ? "loading" : ""} size={15} />
          {t("检查更新", "Check for updates")}
        </button>
      </div>
      <Toggle
        field="autoUpdates"
        label={t("启动时自动检查更新", "Check automatically at startup")}
      />
      <div className="update-links">
        <button onClick={() => s.show(true)}>
          {s.release?.newer
            ? t("查看新版改进与修复", "What's new")
            : t("查看版本说明", "Release notes")}
        </button>
        {(s.release?.newer || s.failed) && (
          <button onClick={s.download}>
            {t("前往 GitHub 下载", "Download on GitHub")}
            <ArrowUpRight size={15} />
          </button>
        )}
        {s.checked > 0 && (
          <small>
            {t("上次检查", "Last checked")}{" "}
            {new Date(s.checked).toLocaleString(t("zh-CN", "en-US"), {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </small>
        )}
      </div>
      {s.linkError && <p>{releasePage}</p>}
    </section>
  );
}
export function UpdateMessage({ state: s, quiet }) {
  const { t } = useUI();
  const r = s.release;
  const remote = r?.comparison >= 0;
  const notes =
    remote && r.notes
      ? r.notes
      : r?.newer
        ? t("请在发布页查看版本说明。", "View the release notes on GitHub.")
        : changes;
  return (
    <>
      {s.notice && r?.newer && !s.open && !quiet && (
        <aside className="update-hint" role="status">
          <ArrowUpCircle size={18} />
          <button onClick={() => s.show(true)}>
            {t("发现新版本", "New version")} {r.version} ·{" "}
            {t("查看更新", "What's new")}
          </button>
          <button
            aria-label={t("稍后提醒", "Remind me later")}
            onClick={() => s.dismiss()}
          >
            <X size={16} />
          </button>
        </aside>
      )}
      {s.open && (
        <Dialog
          className="version-dialog"
          title={t("版本说明", "Release notes")}
          onClose={() => s.show(false)}
        >
          <div className="release-body">
            <strong>薄荷音乐 {remote ? r.version : version}</strong>
            {remote && r.date && <small>{r.date}</small>}
            {notes.split(/\r?\n/).map((line, i) => {
              const content = line
                .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
                .replace(/\*\*|`/g, "")
                .trim();
              if (!content) return null;
              if (/^#{1,5} /.test(content))
                return <h3 key={i}>{content.replace(/^#+ /, "")}</h3>;
              return <p key={i}>{content.replace(/^[-*] /, "• ")}</p>;
            })}
            {s.linkError && <p>{releasePage}</p>}
          </div>
          <div className="version-actions">
            {r?.newer ? (
              <>
                <button className="link" onClick={() => s.dismiss(true)}>
                  {t("跳过此版本", "Skip this version")}
                </button>
                <button className="secondary" onClick={() => s.dismiss()}>
                  {t("稍后提醒", "Later")}
                </button>
                <button className="primary" onClick={s.download}>
                  {t("前往下载", "Download")}
                  <ArrowUpRight size={16} />
                </button>
              </>
            ) : (
              <button className="secondary" onClick={() => s.show(false)}>
                <CheckCircle2 size={16} />
                {t("关闭", "Close")}
              </button>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
