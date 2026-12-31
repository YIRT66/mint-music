(key, { action, id, q, page, quality }) => {
  if (location.origin !== "https://music.163.com" || !document.body)
    return false;
  if (Object.hasOwn(window, key)) return true;
  window[key] = null;
  const fail = (reason) => {
    throw new Error(reason);
  };
  const call = async (path, params = {}) => {
    const response = await fetch(
      "/api/" + path + "?" + new URLSearchParams(params),
      {
        credentials: "same-origin",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(9000),
      },
    );
    if (response.status === 401) fail("auth");
    if (response.status === 429) fail("limit");
    const data = await response.json();
    if ([301, 401, -10].includes(data.code)) fail("auth");
    if (data.code !== 200) fail("unavailable");
    return data;
  };
  const list = (value) => (Array.isArray(value) ? value : []);
  const pic = (s) =>
    typeof s === "string" ? s.replace(/^(?:http:)?\/\//, "https://") : "";
  const songs = (rows) =>
    list(rows)
      .slice(0, 1000)
      .map((input) => {
        const song = input.song || input,
          artists = list(song.ar || song.artists),
          album = song.al || song.album || {};
        return {
          id: "ne-" + song.id,
          rid: song.id,
          provider: "netease",
          source: "网易云音乐",
          title: song.name || song.title,
          artist:
            artists
              .map((a) => a.name)
              .filter(Boolean)
              .join(" & ") || "未知歌手",
          album: album.name || "",
          albumId: album.id,
          artistId: artists[0]?.id,
          artists: artists
            .filter((a) => a?.name)
            .map((a) => ({
              id: a.id,
              name: a.name,
              pic: pic(a.img1v1Url || a.picUrl),
            })),
          cover: pic(
            album.picUrl || album.blurPicUrl || song.picUrl || input.picUrl,
          ),
          duration: Number(song.dt || song.duration || 0) / 1000,
          vip: song.fee === 1,
          qualities: [
            song.l || song.lMusic,
            song.m || song.mMusic,
            song.h || song.hMusic,
            song.sq || song.sqMusic,
          ]
            .map((x, i) =>
              x && (x.br || x.bitrate)
                ? [128000, 192000, 320000, 999000][i]
                : null,
            )
            .filter(Boolean),
        };
      })
      .filter((t) => t.rid && t.title);
  const sheets = (rows, uid = null) =>
    list(rows)
      .slice(0, 1000)
      .filter((p) => p.id && p.name)
      .map((p) => ({
        id: String(p.id),
        name: p.name,
        provider: "netease",
        cover: pic(p.coverImgUrl || p.picUrl),
        artist: p.creator?.nickname || "",
        count: p.trackCount ?? null,
        ...(uid ? { kind: classify(p, uid) } : {}),
      }));
  const classify = (p, uid) => {
    const owner = p.creator?.userId ?? p.userId;
    const mine =
      owner != null ? String(owner) === String(uid) : p.subscribed === false;
    if (
      mine &&
      (Number(p.specialType) === 5 ||
        (/^我喜欢的音乐$|^我喜欢$/.test(p.name) && p.specialType == null))
    )
      return "liked";
    return mine ? "created" : "collected";
  };
  const account = async () => {
    const d = await call("nuser/account/get");
    return d.profile?.userId || d.account?.id || null;
  };
  const service = async () => {
    if (["like", "unlike", "played", "save", "unsave"].includes(action)) {
      if (!(await account())) fail("auth");
      const csrf =
        document.cookie
          .split("; ")
          .find((v) => v.startsWith("__csrf="))
          ?.slice(7) || "";
      const save = action === "save" || action === "unsave";
      const route = save
        ? "playlist/" + (action === "save" ? "subscribe" : "unsubscribe")
        : action === "played"
          ? "feedback/weblog"
          : "radio/like";
      const body = save
        ? { id }
        : action === "played"
          ? {
              logs: JSON.stringify([
                {
                  action: "play",
                  json: {
                    type: "song",
                    id,
                    time: page,
                    source: "list",
                    end: "playend",
                  },
                },
              ]),
            }
          : {
              trackId: id,
              like: String(action === "like"),
              time: "0",
              alg: "itembased",
            };
      const response = await fetch(
        "/api/" + route + "?csrf_token=" + encodeURIComponent(csrf),
        {
          method: "POST",
          credentials: "same-origin",
          redirect: "error",
          signal: AbortSignal.timeout(9000),
          body: new URLSearchParams({ ...body, csrf_token: csrf }),
        },
      );
      const data = await response.json();
      if (!response.ok || data.code !== 200) fail("unavailable");
      return { supported: true };
    }
    if (action === "status") {
      const d = await call("nuser/account/get");
      return {
        signed: !!(d.profile?.userId || d.account?.id),
        vip:
          typeof d.profile?.vipType === "number" ? d.profile.vipType > 0 : null,
      };
    }
    if (action === "recommend" && !(await account())) fail("auth");
    if (action === "discover") {
      const [rec, fresh, daily, top] = await Promise.allSettled([
        call("personalized/playlist", { limit: 12 }),
        call("personalized/newsong", { limit: 12 }),
        account().then((uid) =>
          uid ? call("v3/discovery/recommend/songs") : null,
        ),
        call("toplist/detail"),
      ]);
      const playlists = sheets(rec.value?.result),
        charts = sheets(top.value?.list).slice(0, 3);
      const banners = [
        ["ne-daily", "每日推荐", songs(daily.value?.data?.dailySongs)],
        ["ne-new", "新歌速递", songs(fresh.value?.result)],
      ]
        .filter((row) => row[2].length)
        .map(([id, name, music]) => ({
          id,
          name,
          provider: "netease",
          cover: music[0].cover,
          music,
        }));
      if (!playlists.length && !banners.length && !charts.length)
        fail("unavailable");
      return { playlists: [...banners, ...playlists], charts, banners };
    }
    if (action === "recommend") {
      const fm = await call("v1/radio/get");
      const music = songs(fm.data);
      if (!music.length) fail("empty");
      return { music };
    }
    if (action === "library") {
      const uid = await account();
      if (!uid) fail("auth");
      const items = [],
        seen = new Set(),
        warnings = [];
      for (let offset = 0; offset < 1000; offset += 100) {
        const data = await call("user/playlist", {
          uid,
          limit: 100,
          offset,
          includeVideo: false,
        });
        const page = sheets(data.playlist, uid).filter(
          (row) => !seen.has(row.id),
        );
        for (const row of page) {
          seen.add(row.id);
          items.push(row);
        }
        if (
          !page.length ||
          data.more === false ||
          (!data.more && page.length < 100)
        )
          break;
        if (offset === 900)
          warnings.push("歌单超过本次读取上限，仅显示前 1000 个。");
      }
      return { items, warnings };
    }
    if (action === "playlist") {
      const data = await call("v3/playlist/detail", { id, n: 1000, s: 0 });
      const sheet = data.playlist || data.result || {};
      const ids = list(sheet.trackIds)
        .map((v) => String(v.id))
        .filter((id) => /^\d{1,18}$/.test(id));
      const music = songs(sheet.tracks);
      return {
        music,
        trackIds: ids.slice(0, 5000),
        total: Math.max(
          Number(sheet.trackCount) || 0,
          ids.length,
          music.length,
        ),
      };
    }
    if (action === "details") {
      const ids = id.split(",").map(Number);
      const data = await call("v3/song/detail", {
        c: JSON.stringify(ids.map((id) => ({ id }))),
        ids: JSON.stringify(ids),
      });
      return { music: songs(data.songs) };
    }
    if (action === "resolve") {
      const result = await call("song/enhance/player/url", {
        ids: "[" + id + "]",
        br: quality || 128000,
      });
      const entry = result.data?.[0];
      if (
        !entry?.url ||
        entry.freeTrialInfo ||
        (entry.freeTrialPrivilege?.resConsumable === false &&
          entry.code !== 200)
      )
        fail("rights");
      return { url: pic(entry.url), quality: Number(entry.br) || undefined };
    }
    if (action === "lyrics") {
      const data = await call("song/lyric", { id, lv: -1, tv: -1 });
      return {
        lyrics: data.lrc?.lyric || "",
        translation: data.tlyric?.lyric || "",
      };
    }
    const data = await call("search/get", {
      s: q,
      type: action === "playlists" ? 1000 : 1,
      limit: 30,
      offset: page * 30,
    });
    if (action === "playlists")
      return { items: sheets(data.result?.playlists) };
    const music = songs(data.result?.songs);
    if (action === "suggest")
      return { items: [...new Set(music.map((t) => t.title))].slice(0, 8) };
    const missing = music
      .filter((t) => !t.cover || !t.qualities.length)
      .map((t) => t.rid);
    if (missing.length) {
      // 搜索的精简专辑对象常常只带 picId。批量取一次详情，不改变搜索排名。
      const extra = await call("song/detail", {
        ids: JSON.stringify(missing),
      }).catch(() => null);
      const byId = new Map(songs(extra?.songs).map((t) => [t.id, t]));
      for (const t of music) {
        const detail = byId.get(t.id);
        if (detail?.cover && !t.cover) t.cover = detail.cover;
        if (detail?.qualities.length) t.qualities = detail.qualities;
        if (detail?.vip) t.vip = true;
      }
    }
    const total = Number(data.result?.songCount);
    return {
      music,
      hasMore:
        music.length > 0 &&
        (Number.isFinite(total)
          ? (page + 1) * 30 < total
          : (data.result?.hasMore ?? music.length === 30)),
    };
  };
  service()
    .then((result) => {
      window[key] = { result };
    })
    .catch((e) => {
      window[key] = { error: e.message || "network" };
    });
  return true;
};
