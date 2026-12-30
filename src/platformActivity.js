import { useEffect, useRef } from "react";
import { api } from "./platform";
import { usesLocalNetease, localRequest } from "./netease";
import { sourceOf } from "./core.mjs";
import { invalidatePlatformLists } from "./cache";

export function usePlatformActivity({
  owner,
  verified,
  statuses,
  prefs,
  player,
  notify,
}) {
  const locks = useRef(new Map()),
    current = useRef();
  const enabled =
    verified &&
    owner !== "guest" &&
    prefs.platformSync !== false &&
    !prefs.guestMode;
  current.current = { owner, enabled, statuses };
  const send = (track, op, seconds = 0) => {
    const provider = sourceOf(track),
      isList = op === "save" || op === "unsave",
      played = op === "played";
    if (
      !enabled ||
      !["netease", "qishui", "kugou", "kugou-concept"].includes(provider)
    )
      return;
    if ((isList && provider !== "netease") || (played && provider === "qishui"))
      return;
    const local = provider === "netease" && usesLocalNetease();
    const account = statuses.find((x) => x.id === provider);
    if (!local && !(account?.authenticated ?? account?.connected)) return;
    const rid = String(
      isList
        ? track.id
        : track.rid ||
            track.hash ||
            String(track.id).replace(/^(ne|qs|kgc?)-/, ""),
    );
    const key = [owner, provider, isList, rid].join(":");
    const task = (locks.current.get(key) || Promise.resolve())
      .then(async () => {
        const state = current.current;
        if (!state.enabled || state.owner !== owner) return;
        const now = state.statuses.find((x) => x.id === provider);
        if (
          !local &&
          (!(now?.authenticated ?? now?.connected) || now?.uid !== account?.uid)
        )
          return;
        if (local && !usesLocalNetease()) return;
        const result = local
          ? (await localRequest({ action: op, id: rid, page: seconds })).data
          : await api("/v1/mobile/music/activity", {
              provider,
              op,
              rid,
              seconds,
              albumAudioId: track.albumAudioId,
              albumId: track.albumId,
              title: track.title,
            });
        if (current.current.owner !== owner || played) return;
        if (!result?.supported) notify("已保存在薄荷，原平台暂不支持此操作");
        else await invalidatePlatformLists(provider);
      })
      .catch(() => {
        if (!played && current.current.owner === owner)
          notify("已保存在薄荷，原平台未确认同步，请检查登录状态");
      })
      .finally(() => {
        if (locks.current.get(key) === task) locks.current.delete(key);
      });
    locks.current.set(key, task);
  };
  const sendRef = useRef(send);
  sendRef.current = send;
  const track = player.audibleTrack,
    audio = player.audio;
  useEffect(() => {
    if (
      !enabled ||
      !track ||
      !["netease", "kugou", "kugou-concept"].includes(sourceOf(track))
    )
      return;
    let last = performance.now(),
      seconds = 0,
      sent = false,
      position = audio.currentTime;
    const measure = () => {
      const now = performance.now(),
        dt = (now - last) / 1000,
        advance = audio.currentTime - position;
      last = now;
      position = audio.currentTime;
      if (
        audio.paused ||
        audio.seeking ||
        sent ||
        advance <= 0 ||
        advance > dt * 4 + 0.75
      )
        return;
      seconds += Math.min(
        dt,
        advance / Math.max(0.25, audio.playbackRate || 1),
      );
      if (seconds >= Math.min(30, Math.max(5, (track.duration || 100) * 0.4))) {
        sent = true;
        sendRef.current(track, "played", Math.floor(seconds));
      }
    };
    const interval = setInterval(measure, 1000);
    return () => clearInterval(interval);
  }, [track?.id, owner, audio, enabled]);
  return send;
}
