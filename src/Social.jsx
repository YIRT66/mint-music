import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useState, useRef } from "react";
import {
  ChevronRight,
  Upload,
  UserRound,
  Monitor,
  LoaderCircle,
  ArrowLeft,
} from "lucide-react";
import { Dialog, useUI } from "./ui";
import { Albums } from "./Library";
import { api } from "./platform";
import client from "../config/client.json";

const asset = (url) =>
  url?.startsWith("/community/assets/")
    ? new URL(url, client.serverUrl).href
    : url;

export function AccountTools({ user, setUser, notify, initial }) {
  const { t } = useUI();
  const [screen, setScreen] = useState(""),
    [devices, setDevices] = useState([]),
    [status, setStatus] = useState(null),
    [removing, setRemoving] = useState(null);
  const [avatar, setAvatar] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const input = useRef();
  const panel = useRef(null);
  useEffect(() => {
    if (screen)
      panel.current?.scrollIntoView({
        block: "nearest",
        behavior:
          document.documentElement.dataset.motion === "reduced"
            ? "instant"
            : "smooth",
      });
  }, [screen, devices.length]);
  useEffect(() => {
    if (initial === "cloud") manage();
    if (initial === "profile") {
      setAvatar(user.avatar || "");
      setScreen("edit");
    }
  }, [initial]);
  async function manage() {
    setScreen("devices");
    setError("");
    setBusy(true);
    try {
      const [list, state] = await Promise.allSettled([
        api("/v1/devices"),
        api("/v1/services/status"),
      ]);
      setDevices(list.value?.devices || []);
      setStatus(state.value || null);
      if (list.status === "rejected" || state.status === "rejected")
        setError((list.reason || state.reason).message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    const form = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const { user } = await api("/v1/profile", { ...form, avatar }, "PATCH");
      setUser(user);
      setScreen("");
      notify(t("个人资料已更新", "Profile updated"));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function changeAvatar(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (file.size > 12 * 1024 * 1024) {
      setError(t("请选择小于 12 MB 的图片", "Choose an image under 12 MB"));
      return;
    }
    try {
      const bitmap = await createImageBitmap(file),
        size = Math.min(bitmap.width, bitmap.height);
      const c = document.createElement("canvas");
      c.width = c.height = 320;
      c.getContext("2d").drawImage(
        bitmap,
        (bitmap.width - size) / 2,
        (bitmap.height - size) / 2,
        size,
        size,
        0,
        0,
        320,
        320,
      );
      bitmap.close();
      setAvatar(c.toDataURL("image/webp", 0.88));
      setError("");
    } catch {
      setError(t("无法读取这张图片", "Could not read this image"));
    }
  }
  const edit = t("编辑个人资料", "Edit profile"),
    sessions = t("登录设备与同步", "Devices and sync");
  return (
    <section>
      <div className="feature-list account-tools">
        <button
          onClick={() => {
            setAvatar(user.avatar || "");
            setError("");
            setRemoving(null);
            setScreen(screen === "edit" ? "" : "edit");
          }}
        >
          <UserRound size={19} />
          {edit}
          <ChevronRight size={17} className="push" />
        </button>
        <button
          onClick={() => {
            setRemoving(null);
            if (screen === "devices") setScreen("");
            else manage();
          }}
        >
          <Monitor size={19} />
          {sessions}
          <ChevronRight size={17} className="push" />
        </button>
      </div>
      {screen && (
        <section className="account-detail" ref={panel}>
          <header>
            <h3>{screen === "edit" ? edit : sessions}</h3>
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                setScreen("");
                setRemoving(null);
              }}
            >
              {t("收起", "Close")}
            </button>
          </header>
          {screen === "edit" ? (
            <form className="auth" onSubmit={save}>
              <div className="inline">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => input.current.click()}
                >
                  {avatar ? (
                    <img className="avatar" src={avatar} alt="" />
                  ) : (
                    <Upload size={17} />
                  )}
                  {t("更换头像", "Change photo")}
                </button>
                {avatar && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => setAvatar("")}
                  >
                    {t("移除头像", "Remove photo")}
                  </button>
                )}
              </div>
              <input
                ref={input}
                type="file"
                hidden
                accept="image/jpeg,image/png,image/webp"
                onChange={changeAvatar}
              />
              <input
                aria-label={t("昵称", "Display name")}
                defaultValue={user.displayName || user.username}
                name="displayName"
                maxLength={32}
                required
              />
              <textarea
                name="bio"
                rows={3}
                defaultValue={user.bio || ""}
                placeholder={t("个人简介", "Bio")}
                maxLength={200}
              />
              <button className="primary" disabled={busy}>
                {t("保存", "Save")}
              </button>
            </form>
          ) : (
            <div className="auth">
              {busy && <LoaderCircle className="loading" />}
              {status && (
                <p>
                  {t("云曲库更新", "Library updated")} ·{" "}
                  {status.libraryUpdated
                    ? new Date(status.libraryUpdated).toLocaleString()
                    : t("暂无记录", "Never")}
                </p>
              )}
              {devices.map((d) => (
                <div className="setting-line" key={d.id}>
                  <div>
                    <strong>{d.name}</strong>
                    <p className="muted">
                      {[
                        d.platform,
                        d.region,
                        d.lastSeen && new Date(d.lastSeen).toLocaleDateString(),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {d.current ? (
                    <span className="push">{t("本机", "Current")}</span>
                  ) : (
                    <button
                      disabled={busy}
                      className="link push"
                      onClick={() => setRemoving(d)}
                    >
                      {t("移除", "Remove")}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {error && (
            <p className="error" role="alert">
              {error}{" "}
              {screen === "devices" && (
                <button className="link" onClick={manage}>
                  {t("重试", "Retry")}
                </button>
              )}
            </p>
          )}
        </section>
      )}
      {removing && (
        <div className="service-detail service-confirm">
          <span>{t("让此设备退出登录？", "Sign out this device?")}</span>
          <button disabled={busy} onClick={() => setRemoving(null)}>
            {t("取消", "Cancel")}
          </button>
          <strong>{removing.name}</strong>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api("/v1/devices/" + removing.id, undefined, "DELETE");
                setDevices(devices.filter((x) => x.id !== removing.id));
              } catch (e) {
                setError(e.message);
              } finally {
                setRemoving(null);
                setBusy(false);
              }
            }}
          >
            {t("确认移除", "Remove device")}
          </button>
        </div>
      )}
    </section>
  );
}

export function Community({ go, ready, connect, initialAuthor }) {
  const { t } = useUI();
  const [tab, setTab] = useState("playlists"),
    [q, setQ] = useState(""),
    [page, setPage] = useState(0),
    [rows, setRows] = useState([]),
    [more, setMore] = useState(false);
  const [author, setAuthor] = useState(initialAuthor || null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0);
  const seq = useRef(0);
  const people = tab === "users" && !author;
  useEffect(() => {
    if (!ready) return;
    const id = ++seq.current;
    setBusy(true);
    setError("");
    setMore(false);
    if (!page) setRows([]);
    const timer = setTimeout(
      async () => {
        try {
          const path = author
            ? "users/" + author.id
            : (people ? "users" : "playlists") +
              "?page=" +
              page +
              (tab === "mine"
                ? "&mine=1"
                : "&q=" + encodeURIComponent(q.trim()));
          const data = await api("/v1/community/" + path);
          if (id !== seq.current) return;
          const items = data.items || data.playlists || [];
          setRows((old) =>
            page
              ? [
                  ...old,
                  ...items.filter((item) => !old.some((x) => x.id === item.id)),
                ]
              : items,
          );
          setMore(!!data.hasMore);
        } catch (e) {
          if (id === seq.current) setError(e.message);
        } finally {
          if (id === seq.current) setBusy(false);
        }
      },
      q ? 240 : 0,
    );
    return () => {
      seq.current++;
      clearTimeout(timer);
    };
  }, [tab, q, page, author, ready, attempt]);
  async function open(item) {
    const id = ++seq.current;
    setBusy(true);
    setError("");
    try {
      const data = await api("/v1/community/playlists/" + item.id);
      if (id === seq.current)
        go("collection", {
          ...data,
          cover: asset(data.cover),
          community: true,
        });
    } catch (e) {
      if (id === seq.current) setError(e.message);
    } finally {
      if (id === seq.current) setBusy(false);
    }
  }
  if (!ready)
    return (
      <div className="empty">
        <button className="primary" onClick={connect}>
          {t("登录薄荷音乐", "Sign in")}
        </button>
      </div>
    );
  return (
    <div className="community">
      <h1 className="page-title">{t("薄荷社区", "Community")}</h1>
      {author ? (
        <div className="setting-line">
          <button
            className="icon"
            onClick={() => {
              setAuthor(null);
              setPage(0);
            }}
          >
            <ArrowLeft />
          </button>
          <strong>{author.displayName}</strong>
          {author.bio}
        </div>
      ) : (
        <>
          <SlidingGroup className="tabs">
            {[
              ["playlists", t("公开歌单", "Playlists")],
              ["users", t("用户", "People")],
              ["mine", t("我的发布", "My posts")],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-pressed={tab === id}
                onClick={() => {
                  setTab(id);
                  setQ("");
                  setPage(0);
                }}
              >
                {label}
              </button>
            ))}
          </SlidingGroup>
          {tab !== "mine" && (
            <input
              className="community-search"
              value={q}
              maxLength={100}
              placeholder={
                people
                  ? t("搜索用户", "Search people")
                  : t("搜索公开歌单", "Search public playlists")
              }
              onChange={(e) => {
                setQ(e.target.value);
                setPage(0);
              }}
            />
          )}
        </>
      )}
      {people ? (
        <div className="feature-list">
          {rows.map((user) => (
            <button
              key={user.id}
              onClick={() => {
                setAuthor(user);
                setPage(0);
              }}
            >
              {user.avatar ? (
                <img className="avatar" src={asset(user.avatar)} alt="" />
              ) : (
                <UserRound size={19} />
              )}
              {user.displayName}
              <ChevronRight size={17} className="push" />
            </button>
          ))}
        </div>
      ) : (
        <Albums
          items={rows.map((item) => ({
            ...item,
            cover: asset(item.cover),
            artist: item.creator?.displayName,
          }))}
          open={open}
        />
      )}
      {busy ? (
        <div className="empty">
          <LoaderCircle className="loading" />
        </div>
      ) : error ? (
        <div className="failure">
          {error}
          <button className="link" onClick={() => retry(attempt + 1)}>
            {t("重试", "Retry")}
          </button>
        </div>
      ) : more ? (
        <button
          className="secondary more-posts"
          onClick={() => setPage(page + 1)}
        >
          {t("加载更多", "Load more")}
        </button>
      ) : !rows.length ? (
        <div className="empty">{t("暂无内容", "No results")}</div>
      ) : null}
    </div>
  );
}

export function Publish({ list, tracks, withdraw, done, notify }) {
  const { t } = useUI();
  const [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const label = withdraw
    ? t("取消发布", "Unpublish")
    : t("发布到社区", "Publish to community");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const description = new FormData(e.currentTarget).get("description");
    try {
      const path = "/v1/community/playlists/" + encodeURIComponent(list.id);
      if (withdraw) await api(path, undefined, "DELETE");
      else
        await api(
          path,
          {
            name: list.name,
            description,
            tracks,
            cover: list.customCover || list.cover,
          },
          "PUT",
        );
      setShow(false);
      notify(
        withdraw
          ? t("已取消发布", "Unpublished")
          : t("已发布到薄荷社区", "Published"),
      );
      done?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="secondary" onClick={() => setShow(true)}>
        {label}
      </button>
      {show && (
        <Dialog title={label} onClose={busy ? null : () => setShow(false)}>
          <form className="auth" onSubmit={submit}>
            <strong>{list.name}</strong>
            {!withdraw && (
              <>
                <p>
                  {t(
                    "社区用户将能看到你的昵称、歌单及平台歌曲。再次发布会更新原歌单。",
                    "Your profile and tracks will be visible in the community. Publishing again updates this playlist.",
                  )}
                </p>
                <textarea
                  name="description"
                  maxLength={500}
                  placeholder={t("歌单介绍", "Description")}
                  defaultValue={list.description || ""}
                />
              </>
            )}
            {error && <p className="error">{error}</p>}
            <button disabled={busy} className="primary">
              {t("确认", "Confirm")}
            </button>
          </form>
        </Dialog>
      )}
    </>
  );
}
