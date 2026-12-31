import { AudioLines, LoaderCircle } from "lucide-react";
import { Picker } from "./Picker";
import { useUI } from "./ui";
import { qualityOptions, requestedQuality } from "./entitlements.mjs";
import { sourceOf } from "./core.mjs";

function qualityLabel(value, track, t) {
  if (!value) return;
  const item = qualityOptions(track).find((o) => o.value === String(value));
  if (item) return item.label;
  const names = {
    flac: "FLAC",
    standard: t("标准", "Standard"),
    high: t("高品质", "High"),
    lossless: t("无损", "Lossless"),
    hires: "Hi-Res",
    999000: t("无损", "Lossless"),
  };
  return names[value] || qualityOptions({ qualities: [value] })[0]?.label;
}

export function PlaybackQuality({ player }) {
  const { prefs, update, t } = useUI();
  const active = player.audibleTrack;
  const track = active || player.current;
  const source = sourceOf(track);
  const individual = Object.values(prefs.musicQuality || {}).some(
    (v) => v && v !== "auto",
  );
  const options = [
    {
      value: "auto",
      label: t("自动", "Auto"),
      shortLabel: t("音质", "Quality"),
      detail: individual
        ? t("沿用各音源的单独设置", "Use per-source preferences")
        : t("由播放平台选择", "Let the platform choose"),
    },
    {
      value: "standard",
      label: t("标准", "Standard"),
      shortLabel: t("标准", "SD"),
      detail: t("优先节省流量", "Lower data usage"),
    },
    {
      value: "high",
      label: t("高品质", "High quality"),
      shortLabel: "HQ",
      detail: t(
        "优先选择 320 kbps 或相近档位",
        "Prefer 320 kbps or equivalent",
      ),
    },
    {
      value: "lossless",
      label: t("无损", "Lossless"),
      shortLabel: "SQ",
      detail: t("优先选择无损音频", "Prefer lossless audio"),
    },
    {
      value: "best",
      label: t("最高可用", "Best available"),
      shortLabel: t("最高", "Max"),
      detail: t("包含平台支持的 Hi-Res", "Includes Hi-Res when available"),
    },
  ];
  const selected =
    options.find((o) => o.value === prefs.globalQuality) || options[0];
  const label = t("全局音质", "Playback quality");
  let status = t(
    "应用于在线音乐，按曲目和账号权限匹配。",
    "Online music only. Availability depends on the track and account.",
  );
  if (track?.id) {
    const reported = qualityLabel(active?.streamQuality, track, t);
    const request = qualityLabel(
      active ? player.requestedQuality : requestedQuality(track, prefs),
      track,
      t,
    );
    if (active?.localPlayback)
      status = t(
        "正在播放 · 已导入的本地原件",
        "Playing · Imported local file",
      );
    else if (active?.cacheHit)
      status = t("正在播放 · 本机缓存", "Playing · Local cache");
    else if (source === "local")
      status = t(
        "本地音乐保留原文件音质",
        "Local files keep their original quality",
      );
    else if (source === "bilibili")
      status = t(
        "哔哩哔哩使用独立音轨",
        "Bilibili uses a separate audio stream",
      );
    else if (player.qualityChanging)
      status = t("正在切换音质…", "Switching quality…");
    else if (reported)
      status = t("平台返回 · ", "Platform reports · ") + reported;
    else if (request)
      status =
        (active
          ? t("本曲请求 · ", "Requested · ")
          : t("本曲偏好 · ", "Preferred · ")) + request;
    else status = t("本曲使用平台默认音质", "Platform default for this track");
    if (active?.localResolved && !player.qualityChanging)
      status =
        t("本机解析 · ", "Resolved locally · ") +
        (reported || request || t("平台默认", "Platform default"));
  }
  return (
    <Picker
      className={
        "playback-quality" + (player.qualityChanging ? " is-changing" : "")
      }
      label={label}
      title={label + " · " + selected.label + "\n" + status}
      value={selected.value}
      options={options}
      onChange={(value) => update({ globalQuality: value })}
      menuClassName="quality-menu"
      heading={
        <>
          {player.qualityChanging ? (
            <LoaderCircle className="loading" size={17} />
          ) : (
            <AudioLines size={17} />
          )}
          {label}
        </>
      }
      hint={status}
      menuWidth={266}
    />
  );
}
