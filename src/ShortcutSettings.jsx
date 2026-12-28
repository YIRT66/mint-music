import { useEffect, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { useUI, Toggle } from "./ui";
import { desktop } from "./platform";
import { chord, conflict, keyFor, labelKey, shortcuts } from "./shortcuts.mjs";
import "./shortcuts.css";
export function ShortcutSettings() {
  const { prefs, update, t } = useUI();
  const [editing, edit] = useState(""),
    [error, warn] = useState("");
  const save = (id, key) => {
    update({ shortcuts: { ...prefs.shortcuts, [id]: key } });
    edit("");
    warn("");
  };
  useEffect(() => {
    if (!editing) return;
    const root = document.documentElement;
    root.setAttribute("data-binding", "");
    const keydown = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || e.isComposing || /^(Control|Shift|Alt|Meta)/.test(e.code))
        return;
      if (e.code === "Escape" && editing !== "back") {
        edit("");
        warn("");
        return;
      }
      if (e.code === "Backspace") {
        save(editing, "");
        return;
      }
      const key = chord(e);
      if (
        !key ||
        [
          "Alt+F4",
          "Ctrl+KeyR",
          "Ctrl+Shift+KeyR",
          "F5",
          "Ctrl+KeyW",
          "Ctrl+Alt+Delete",
        ].includes(key)
      )
        return warn(
          t(
            "这个组合键由系统或窗口使用，请换一个。",
            "Choose another key combination.",
          ),
        );
      if (editing.startsWith("global") && !e.ctrlKey && !e.altKey)
        return warn(
          t(
            "全局快捷键需要包含 Ctrl 或 Alt。",
            "Include Ctrl or Alt in global shortcuts.",
          ),
        );
      const other = conflict(prefs, editing, key);
      if (other)
        return warn(
          t("已绑定到", "Already assigned to ") +
            (other[0].startsWith("global") ? t("全局 · ", "Global · ") : "") +
            t(other[1], other[2]),
        );
      save(editing, key);
    };
    const cancel = () => {
      edit("");
      warn("");
    };
    window.addEventListener("keydown", keydown, true);
    window.addEventListener("blur", cancel);
    return () => {
      root.removeAttribute("data-binding");
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("blur", cancel);
    };
  }, [editing, prefs, update, t]);
  function group(global) {
    return shortcuts
      .filter(([id]) => id.startsWith("global") === global)
      .map(([id, cn, en]) => {
        const key = keyFor(prefs, id),
          active = editing === id;
        return (
          <div key={id} className="binding-row">
            <div>
              {t(cn, en)}
              {active && error && <small role="alert">{error}</small>}
            </div>
            <button
              className="binding-key"
              data-key={id}
              aria-pressed={active}
              aria-label={t(cn, en) + " " + labelKey(key)}
              onBlur={() => {
                if (active) edit("");
              }}
              onClick={() => {
                warn("");
                edit(active ? "" : id);
              }}
            >
              {active
                ? t("请按组合键…", "Press keys…")
                : labelKey(key) || t("未绑定", "Unassigned")}
            </button>
            <button
              className="binding-clear"
              disabled={!key}
              title={t("清除绑定", "Clear binding")}
              onClick={() => save(id, "")}
            >
              <X size={14} />
            </button>
          </div>
        );
      });
  }
  return (
    <div className="bindings">
      <header>
        <h3>{t("应用内", "In the app")}</h3>
        <button
          className="secondary"
          onClick={() => {
            edit("");
            warn("");
            update({ shortcuts: {} });
          }}
        >
          <RotateCcw size={14} />
          {t("恢复默认", "Reset all")}
        </button>
      </header>
      {group(false)}
      {desktop && (
        <>
          <Toggle
            label={t("全局快捷键", "Global shortcuts")}
            field="globalKeys"
          />
          {group(true)}
        </>
      )}
    </div>
  );
}
