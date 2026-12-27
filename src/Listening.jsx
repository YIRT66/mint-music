import { useEffect, useRef, useState } from "react";
import { useUI, Art } from "./ui";
import { createPortal } from "react-dom";
import { playOutput, detachOutput } from "./audioOutput";
import { api } from "./platform";
import { Policy } from "./Account";
import { sourceOf } from "./core.mjs";
import { Copy, RadioTower } from "lucide-react";

export function Listening({
  player,
  close,
  container,
  notify,
  source,
  changeSource,
  owner,
}) {
  const { t } = useUI();
  const [room, setRoom] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [code, setCode] = useState(""),
    [policy, setPolicy] = useState(false),
    [rights, setRights] = useState(false);
  const ref = useRef(player),
    current = useRef(room),
    generation = useRef(0),
    remote = useRef(null);
  ref.current = player;
  current.current = room;
  const local = sourceOf(player.current) === "local";
  const endpoint = (id) => "/v1/rooms/" + id;
  async function leave() {
    const old = current.current;
    generation.current++;
    current.current = null;
    setRoom(null);
    setCode("");
    setRights(false);
    setError("");
    if (old) await api(endpoint(old.code), undefined, "DELETE").catch(() => {});
  }
  useEffect(() => {
    return () => {
      generation.current++;
      if (current.current)
        api(endpoint(current.current.code), undefined, "DELETE").catch(
          () => {},
        );
    };
  }, []);
  async function start(join) {
    if (!join && sourceOf(player.current) === "bilibili") {
      setError(
        t(
          "哔哩哔哩内容仅支持个人播放",
          "Bilibili media is for individual playback only",
        ),
      );
      return;
    }
    const version = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const status = await api("/v1/legal/status?scope=complement");
      if (!status.accepted) {
        setPolicy(true);
        return;
      }
      const result = join
        ? await api(endpoint(code.trim().toUpperCase()) + "/join", {})
        : await api(
            "/v1/rooms",
            local
              ? { mode: "audio", rightsConfirmed: rights }
              : {
                  mode: "platform",
                  track: player.current,
                  playing: player.playing,
                  position: player.audio.currentTime,
                },
          );
      if (version !== generation.current) {
        api(endpoint(result.code), undefined, "DELETE").catch(() => {});
        return;
      }
      if (result.role === "guest") {
        player.audio.pause();
        if (result.mode === "platform" && source !== sourceOf(result.track))
          changeSource(sourceOf(result.track));
      }
      setRoom({ ...result, localId: player.current.id });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!room) return;
    let live = true,
      timer,
      cursor = 0,
      published = room.track?.id,
      remoteId = "",
      connection = "",
      pc = null,
      queued = [],
      lastSignal = "",
      lastPosition = 0;
    const host = room.role === "host",
      audioMode = room.mode === "audio",
      url = endpoint(room.code);
    const signal = (type, data) => api(url + "/signal", { type, data });
    function reset() {
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.close();
        pc = null;
      }
      if (remote.current) {
        remote.current.pause();
        detachOutput(remote.current);
        remote.current.srcObject = null;
        remote.current = null;
      }
      queued = [];
    }
    async function peerFor(value) {
      reset();
      if (!value.joined) return;
      const peer = (pc = new RTCPeerConnection({
        iceServers: value.iceServers || [],
      }));
      peer.onicecandidate = (e) => {
        if (e.candidate && live)
          signal("candidate", e.candidate.toJSON()).catch(() => {});
      };
      peer.ontrack = (e) => {
        const audio = (remote.current = new Audio());
        audio.srcObject = e.streams[0] || new MediaStream([e.track]);
        audio.volume = ref.current.audio.volume;
        playOutput(audio).catch(() =>
          setError(
            t("点击播放以收听房间音频", "Press play to hear room audio"),
          ),
        );
      };
      if (host) {
        const stream = ref.current.audio.captureStream();
        const tracks = stream.getAudioTracks();
        if (!tracks.length)
          throw Error(
            t("请先播放要分享的本地歌曲", "Start the local song first"),
          );
        for (const track of tracks) peer.addTrack(track, stream);
        await peer.setLocalDescription(await peer.createOffer());
        await signal("offer", peer.localDescription.toJSON());
      }
    }
    async function receive(value) {
      if (host && ref.current.current.id !== room.localId) {
        await leave();
        notify(
          t(
            "切歌后已结束本地分享",
            "Local sharing ended when the track changed",
          ),
        );
        return;
      }
      if (connection !== value.connectionId || value.joined !== !!pc) {
        connection = value.connectionId;
        await peerFor(value);
      }
      if (!pc) return;
      if (remote.current) remote.current.volume = ref.current.audio.volume;
      for (const event of value.events || []) {
        if (event.type === "candidate") {
          if (pc.remoteDescription) await pc.addIceCandidate(event.data);
          else queued.push(event.data);
        }
        if (event.type === "offer" || event.type === "answer") {
          await pc.setRemoteDescription(event.data);
          for (const candidate of queued) await pc.addIceCandidate(candidate);
          queued = [];
          if (event.type === "offer") {
            await pc.setLocalDescription(await pc.createAnswer());
            await signal("answer", pc.localDescription.toJSON());
          }
        }
      }
    }
    async function tick() {
      if (!live) return;
      try {
        const v = await api(url + "/events?after=" + cursor);
        if (!live) return;
        cursor = v.cursor || cursor;
        setRoom((old) => (old ? { ...old, ...v } : null));
        const p = ref.current;
        if (audioMode) await receive(v);
        else if (host) {
          if (["local", "bilibili"].includes(sourceOf(p.current))) {
            await leave();
            return;
          }
          const change = published !== p.current.id;
          const stamp = p.current.id + ":" + p.playing;
          if (
            change ||
            stamp !== lastSignal ||
            Math.abs(p.audio.currentTime - lastPosition) > 2.5
          ) {
            await signal(change ? "track" : "playback", {
              playing: p.playing,
              position: p.audio.currentTime,
              ...(change ? { track: p.current } : { trackId: p.current.id }),
            });
            lastSignal = stamp;
            published = p.current.id;
          }
          lastPosition = p.audio.currentTime;
        } else if (v.track && v.playback) {
          if (remoteId !== v.track.id) {
            remoteId = v.track.id;
            if (
              sourceOf(v.track) !== sourceOf(p.current) &&
              sourceOf(v.track) !== source
            ) {
              changeSource(sourceOf(v.track));
              await new Promise((r) => setTimeout(r, 180));
            }
            if (!live) return;
            await ref.current.play(v.track, [v.track]);
          }
          if (!live) return;
          const audio = p.audio;
          const position =
            v.playback.position +
            (v.playback.playing
              ? Math.max(0, v.serverTime - v.playback.at) / 1000
              : 0);
          if (
            Number.isFinite(audio.duration) &&
            Math.abs(audio.currentTime - position) > 1.3
          )
            audio.currentTime = Math.min(position, audio.duration);
          if (!v.playback.playing) audio.pause();
          else if (audio.paused && audio.src) await audio.play();
        }
        if (live) setError("");
      } catch (e) {
        if (!live) return;
        if ([401, 403, 404].includes(e.status)) {
          setRoom(null);
          notify(e.message);
          return;
        }
        setError(e.message);
      } finally {
        if (live) timer = setTimeout(tick, audioMode ? 1300 : 1100);
      }
    }
    tick();
    return () => {
      live = false;
      clearTimeout(timer);
      reset();
    };
  }, [room?.code]);
  if (!container)
    return room ? (
      <button className="room-badge" onClick={() => close(true)}>
        <RadioTower size={16} />
        {t("一起听", "Listening")} · {room.memberCount}
      </button>
    ) : null;
  return createPortal(
    <div className="settings listening">
      <h1>{t("一起听", "Listen together")}</h1>
      <div className="listening-layout">
        <div className="room-song">
          <Art track={player.current} />
          <h2>{player.current.title}</h2>
          <p className="muted">{player.current.artist}</p>
        </div>
        <div className="auth">
          {room ? (
            <>
              <button
                className="secondary"
                onClick={() =>
                  navigator.clipboard
                    .writeText(room.code)
                    .then(() => notify(t("房间码已复制", "Room code copied")))
                    .catch(() => setError(room.code))
                }
              >
                {room.code}
                <Copy size={15} />
              </button>
              <p>
                {room.mode === "audio"
                  ? t("本地音频分享", "Local audio")
                  : room.track?.title}{" "}
                · {room.memberCount}
                {t(" 人在听", " listeners")}
              </p>
              {room.members?.map((v) => (
                <span key={v.id}>
                  {v.name}
                  {v.role === "host" ? t(" · 房主", " · Host") : ""}
                </span>
              ))}
              {remote.current?.paused && (
                <button
                  className="secondary"
                  onClick={() => remote.current.play()}
                >
                  {t("播放房间音频", "Play room audio")}
                </button>
              )}
              <button className="primary" onClick={leave}>
                {room.role === "host"
                  ? t("结束房间", "End room")
                  : t("离开房间", "Leave room")}
              </button>
            </>
          ) : (
            <>
              <form
                className="auth"
                onSubmit={(e) => {
                  e.preventDefault();
                  start(true);
                }}
              >
                <input
                  placeholder={t("输入 12 位房间码", "12-character room code")}
                  aria-label={t("房间码", "Room code")}
                  value={code}
                  onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
                  maxLength={12}
                />
                <button
                  className="primary"
                  disabled={busy || !/^[0-9A-F]{12}$/.test(code)}
                >
                  {t("加入房间", "Join room")}
                </button>
              </form>

              {local && (
                <label>
                  <input
                    type="checkbox"
                    checked={rights}
                    onChange={(e) => setRights(e.target.checked)}
                  />{" "}
                  {t(
                    "我有权分享这首本地歌曲的音频",
                    "I have permission to share this audio",
                  )}
                </label>
              )}
              <button
                className="secondary"
                disabled={busy || !player.playing || (local && !rights)}
                onClick={() => start(false)}
              >
                {player.playing
                  ? t("创建房间", "Create room")
                  : t(
                      "先播放一首歌曲即可创建房间",
                      "Start playback to create a room",
                    )}
              </button>
            </>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
      </div>
      {policy && (
        <Policy
          scope="complement"
          close={() => setPolicy(false)}
          accept={async (proof) => {
            await api("/v1/legal/accept", proof);
            setPolicy(false);
          }}
        />
      )}
    </div>,
    container,
  );
}
