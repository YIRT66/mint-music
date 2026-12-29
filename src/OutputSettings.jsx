import { useEffect, useState } from "react";
import { RefreshCw, AppWindow } from "lucide-react";
import { useUI } from "./ui";
import { Picker } from "./Picker";
import { chooseOutput, outputControl } from "./audioOutput";
export function OutputSettings({ notify }) {
  const { t, prefs, update } = useUI();
  const [info, status] = useState(null),
    [devices, setDevices] = useState([]),
    [busy, pending] = useState(false);
  const selected = prefs.nativeDevice || "";
  async function capture(show) {
    if (busy) return;
    pending(true);
    try {
      if (!info) await outputControl("start", selected);
      const result = await outputControl(show ? "show" : "hide");
      if (!result)
        throw Error(t("请先启动音频输出", "Start audio output first"));
      status({ ...result, visible: show });
      update({ captureWindow: show });
    } catch (e) {
      notify(e.message || String(e));
    } finally {
      pending(false);
    }
  }
  const scan = () =>
    outputControl("list")
      .then(setDevices)
      .catch((e) => notify(String(e)));
  useEffect(() => {
    let live = true;
    const check = () =>
      outputControl("status")
        .then((x) => {
          if (live) status(x);
        })
        .catch(() => {});
    check();
    scan();
    const timer = setInterval(check, 1500);
    navigator.mediaDevices?.addEventListener("devicechange", scan);
    return () => {
      live = false;
      clearInterval(timer);
      navigator.mediaDevices?.removeEventListener("devicechange", scan);
    };
  }, []);
  async function select(value) {
    if (busy) return;
    pending(true);
    try {
      const result = await chooseOutput(value);
      status(result);
      update({ nativeDevice: value });
      scan();
    } catch (e) {
      notify(String(e));
    } finally {
      pending(false);
    }
  }
  const options = [
    { value: "", label: t("跟随 Windows 分配", "Windows routing") },
    ...Array.from(new Set(devices)).map((name) => ({
      value: name,
      label: name,
    })),
  ];
  if (selected && !devices.includes(selected))
    options.push({
      value: selected,
      label: selected + t("（离线）", " (offline)"),
      disabled: true,
    });
  return (
    <div className="audio-process">
      <div className="setting-line">
        <span>{t("输出设备", "Audio output")}</span>
        <Picker
          label={t("输出设备", "Audio output")}
          className="option-picker push"
          value={selected}
          options={options}
          onChange={select}
        />
      </div>
      <div className="process-info">
        <div>
          <strong>
            <i className={info ? "alive" : ""} />
            MintAudio.exe
          </strong>
          {info ? (
            <span>
              PID {info.pid} · {info.rate / 1000} kHz · {info.device}
            </span>
          ) : (
            <span>
              {t(
                "播放时自动启动，可单独绑定虚拟声卡",
                "Starts with playback. Route it separately in Windows.",
              )}
            </span>
          )}
        </div>
        <button disabled={busy} onClick={() => select(selected)}>
          <RefreshCw size={15} className={busy ? "loading" : ""} />
          {info ? t("重新连接", "Reconnect") : t("启动输出", "Start output")}
        </button>
      </div>
      <div className="setting-line capture-setting">
        <span>{t("伴奏与应用捕获", "App audio capture")}</span>
        <div className="push">
          <button
            role="switch"
            className="capture-switch"
            aria-label={t("显示捕获窗口", "Show capture window")}
            aria-checked={info?.visible ?? prefs.captureWindow}
            disabled={busy}
            onClick={() => capture(!(info?.visible ?? prefs.captureWindow))}
          >
            <AppWindow size={16} />
            {(info?.visible ?? prefs.captureWindow)
              ? t("隐藏窗口", "Hide window")
              : t("显示捕获窗口", "Show capture window")}
          </button>
        </div>
      </div>
    </div>
  );
}
