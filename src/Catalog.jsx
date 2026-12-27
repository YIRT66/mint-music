import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Play,
  ChevronRight,
  Disc3,
  Heart,
  UserRound,
  LoaderCircle,
} from "lucide-react";
import { Art, useUI } from "./ui";
import { Albums } from "./Library";
import { cached, searchPage } from "./cache";
import { desktop } from "./platform";
import { sourceOf, clean, unique, load, save } from "./core.mjs";

function publicData(provider, id, kind, page = 1) {
  if (!desktop || !id || !["bodian", "netease"].includes(provider))
    return Promise.resolve(null);
  return cached(
    ["catalog", provider, kind, id, page].join(":"),
    () => invoke("catalog", { provider, kind, id: String(id), page }),
    86400000,
  ).catch(() => null);
}
function normalize(row, provider) {
  const record = row.al || row.album || {},
    artists = row.ar || row.artists || [],
    ne = provider === "netease";
  return {
    id: (ne ? "ne-" : "bd-") + row.id,
    provider,
    source: ne ? "网易云音乐" : "波点",
    rid: row.id,
    title: row.name || row.songName,
    artist:
      row.artist || row.artistName || artists.map((x) => x.name).join(" & "),
    artistId: row.artistId || artists[0]?.id,
    artistPic: row.artistPic || artists[0]?.pic,
    album: typeof record === "string" ? record : record.name || "",
    albumId: row.albumId || record.id,
    cover: row.albumPic || record.picUrl || row.pic || "",
    duration: ne
      ? Math.round((row.dt || row.duration || 0) / 1000)
      : +row.duration || 0,
    vip: ne ? row.fee === 1 : row.payInfo?.feeType?.vip === "1",
    freeSign: row.freeSign || row.fsig || "",
  };
}
const items = (d) =>
  d?.list ||
  d?.musicList ||
  d?.resultList ||
  d?.hotSongs ||
  d?.songs ||
  d?.album?.songs ||
  [];
const asSongs = (d, provider) =>
  items(d)
    .filter((t) => t.id)
    .map((t) => normalize(t, provider));
const sameArtist = (t, artist) =>
  !!artist &&
  (clean(t.artist) === clean(artist) ||
    String(t.artist || "")
      .split(/\s*[&,、，/;]\s*/)
      .some((v) => clean(v) === clean(artist)));
