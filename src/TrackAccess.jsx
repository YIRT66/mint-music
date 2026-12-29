import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useUI, Toggle, SourceIcon } from "./ui";
import { sourceOf, sources } from "./core.mjs";
import { Picker } from "./Picker";
import {
  membership,
  memberIds,
  isVip,
  qualityOptions,
} from "./entitlements.mjs";
export function TrackAccess({ track, statuses = [] }) {
  const { prefs, update, t, sourceLabel } = useUI();
  const options = qualityOptions(track),
    vip = isVip(track);
  if (!options.length && !vip) return null;
  const id = sourceOf(track);
  const members = memberIds(statuses).sort(
    (a, b) => Number(b === id) - Number(a === id),
  );
  const unknown = statuses.some((row) => membership(row) === "unknown");
  const text = members.map(sourceLabel).join(" · ");
  const detail = text
    ? t("已开通会员 · ", "Memberships · ") + text
    : unknown
      ? t("平台未返回会员状态", "Status unavailable")
      : t("未检测到已关联的会员", "No linked membership");
  const selection = prefs.musicQuality?.[id];
  return (
    <>
      {vip && (
        <span
          className="vip-badge"
          data-state={members.length ? "yes" : unknown ? "unknown" : "no"}
          title={detail}
          aria-label={"VIP · " + detail}
        >
          <b>VIP</b>
          <span>
            {members.length
              ? sourceLabel(members[0]) +
                (members.length > 1 ? " +" + (members.length - 1) : "")
              : unknown
                ? "?"
                : "×"}
          </span>
        </span>
      )}
      {!!options.length && (
        <Picker
          className="track-quality"
          label={t("播放音质", "Audio quality") + " · " + track.title}
          options={[{ value: "auto", label: t("自动", "Auto") }, ...options]}
          value={
            options.some((x) => x.value === selection) ? selection : "auto"
          }
          onChange={(value) =>
            update({ musicQuality: { ...prefs.musicQuality, [id]: value } })
          }
        />
      )}
    </>
  );
}
export function MembershipSettings({ statuses = [], refresh }) {
  const [busy, setBusy] = useState(false);
  const { t, sourceLabel, prefs, update } = useUI();
  const names = {
    yes: t("已开通", "Member"),
    no: t("未开通", "Not a member"),
    offline: t("未关联", "Not linked"),
    unknown: t("状态未知", "Unknown"),
  };
  return (
    <>
      <Toggle
        field="memberRouting"
        label={t(
          "会员歌曲优先使用已开通的平台",
          "Prefer linked memberships for VIP songs",
        )}
      />
      <div className="nav-edit-head">
        <strong>{t("平台会员与音质", "Memberships and quality")}</strong>
        {refresh && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await refresh();
              } finally {
                setBusy(false);
              }
            }}
          >
            <RefreshCw size={14} className={busy ? "loading" : ""} />
            {t("刷新会员状态", "Refresh memberships")}
          </button>
        )}
      </div>
      <div className="membership-list">
        {Object.keys(sources)
          .filter((id) => id !== "local")
          .map((id) => {
            const row = statuses.find((x) => x.id === id),
              state = membership(row),
              value = prefs.musicQuality?.[id];
            return (
              <div className="member-row" key={id}>
                <SourceIcon id={id} />
                <strong>{sourceLabel(id)}</strong>
                {value && value !== "auto" && (
                  <button
                    className="link"
                    onClick={() =>
                      update({
                        musicQuality: { ...prefs.musicQuality, [id]: "auto" },
                      })
                    }
                  >
                    {t("恢复自动", "Reset quality")}
                  </button>
                )}
                <span data-state={state}>
                  <i />
                  {names[state]}
                </span>
              </div>
            );
          })}
      </div>
      <p className="membership-note">
        {t(
          "音质选择在下次播放时生效。跨平台播放会核对歌曲、歌手、时长和授权。",
          "Quality changes apply on the next play. Matching checks the title, artist, duration and playback rights.",
        )}
      </p>
    </>
  );
}
