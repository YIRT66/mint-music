import { SlidingGroup } from "./SlidingGroup";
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
import { bodianRequiresVip } from "./entitlements.mjs";
import { desktop } from "./platform";
import { sourceOf, clean, load, save } from "./core.mjs";
import {
  imageUrl,
  groupByArtist,
  groupByAlbum,
  sameArtist,
  sameAlbum,
  albumEntry,
  artistEntry,
  mergeTracks,
  readPages,
} from "./catalogData.mjs";
export { groupByAlbum } from "./catalogData.mjs";

function publicData(provider, id, kind, page = 1) {
  if (!desktop || !id || !["bodian", "netease"].includes(provider))
    return Promise.resolve(null);
  return cached(
    ["catalog2", provider, kind, id, page].join(":"),
    () => invoke("catalog", { provider, kind, id: String(id), page }),
    86400000,
  ).catch(() => null);
}
function normalize(row, provider) {
  const record = row.al || row.album || {},
    artists = [row.ar, row.artists].find(Array.isArray) || [],
    ne = provider === "netease";
  return {
    id: (ne ? "ne-" : "bd-") + row.id,
    provider,
    source: ne ? "网易云音乐" : "波点",
    rid: row.id,
    title: row.name || row.songName,
    artist:
      (typeof row.artist === "string" && row.artist) ||
      row.artistName ||
      artists.map((x) => x.name).join(" & "),
    artists: artists.map((a) => ({
      id: a.id,
      name: a.name,
      pic: imageUrl(a.img1v1Url, a.picUrl, a.pic),
    })),
    artistId: row.artistId || artists[0]?.id,
    artistPic: imageUrl(
      row.artistPic,
      artists[0]?.img1v1Url,
      artists[0]?.picUrl,
      artists[0]?.pic,
    ),
    album: typeof record === "string" ? record : record.name || "",
    albumId: row.albumId || record.id,
    cover: imageUrl(
      row.albumPic,
      record.picUrl,
      record.blurPicUrl,
      row.cover,
      row.picUrl,
      row.pic,
    ),
    duration: ne
      ? Math.round((row.dt || row.duration || 0) / 1000)
      : +row.duration || 0,
    ...(ne
      ? { vip: row.fee === 1 }
      : {
          vip: [true, 1, "1"].includes(row.payInfo?.feeType?.vip),
          requiresVip: bodianRequiresVip(row),
        }),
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
export async function searchCatalog(term, tab, page) {
  const artist = tab === "artists";
  const data = await publicData(
    "netease",
    term,
    artist ? "findArtists" : "findAlbums",
    page + 1,
  );
  const result = data?.result ?? data;
  const raw = result?.[artist ? "artists" : "albums"];
  if (!Array.isArray(raw)) return null;
  const total = result[artist ? "artistCount" : "albumCount"];
  return {
    items: raw
      .filter((x) => x.id && x.name)
      .map((x) => (artist ? artistEntry(x) : albumEntry(x, "netease"))),
    hasMore:
      raw.length > 0 &&
      (total != null
        ? (page + 1) * 30 < total
        : (result.hasMore ?? raw.length === 30)),
  };
}
const artistImage = (t) => ({
  ...t,
  cover: t.artistPic || t.artists?.[0]?.pic || t.cover,
});
export function ArtistGrid({ rows, open, term }) {
  return (
    <div className="artist-grid">
      {groupByArtist(rows, term).map((row) => (
        <button
          key={sourceOf(row) + ":" + row.artistId + ":" + row.artist}
          onClick={() => open(row)}
        >
          <Art track={artistImage(row)} />
          <strong>{row.artist}</strong>
        </button>
      ))}
    </div>
  );
}
export function ArtistMatch({ term, rows, open }) {
  const { t } = useUI();
  const row = groupByArtist(rows).find((x) => clean(x.artist) === clean(term));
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
    [revision, retry] = useState(0);
  const id = track.artistId || track.artists?.[0]?.id;
  const storage = "artists." + owner + "." + provider;
  const [following, setFollowing] = useState(() =>
    load(storage, []).some((x) => x.artist === name),
  );
  const local = useMemo(
    () =>
      mergeTracks(
        [track.originalTrack || track],
        tracks.filter(
          (t) => sourceOf(t) === provider && sameArtist(t, name, id),
        ),
      ),
    [tracks, track, name, provider, id],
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
    setBusy(true);
    setData({});
    const catalogId =
      id ||
      (provider === "netease" && desktop
        ? searchCatalog(name, "artists", 0).then(
            (r) =>
              r?.items.find((x) => clean(x.artist) === clean(name))?.artistId,
          )
        : undefined);
    const metrics = Promise.resolve(catalogId)
      .then((key) => publicData(provider, key, "artist"))
      .then(async (d) => {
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
    const active = () => valid;
    const catalog = async () => {
      const key = await catalogId;
      if (!valid) return;
      const formal =
        !!key && desktop && ["netease", "bodian"].includes(provider);
      if (formal) {
        const albums = readPages(
          (page) => publicData(provider, key, "albums", page),
          (d) =>
            (d.hotAlbums || d.resultList || d.list || d.albumList || []).map(
              (x) => albumEntry(x, provider, track),
            ),
          active,
          (batch) => {
            if (valid)
              setData((old) => ({
                ...old,
                albums: [...(old.albums || []), ...batch],
              }));
          },
        );
        const result = await readPages(
          (page) => publicData(provider, key, "songs", page),
          (d) => asSongs(d, provider),
          active,
          (batch, total) => {
            if (valid)
              setData((old) => ({
                ...old,
                catalog: [...(old.catalog || []), ...batch],
                total,
              }));
          },
        );
        const albumsResult = await albums;
        if (!valid) return;
        if (result?.count) {
          apply({ incomplete: result.incomplete || albumsResult?.incomplete });
          return;
        }
      }
      // 无歌手目录的音源逐页查找，避免只保留搜索首页上的合作曲。
      const result = await readPages(
        (p) => searchPage(provider, name, p - 1),
        (d) => d.music || [],
        active,
        (batch) => {
          if (valid)
            setData((old) => ({
              ...old,
              related: [
                ...(old.related || []),
                ...batch.filter((x) => sameArtist(x, name, key)),
              ],
            }));
        },
        30,
      );
      if (valid && (result?.incomplete || formal)) apply({ incomplete: true });
    };
    Promise.allSettled([metrics, catalog()]).then((results) => {
      if (valid) {
        if (results.some((r) => r.status === "rejected"))
          apply({ incomplete: true });
        setBusy(false);
      }
    });
    return () => {
      valid = false;
    };
  }, [track, provider, id, name, revision]);
  const songs = useMemo(
    () => mergeTracks(data.catalog, data.hot, data.related, local),
    [data, local],
  );
  const albums = useMemo(() => {
    const map = new Map(
      groupByAlbum(songs).map((a) => [String(a.albumId || a.name), a]),
    );
    const result = (data.albums || []).map((a) => {
      const key = String(a.albumId || a.name);
      const fallback = map.get(key);
      map.delete(key);
      return {
        ...a,
        cover: a.cover || fallback?.cover,
        music: fallback?.music,
      };
    });
    return [...result, ...map.values()];
  }, [data.albums, songs]);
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
  const cover = imageUrl(
    track.artistPic,
    info.img1v1Url,
    info.picUrl,
    info.pic,
    info.img,
    info.artistPic,
    track.cover,
  );
  function follow() {
    const list = load(storage, []).filter((x) => x.artist !== name);
    if (!following)
      list.unshift({
        artist: name,
        artistId: id || info.id,
        catalogArtist: true,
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
              info.musicCnt || info.musicSize || track.musicSize || 0,
              songs.length,
            )}
            {t(" 首歌曲", " tracks")} ·{" "}
            {info.albumCnt || info.albumSize || albums.length}
            {t(" 张专辑", " albums")}
          </div>
          <div className="actions-line">
            <button
              className="primary"
              disabled={!songs.length || busy}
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
      <SlidingGroup className="tabs">
        {[
          ["songs", t("歌曲", "Songs")],
          ["albums", t("专辑", "Albums")],
          ["bio", t("歌手简介", "Biography")],
        ].map(([k, label]) => (
          <button aria-pressed={tab === k} onClick={() => setTab(k)} key={k}>
            {label}
          </button>
        ))}
        {busy && <LoaderCircle className="loading" size={16} />}
      </SlidingGroup>
      {data.incomplete && !busy && (
        <button className="link" onClick={() => retry((v) => v + 1)}>
          {t(
            "部分曲目或专辑未能读取，点击重试",
            "Some results are unavailable. Retry",
          )}
        </button>
      )}
      {tab === "songs" ? (
        renderTracks(songs)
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
    [busy, setBusy] = useState(true),
    [cover, setCover] = useState(""),
    [failed, setFailed] = useState(false),
    [revision, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setExtra([]);
    setCover("");
    setFailed(false);
    const append = (batch) => {
      if (active) setExtra((old) => mergeTracks(old, batch));
    };
    async function load() {
      if (item.provider === "local") return;
      const result = await readPages(
        async (page) => {
          const d = await publicData(
            item.provider,
            item.albumId,
            "album",
            page,
          );
          if (!d) return null;
          if (active && page === 1)
            setCover(
              imageUrl(
                d.album?.picUrl,
                d.album?.blurPicUrl,
                d.picUrl,
                d.albumPic,
              ),
            );
          return item.provider === "netease" ? { ...d, more: false } : d;
        },
        (d) => asSongs(d, item.provider),
        () => active,
        append,
        100,
      );
      if (!active) return;
      if (
        result?.count &&
        !result.incomplete &&
        result.count >= (item.count || 0)
      )
        return;
      await readPages(
        (page) => searchPage(item.provider, item.name, page - 1),
        (d) => d.music || [],
        () => active,
        (batch) => append(batch.filter((x) => sameAlbum(x, item))),
        30,
      );
    }
    load()
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [item, revision]);
  const rows = mergeTracks(
    extra,
    item.music,
    tracks.filter((x) => sameAlbum(x, item)),
  );
  return (
    <>
      <div className="collection">
        <Art track={{ ...item, cover: cover || item.cover, music: rows }} />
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
              disabled={busy || !rows.length}
              onClick={() => player.play(rows[0], rows)}
            >
              <Play size={16} fill="currentColor" />
              {t("播放全部", "Play all")}
            </button>
          </div>
        </div>
      </div>
      {(failed || (!busy && item.count > rows.length)) && (
        <button className="link" onClick={() => retry((v) => v + 1)}>
          {t(
            "部分歌曲未能读取，点击重试",
            "Some tracks are unavailable. Retry",
          )}
        </button>
      )}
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
