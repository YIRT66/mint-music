import { useState, useMemo, useEffect } from "react";
import {
  Play,
  Pause,
  Heart,
  SkipForward,
  RefreshCw,
  LoaderCircle,
  SkipBack,
} from "lucide-react";
import { Art, Icon, useUI, SourceIcon } from "./ui";
import { Shuffle } from "lucide-react";
import "./randomRadio.css";
import { sourceOf } from "./core.mjs";

export function RadioPage({
  tracks,
  player: p,
  db,
  like,
  refresh,
  loading,
  failure,
  connect,
  ready,
  renderTracks,
  openRandom,
  importLocal,
}) {
  const { t, prefs, sourceLabel } = useUI();
  const [selected, select] = useState(0);
  useEffect(() => select(0), [tracks[0]?.id]);
  const onAir =
    p.radio &&
    sourceOf(p.current) === prefs.source &&
    tracks.some((x) => x.id === p.current.id);
  const track = onAir ? p.current : tracks[selected] || tracks[0];
  const rest = useMemo(() => {
    if (!track) return [];
    const pos = tracks.findIndex((x) => x.id === track.id);
    return [...tracks.slice(pos + 1), ...tracks.slice(0, pos)];
  }, [track, tracks]);
  const liked = db.liked.includes(track?.id);
  function skip(delta) {
    if (onAir) p.skip(delta);
    else if (tracks.length) {
      const next = (selected + delta + tracks.length) % tracks.length;
      select(next);
      p.play(tracks[next], tracks, true);
    }
  }
  return (
    <section className="radio-page">
      <div className="radio-header">
        <h1>{t("私人漫游", "Personal radio")}</h1>
        <span className="radio-count">
          {tracks.length}
          {t(" 首", " tracks")}
        </span>
        <button
          className="primary"
          disabled={!ready || !tracks.length}
          onClick={openRandom}
        >
          <Shuffle size={16} />
          {t("随机漫游", "Shuffle radio")}
        </button>
        <button
          className="secondary"
          disabled={loading}
          onClick={ready ? refresh : connect}
        >
          <RefreshCw size={16} className={loading ? "loading" : ""} />
          {t("换一批", "Refresh")}
        </button>
      </div>
      {track && ready ? (
        <>
          <div className="station">
            <Art track={track} className="station-blur" />
            <div key={track.id} className="station-art">
              <Art track={track} />
            </div>
            <div className="station-info">
              <div className="station-source">
                <SourceIcon id={prefs.source} />
                {sourceLabel(prefs.source)}
              </div>
              <div className="station-title" key={track.id}>
                <h2>{track.title}</h2>
                <p>{track.artist || t("未知歌手", "Unknown artist")}</p>
              </div>
              <div className="controls">
                <Icon
                  label={t("漫游上一首", "Previous radio track")}
                  onClick={() => skip(-1)}
                >
                  <SkipBack />
                </Icon>
                <button
                  className="play"
                  aria-label={t("播放或暂停漫游", "Toggle radio")}
                  onClick={() =>
                    onAir ? p.toggle() : p.play(track, tracks, true)
                  }
                >
                  {onAir && p.busy ? (
                    <LoaderCircle className="loading" />
                  ) : onAir && p.playing ? (
                    <Pause />
                  ) : (
                    <Play />
                  )}
                </button>
                <Icon
                  label={t("漫游下一首", "Next radio track")}
                  onClick={() => skip(1)}
                >
                  <SkipForward />
                </Icon>
                <Icon
                  label={liked ? t("取消喜欢", "Unlike") : t("喜欢", "Like")}
                  className={"station-like " + (liked ? "love" : "")}
                  onClick={() => like(track)}
                >
                  <Heart />
                </Icon>
              </div>
            </div>
          </div>
          {!!rest.length && (
            <>
              <div className="section-title">
                <h2>{t("接下来听", "Up next")}</h2>
              </div>
              {renderTracks(rest, true, tracks)}
            </>
          )}
        </>
      ) : (
        <div className="empty">
          {!ready ? (
            <button className="primary" onClick={connect}>
              {t("登录并连接音源", "Sign in and connect")}
            </button>
          ) : loading ? (
            <LoaderCircle className="loading" />
          ) : importLocal ? (
            <button className="primary" onClick={importLocal}>
              {t("导入本地音乐", "Import music")}
            </button>
          ) : (
            failure || t("暂时没有可用的歌曲", "No tracks available")
          )}
        </div>
      )}
    </section>
  );
}