const albumOf = (t) => ({
  name: t.album,
  artist: t.artist,
  provider: sourceOf(t),
  albumId: t.albumId,
  cover: t.cover,
  track: t,
});
export function groupByArtist(rows) {
  const artists = new Map();
  for (const row of rows) {
    if (!row.artist) continue;
    const key = clean(row.artist);
    if (!artists.has(key)) artists.set(key, row);
  }
  return [...artists.values()];
}
export function groupByAlbum(rows) {
  const albums = new Map();
  for (const row of rows) {
    if (!row.album) continue;
    const key = clean(row.album) + "-" + clean(row.artist);
    if (!albums.has(key)) albums.set(key, { ...albumOf(row), music: [] });
    albums.get(key).music.push(row);
  }
  return [...albums.values()];
}
const artistImage = (t) => ({
  ...t,
  cover: t.artistPic || t.artists?.[0]?.pic || t.cover,
});
export function ArtistGrid({ rows, open }) {
  return (
    <div className="artist-grid">
      {groupByArtist(rows).map((row) => (
        <button key={row.id} onClick={() => open(row)}>
          <Art track={artistImage(row)} />
          <strong>{row.artist}</strong>
        </button>
      ))}
    </div>
  );
}
export function ArtistMatch({ term, rows, open }) {
  const { t } = useUI();
  const row = rows.find((x) => clean(x.artist) === clean(term));
  if (!row) return null;
  return (
    <button className="artist-match" onClick={() => open(row)}>
      <Art track={artistImage(row)} />
      <div>
        <strong>{row.artist}</strong>
        <small>{t("歌手", "Artist")}</small>
      </div>
      <ChevronRight className="push" size={20} />
    </button>
  );
}
export function ArtistPage({
  track,
  tracks,
  renderTracks,
  player,
  openAlbum,
  owner,
}) {
  const { t } = useUI(),
    provider = sourceOf(track),
    name = track.artist;
  const [data, setData] = useState({}),
    [tab, setTab] = useState("songs"),
    [full, setFull] = useState(false),
    [busy, setBusy] = useState(true),
    [page, setPage] = useState(1);
  const id = track.artistId || track.artists?.[0]?.id;
  const storage = "artists." + owner + "." + provider;
  const [following, setFollowing] = useState(() =>
    load(storage, []).some((x) => x.artist === name),
  );
  const local = useMemo(
    () => unique([track, ...tracks.filter((t) => sameArtist(t, name))]),
    [tracks, track, name],
  );
  useEffect(() => {
    let valid = true;
    const apply = (patch) => {
      if (valid) setData((d) => ({ ...d, ...patch }));
    };
    if (provider === "local") {
      setBusy(false);
      return;
    }
    const metrics = publicData(provider, id, "artist").then(async (d) => {
      const info = d?.artist || d?.info || d || {};
      if (d) apply({ info, hot: asSongs(d, provider) });
      if (
        !desktop ||
        !valid ||
        track.artistDesc ||
        info.desc ||
        info.briefDesc ||
        info.intro ||
        info.description
      )
        return;
      const matched = await cached(
        "bio:" + name,
        () => invoke("biography", { name }),
        86400000,
      ).catch(() => null);
      if (matched && valid)
        apply({
          info: { ...matched, ...info, briefDesc: matched.briefDesc },
          credit: true,
        });
    });
    const albums = publicData(provider, id, "albums").then((d) => {
      if (d)
        apply({
          albums: (
            d.hotAlbums ||
            d.resultList ||
            d.list ||
            d.albumList ||
            []
          ).map((x) => ({
            name: x.name || x.albumName,
            artist: name,
            albumId: x.id || x.albumId,
            cover: x.pic || x.picUrl || x.albumPic,
            provider,
            track,
          })),
        });
    });
    const songs = publicData(provider, id, "songs").then((d) => {
      if (d)
        apply({
          catalog: asSongs(d, provider),
          total: d.total || d.totalSize || 0,
        });
    });
    const related = searchPage(provider, name).then((d) =>
      apply({ related: (d.music || []).filter((x) => sameArtist(x, name)) }),
    );
    Promise.allSettled([metrics, albums, songs, related]).then(() => {
      if (valid) setBusy(false);
    });
    return () => {
      valid = false;
    };
  }, [track, provider, id, name]);
  const songs = unique([
    ...(data.catalog || []),
    ...(data.hot || []),
    ...(data.related || []),
    ...local,
  ]);
  const albums = data.albums?.length ? data.albums : groupByAlbum(songs);
  const info = data.info || {};
  const bio = [
    info.desc,
    info.description,
    info.briefDesc,
    info.intro,
    info.introduction,
    info.profile,
    info.artistDesc,
    info.artistInfo,
    track.artistDesc,
    track.artistBio,
    track.artists?.[0]?.desc,
  ]
    .find((x) => typeof x === "string" && x.trim())
    ?.replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .trim();
  const cover =
    track.artistPic ||
    info.pic ||
    info.picUrl ||
    info.img ||
    info.artistPic ||
    track.cover;
  function follow() {
    const list = load(storage, []).filter((x) => x.artist !== name);
    if (!following)
      list.unshift({
        artist: name,
        artistId: id,
        artistPic: cover,
        id: track.id,
        provider,
        title: track.title,
        source: track.source,
        album: track.album,
        rid: track.rid,
        mid: track.mid,
        cover: track.cover,
      });
    save(storage, list.slice(0, 300));
    setFollowing(!following);
  }
  return (
    <div className="artist-page">
      <div className="artist-heading">
        <Art track={{ cover, name }} />
        <div>
          <div className="artist-type">
            <UserRound size={15} />
            {t("歌手", "Artist")}
          </div>
          <h1>{name}</h1>
          <div className="artist-stats">
            {Math.max(
              data.total || 0,
              info.musicCnt || info.musicSize || 0,
              songs.length,
            )}
            {t(" 首歌曲", " tracks")} ·{" "}
            {info.albumCnt || info.albumSize || albums.length}
            {t(" 张专辑", " albums")}
          </div>
          <div className="actions-line">
            <button
              className="primary"
              onClick={() => player.play(songs[0], songs)}
            >
              <Play size={15} fill="currentColor" />
              {t("播放全部", "Play all")}
            </button>
            <button
              className="secondary"
              aria-pressed={following}
              onClick={follow}
            >
              <Heart size={16} fill={following ? "currentColor" : "none"} />
              {following ? t("已关注", "Following") : t("关注", "Follow")}
            </button>
          </div>
        </div>
      </div>
      {tab !== "bio" && bio && (
        <button
          className={"artist-bio " + (full ? "expanded" : "")}
          onClick={() => setFull(!full)}
        >
          <span>{bio}</span>
          {bio.length > 90 && (
            <strong>{full ? t("收起", "Less") : t("展开", "More")}</strong>
          )}
        </button>
      )}
      <div className="tabs">
        {[
          ["songs", t("热门歌曲", "Top songs")],
          ["albums", t("专辑", "Albums")],
          ["bio", t("歌手简介", "Biography")],
        ].map(([k, label]) => (
          <button aria-pressed={tab === k} onClick={() => setTab(k)} key={k}>
            {label}
          </button>
        ))}
        {busy && <LoaderCircle className="loading" size={16} />}
      </div>
      {tab === "songs" ? (
        <>
          {renderTracks(songs)}
          {data.total > page * 50 && (
            <button
              className="secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const d = await publicData(provider, id, "songs", page + 1);
                if (d) {
                  setPage(page + 1);
                  setData((old) => ({
                    ...old,
                    catalog: unique([
                      ...(old.catalog || []),
                      ...asSongs(d, provider),
                    ]),
                  }));
                }
                setBusy(false);
              }}
            >
              {t("更多歌曲", "More tracks")}
            </button>
          )}
        </>
      ) : tab === "albums" ? (
        albums.length ? (
          <Albums items={albums} open={openAlbum} />
        ) : (
          <p className="muted">{t("暂无专辑资料", "No albums available")}</p>
        )
      ) : (
        <section className="biography">
          <h2>{info.name || name}</h2>
          {bio && data.credit && (
            <small>
              {t("简介来自网易云音乐", "Biography from NetEase Music")}
            </small>
          )}
          <p>
            {bio ||
              (busy
                ? t("正在读取简介…", "Loading biography…")
                : t(
                    "该音源暂未提供文字简介。",
                    "A biography is unavailable from this source.",
                  ))}
          </p>
          {[
            [
              t("别名", "Also known as"),
              (Array.isArray(info.alias)
                ? info.alias.join("、")
                : info.alias) ||
                info.aliasName ||
                info.englishName ||
                info.trans,
            ],
            [t("地区", "Region"), info.country || info.area],
            [t("风格", "Genres"), track.genre],
            [
              t("代表作", "Popular tracks"),
              songs
                .slice(0, 5)
                .map((s) => s.title)
                .join("、"),
            ],
          ].map(([label, value]) =>
            value && typeof value !== "object" ? (
              <div className="setting-line" key={label}>
                <strong>{label}</strong>
                <span>{value}</span>
              </div>
            ) : null,
          )}
        </section>
      )}
    </div>
  );
}
export function AlbumPage({ item, tracks, renderTracks, player, openArtist }) {
  const { t } = useUI();
  const [extra, setExtra] = useState([]),
    [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    async function load() {
      const d = await publicData(item.provider, item.albumId, "album");
      let rows = asSongs(d, item.provider);
      if (!rows.length && item.provider !== "local") {
        const result = await searchPage(item.provider, item.name);
        rows = (result.music || []).filter(
          (x) =>
            clean(x.album) === clean(item.name) && sameArtist(x, item.artist),
        );
      }
      if (active) setExtra(rows);
    }
    load()
      .catch(() => {})
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [item]);
  const rows = unique([
    ...extra,
    ...(item.music || []),
    ...tracks.filter(
      (x) => x.album === item.name && sameArtist(x, item.artist),
    ),
  ]);
  return (
    <>
      <div className="collection">
        <Art track={item} />
        <div>
          <h1>{item.name}</h1>
          <button
            className="album-artist"
            onClick={() => openArtist(item.track || rows[0])}
          >
            {item.artist}
            <ChevronRight size={15} />
          </button>
          <div className="actions-line">
            <button
              className="primary"
              disabled={!rows.length}
              onClick={() => player.play(rows[0], rows)}
            >
              <Play size={16} fill="currentColor" />
              {t("播放全部", "Play all")}
            </button>
          </div>
        </div>
      </div>
      {rows.length ? (
        renderTracks(rows)
      ) : (
        <div className="empty">
          {busy ? (
            <LoaderCircle className="loading" />
          ) : (
            t("暂无可播放曲目", "No tracks available")
          )}
        </div>
      )}
    </>
  );
}
export function Browse({ tracks, owner, openArtist, openAlbum, search }) {
  const { t, prefs } = useUI();
  const followed = load("artists." + owner + "." + prefs.source, []);
  return (
    <>
      <h1 className="page-title">{t("歌手与专辑", "Artists and albums")}</h1>
      <button className="secondary" onClick={search}>
        {t("搜索音乐", "Search music")}
      </button>
      {!!followed.length && (
        <>
          <div className="section-title">
            <h2>{t("关注的歌手", "Followed artists")}</h2>
          </div>
          <ArtistGrid rows={followed} open={openArtist} />
        </>
      )}
      <div className="section-title">
        <h2>{t("曲库歌手", "Library artists")}</h2>
      </div>
      <ArtistGrid rows={tracks} open={openArtist} />
      <div className="section-title">
        <h2>{t("专辑", "Albums")}</h2>
      </div>
      <Albums items={groupByAlbum(tracks)} open={openAlbum} />
    </>
  );
}
