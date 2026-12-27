import { useState, useEffect } from "react";
import {
  RadioTower,
  ChevronRight,
  LibraryBig,
  Search,
  Globe2,
  Wand2,
} from "lucide-react";
import { useUI } from "./ui";
import { desktop } from "./platform";
import { OutputSettings } from "./OutputSettings";
import { Picker } from "./Picker";

export function Features({ launch }) {
  const { t } = useUI();
  const groups = [
    [
      t("音乐", "Music"),
      [
        [
          "library",
          LibraryBig,
          "管理与导入歌单",
          "Manage and import playlists",
        ],
        ["discover", Search, "歌手与专辑", "Artists and albums"],
        ["rooms", RadioTower, "一起听", "Listen together"],
      ],
    ],
    [
      t("工具", "Tools"),
      [
        ["ai", Wand2, "智能找歌", "Smart search"],
        ["browser", Globe2, "内置浏览器", "Browser"],
      ],
    ],
  ];
  return (
    <div className="settings features">
      <h1>{t("更多功能", "More features")}</h1>
      {groups.map(([heading, items]) => (
        <section key={heading}>
          <h2>{heading}</h2>
          <div className="feature-list">
            {items.map(([id, I, zh, en]) => (
              <button key={id} onClick={() => launch(id)}>
                <I size={20} />
                {t(zh, en)}
                <ChevronRight size={17} className="push" />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function AudioOptions({ audio, deadline, setDeadline, notify }) {
  const { t, prefs, update } = useUI();
  const [devices, setDevices] = useState([]),
    [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [deadline]);
  useEffect(() => {
    if (desktop || !audio.setSinkId || !navigator.mediaDevices) return;
    const scan = () =>
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) =>
          setDevices(
            list.filter(
              (d) =>
                d.kind === "audiooutput" &&
                d.deviceId &&
                d.deviceId !== "default",
            ),
          ),
        )
        .catch(() => {});
    scan();
    navigator.mediaDevices.addEventListener("devicechange", scan);
    return () =>
      navigator.mediaDevices.removeEventListener("devicechange", scan);
  }, [audio]);
  return (
    <>
      {desktop && <OutputSettings notify={notify} />}
      {[
        {
          label: t("播放速度", "Playback speed"),
          value: prefs.speed,
          onChange: (speed) => update({ speed }),
          options: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((n) => ({
            value: n,
            label: n + " ×",
          })),
        },
        ...(!desktop && audio.setSinkId
          ? [
              {
                label: t("输出设备", "Audio output"),
                value: prefs.output,
                onChange: async (output) => {
                  try {
                    await audio.setSinkId(output);
                    update({ output });
                  } catch (e) {
                    notify(e.message);
                  }
                },
                options: [
                  { value: "", label: t("系统默认", "System default") },
                  ...devices.map((d, i) => ({
                    value: d.deviceId,
                    label: d.label || t("设备 ", "Device ") + (i + 1),
                  })),
                ],
              },
            ]
          : []),
        {
          label: t("定时暂停", "Sleep timer"),
          value: deadline ? "active" : 0,
          onChange: (n) => {
            setNow(Date.now());
            setDeadline(n ? Date.now() + n * 60000 : 0);
          },
          options: [
            { value: 0, label: t("关闭", "Off") },
            ...(deadline
              ? [
                  {
                    value: "active",
                    label:
                      Math.max(1, Math.ceil((deadline - now) / 60000)) +
                      t(" 分钟后暂停", " min left"),
                    disabled: true,
                  },
                ]
              : []),
            ...[10, 15, 30, 45, 60, 90, 120].map((n) => ({
              value: n,
              label: n + t(" 分钟", " min"),
            })),
          ],
        },
      ].map((o) => (
        <div className="setting-line" key={o.label}>
          <span>{o.label}</span>
          <Picker {...o} className="option-picker push" />
        </div>
      ))}
    </>
  );
}
