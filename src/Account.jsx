import { PasswordForm } from "./PasswordForm";
import { useEffect, useState, useRef } from "react";
import {
  RefreshCw,
  X,
  QrCode,
  LoaderCircle,
  Unlink,
  LogOut,
  Eye,
  EyeOff,
  ExternalLink,
  Check,
  UserRound,
  Heart,
  ListMusic,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { membership } from "./entitlements.mjs";
import { invalidateProvider } from "./cache";
import { api } from "./platform";
import { sources, load } from "./core.mjs";
import { android, isNativeAndroid, phone } from "./androidBridge.mjs";
import { MusicSite, siteKey } from "./MusicSite";
import { Dialog, SourceIcon, useUI } from "./ui";

function EmbeddedPolicy({ children, title, onClose }) {
  return (
    <section className="policy inline-policy">
      <header>
        <h3>{title}</h3>
        <button type="button" onClick={onClose}>
          <X size={17} />
        </button>
      </header>
      {children}
    </section>
  );
}
export function Policy({ accept, close, scope = "general", inline = false }) {
  const { t } = useUI();
  const [doc, setDoc] = useState(null),
    [remaining, setRemaining] = useState(10),
    [check, setCheck] = useState(false),
    [error, setError] = useState(""),
    [attempt, retry] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let stopped = false,
      timer;
    setDoc(null);
    setError("");
    setCheck(false);
    setRemaining(10);
    Promise.all([
      api("/v1/legal/documents?scope=" + scope),
      api("/v1/legal/read", { scope }),
    ])
      .then(([data, read]) => {
        if (stopped) return;
        setDoc({ ...data, readProof: read.id });
        async function tick() {
          try {
            const v = await api("/v1/legal/read/" + read.id, {
              visible:
                document.visibilityState === "visible" && document.hasFocus(),
            });
            if (stopped) return;
            setRemaining(v.remaining);
            if (v.remaining) timer = setTimeout(tick, 1000);
          } catch (e) {
            if (!stopped) setError(e.message);
          }
        }
        timer = setTimeout(tick, 1000);
      })
      .catch((e) => {
        if (!stopped) setError(e.message);
      });
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [attempt, scope]);
  const Container = inline ? EmbeddedPolicy : Dialog;
  return (
    <Container
      title={doc?.title || t("使用说明", "Terms of use")}
      className="policy"
      onClose={busy ? null : close}
    >
      <div className="policy-body">
        {!doc && !error && <LoaderCircle className="loading" />}
        {doc?.sections?.map((s, i) => (
          <section key={i}>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </section>
        ))}
      </div>
      {error && (
        <div className="error">
          {error}{" "}
          <button className="link" onClick={() => retry((v) => v + 1)}>
            {t("重试", "Retry")}
          </button>
        </div>
      )}
      <label>
        <input
          type="checkbox"
          disabled={!!remaining || !doc}
          checked={check}
          onChange={(e) => setCheck(e.target.checked)}
        />
        {t("我已阅读并同意以上说明", "I have read and agree to these terms")}
      </label>
      <button
        className="primary"
        disabled={busy || !check || !!remaining || !doc?.readProof}
        onClick={async () => {
          setBusy(true);
          try {
            await accept({
              readProof: doc.readProof,
              scope,
              version: doc.version,
            });
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {remaining
          ? t("请在此窗口阅读 ", "Read here for ") + remaining + " s"
          : t("同意并继续", "Accept and continue")}
      </button>
    </Container>
  );
}
function InlineLogin({ children, className }) {
  return <div className={className}>{children}</div>;
}
export function Login({
  onClose,
  onSuccess,
  inline = false,
  initialForgot = false,
}) {
  const [forgot, setForgot] = useState(initialForgot);
  const { t } = useUI();
  const [showPassword, reveal] = useState(false),
    [attempt, retry] = useState(0);
  const [create, setCreate] = useState(false),
    [options, setOptions] = useState(null),
    [read, setRead] = useState(false),
    [proof, setProof] = useState(""),
    [email, setEmail] = useState(""),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    [cool, setCool] = useState(0);
  useEffect(() => {
    if (!create) return;
    let alive = true;
    setErr("");
    setOptions(null);
    setProof("");
    api("/v1/registration/options")
      .then((data) => {
        if (!alive) return;
        if (
          typeof data.policyRequired !== "boolean" ||
          typeof data.emailVerification !== "boolean"
        )
          throw Error(
            t("注册配置异常，请刷新", "Invalid registration options"),
          );
        setOptions(data);
      })
      .catch((e) => {
        if (alive) setErr(e.message);
      });
    return () => {
      alive = false;
    };
  }, [create, attempt]);
  useEffect(() => {
    if (cool) {
      const timer = setTimeout(() => setCool(cool - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cool]);
  async function submit(e) {
    e.preventDefault();
    if (busy || (create && (!options || (options.policyRequired && !proof))))
      return;
    const body = Object.fromEntries(new FormData(e.currentTarget));
    if (!body.username.trim()) {
      setErr(t("请输入用户名", "Enter a username"));
      return;
    }
    if (create && !/^[\p{L}\p{N}_.-]{3,32}$/u.test(body.username.trim())) {
      setErr(
        t(
          "用户名需为 3–32 位，可用文字、数字、点、下划线或短横线",
          "Use 3–32 letters, digits, dots, underscores or hyphens",
        ),
      );
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const { user } = await api(
        "/v1/auth/" + (create ? "register" : "login"),
        {
          ...body,
          username: body.username.trim(),
          readProof: proof,
          deviceName: "薄荷音乐 2.3",
          platform: android ? "Android" : "Windows",
        },
      );
      await onSuccess(user);
    } catch (e) {
      if (/阅读|使用说明/.test(e.message)) setProof("");
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  const Frame = inline ? InlineLogin : Dialog;
  if (forgot)
    return (
      <Frame
        className="auth-sheet password-sheet"
        title={t("重置薄荷密码", "Reset password")}
        onClose={busy ? null : onClose}
      >
        <PasswordForm
          inline={inline}
          onBusy={setBusy}
          back={() => {
            setForgot(false);
            setErr("");
            reveal(false);
          }}
        />
      </Frame>
    );
  return (
    <Frame
      className={"auth-sheet" + (read ? " reading" : "")}
      title={
        create
          ? t("创建薄荷账号", "Create an account")
          : t("登录薄荷音乐", "Sign in to Mint Music")
      }
      onClose={busy ? null : read ? () => setRead(false) : onClose}
    >
      <form className="auth" hidden={read} onSubmit={submit}>
        <img className="auth-mark" src="/mint.png" alt="" />
        <input
          name="username"
          autoFocus={!android}
          aria-label={t("用户名", "Username")}
          autoComplete="username"
          placeholder={t("用户名", "Username")}
          required
          minLength={create ? 3 : 1}
          maxLength={32}
        />
        <div className="password-line">
          <input
            name="password"
            aria-label={t("密码", "Password")}
            type={showPassword ? "text" : "password"}
            placeholder={
              create
                ? t("密码，至少 10 位", "Password, 10 or more characters")
                : t("密码", "Password")
            }
            autoComplete={create ? "new-password" : "current-password"}
            required
            minLength={create ? 10 : 1}
            maxLength={128}
          />
          <button
            type="button"
            aria-label={
              showPassword
                ? t("隐藏密码", "Hide password")
                : t("显示密码", "Show password")
            }
            onClick={() => reveal(!showPassword)}
          >
            {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
        {create && !options && !err && <LoaderCircle className="loading" />}
        {create && !options && err && (
          <button
            type="button"
            className="link"
            onClick={() => retry((v) => v + 1)}
          >
            {t("重新获取注册配置", "Retry registration options")}
          </button>
        )}
        {create &&
          options?.emailVerification &&
          options.mailReady === false && (
            <p className="error">
              {t(
                "服务器暂未启用邮件服务，暂时无法注册。",
                "Registration email is unavailable.",
              )}
            </p>
          )}
        {create && options?.emailVerification && (
          <>
            <input
              name="email"
              maxLength={254}
              disabled={busy}
              type="email"
              autoComplete="email"
              placeholder={t("邮箱", "Email")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <div className="inline">
              <input
                name="emailCode"
                inputMode="numeric"
                pattern="[0-9]{6}"
                autoComplete="one-time-code"
                placeholder={t("验证码", "Verification code")}
                required
                maxLength={6}
              />
              <button
                type="button"
                className="link"
                disabled={
                  busy || cool > 0 || !email || options.mailReady === false
                }
                onClick={async (e) => {
                  if (!e.currentTarget.form.elements.email.reportValidity())
                    return;
                  setBusy(true);
                  try {
                    const sent = await api("/v1/auth/email-code", {
                      email: email.trim(),
                    });
                    setCool(Number(sent.retryAfter) || 60);
                    setErr("");
                  } catch (e) {
                    setErr(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {cool ? cool + "s" : t("发送验证码", "Send code")}
              </button>
            </div>
          </>
        )}
        {create && (
          <input
            name="inviteCode"
            placeholder={t("邀请码（如需要）", "Invite code, if required")}
          />
        )}
        {create && options?.policyRequired && (
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => setRead(true)}
          >
            {proof ? <Check size={17} /> : null}
            {t("阅读并同意使用说明", "Read and accept the terms")}
          </button>
        )}
        {err && (
          <p role="alert" className="error">
            {err}
          </p>
        )}
        <button
          className="primary"
          disabled={
            busy ||
            (create &&
              (!options ||
                (options.emailVerification && options.mailReady === false) ||
                (options.policyRequired && !proof)))
          }
        >
          {busy ? "…" : create ? t("注册", "Register") : t("登录", "Sign in")}
        </button>
        <div className="mint-auth-links">
          {!create && (
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => setForgot(true)}
            >
              {t("忘记密码", "Forgot password?")}
            </button>
          )}
          <button
            className="link"
            type="button"
            disabled={busy}
            onClick={() => {
              setCreate(!create);
              reveal(false);
              setProof("");
              setErr("");
            }}
          >
            {create
              ? t("返回登录", "Back to sign in")
              : t("创建账号", "Create an account")}
          </button>
        </div>
      </form>
      {read && (
        <Policy
          inline
          close={() => setRead(false)}
          accept={({ readProof }) => {
            setProof(readProof);
            setRead(false);
          }}
        />
      )}
    </Frame>
  );
}

const qrSources = new Set(["bodian", "kugou", "kugou-concept", "qishui"]);
const connected = (item) => !!(item?.authenticated ?? item?.connected);

export function Platforms({
  user,
  logout,
  statuses,
  refresh,
  onOpen,
  onImport,
  onSiteLists,
  notify,
  changeSource,
}) {
  const { t, sourceLabel, prefs, update } = useUI();
  const [passwordMode, setPasswordMode] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [expanded, expand] = useState(""),
    [qr, setQr] = useState(null),
    [step, setStep] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(""),
    [confirm, setConfirm] = useState("");
  const generation = useRef(0);
  const [, refreshSites] = useState(0);
  const detail = useRef(null);
  useEffect(() => {
    if (!expanded && !confirm) return;
    const frame = requestAnimationFrame(() =>
      detail.current?.scrollIntoView({
        block: "nearest",
        behavior:
          document.documentElement.dataset.motion === "reduced"
            ? "instant"
            : "smooth",
      }),
    );
    return () => cancelAnimationFrame(frame);
  }, [expanded, confirm]);
  const providers = Object.keys(sources).slice(1);
  const sites = Object.fromEntries(
    ["qq", "netease"].map((id) => [id, load(siteKey(user.id, id), null)]),
  );
  const active = providers.filter(
    (id) =>
      (id === "qq" && sites[id]) ||
      connected(statuses.find((item) => item.id === id)),
  );
  const clear = () => {
    generation.current++;
    expand("");
    setQr(null);
    setStep("");
    setError("");
    setConfirm("");
    setBusy("");
  };
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function open(id) {
    clear();
    if (expanded === id) return;
    if (isNativeAndroid && ["qq", "netease"].includes(id)) {
      try {
        await phone("platform", { provider: id });
        await refresh();
        notify(t("平台已关联", "Account linked"));
      } catch (e) {
        notify(e.message);
      }
      return;
    }
    expand(id);
    if (qrSources.has(id)) await requestCode(id);
  }
  async function requestCode(id) {
    const version = ++generation.current;
    setStep("loading");
    setError("");
    setQr(null);
    try {
      const value = await api("/v1/mobile/platforms/" + id + "/qr", {});
      if (!value?.id || !value.image)
        throw Error(
          t("二维码未生成，请刷新", "No code. Refresh to try again."),
        );
      const image =
        id === "bodian" && !/^data:image\//i.test(value.image)
          ? await (
              await import("qrcode")
            ).default.toDataURL(value.image, { width: 256, margin: 3 })
          : value.image;
      if (version !== generation.current) return;
      setStep("waiting");
      setQr({ ...value, provider: id, image });
    } catch (e) {
      if (version === generation.current) {
        setError(e.message);
        setStep("error");
      }
    }
  }
  useEffect(() => {
    if (!qr) return;
    const version = generation.current;
    let stopped = false,
      timer,
      expiry;
    const valid = () => !stopped && version === generation.current;
    function expire() {
      if (!valid()) return;
      stopped = true;
      clearTimeout(timer);
      setStep("expired");
      setError("");
    }
    if (Number(qr.expires) > 0)
      expiry = setTimeout(expire, Math.max(0, qr.expires - Date.now()));
    async function poll() {
      if (!valid()) return;
      try {
        const result = await api(
          "/v1/mobile/platforms/" + qr.provider + "/poll",
          { id: qr.id },
        );
        if (!valid()) return;
        if (result.state === "connected") {
          clearTimeout(expiry);
          setStep("connected");
          await invalidateProvider(qr.provider);
          if (!valid()) return;
          const rows = await refresh();
          if (!valid()) return;
          if (!connected(rows?.find((item) => item.id === qr.provider))) {
            setStep("sync");
            setError(
              t(
                "已完成扫码，请刷新平台状态",
                "Scan complete. Refresh to confirm the connection.",
              ),
            );
            return;
          }
          update({ source: qr.provider });
          notify(sourceLabel(qr.provider) + t("已连接", " connected"));
          clear();
          return;
        }
        if (result.state === "expired") {
          expire();
          return;
        }
        if (!["scanned", "waiting"].includes(result.state))
          throw Error(
            t("授权已取消，请重新扫码", "Sign-in cancelled. Refresh the code."),
          );
        setStep(result.state);
        setError("");
        timer = setTimeout(poll, 1800);
      } catch (e) {
        if (!valid()) return;
        setError(e.message);
        if (e.retryable) {
          timer = setTimeout(poll, 3500);
          return;
        }
        clearTimeout(expiry);
        setStep("error");
      }
    }
    timer = setTimeout(poll, 1400);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(expiry);
    };
  }, [qr]);
  async function sync(id) {
    const version = generation.current;
    setBusy("sync");
    setError("");
    try {
      const rows = await refresh();
      if (generation.current !== version) return;
      if (id && rows) {
        if (connected(rows.find((x) => x.id === id))) {
          clear();
          notify(t("授权已同步", "Connection synced"));
        } else
          setError(t("还没有可同步的授权", "No existing authorization found"));
      }
    } finally {
      if (generation.current === version) setBusy("");
    }
  }
  async function disconnect(id) {
    setBusy("remove");
    setError("");
    try {
      if (statuses.find((row) => row.id === id)?.localSite) {
        await invoke("music_site", { provider: id, action: "clear" });
        localStorage.removeItem("mint2." + siteKey(user.id, id));
        refreshSites((v) => v + 1);
      } else {
        await api("/v1/mobile/platforms/" + id, undefined, "DELETE");
        await invalidateProvider(id, true);
      }
      await refresh();
      clear();
      if (prefs.source === id) changeSource("local");
    } catch (e) {
      setError(e.message || String(e));
      setBusy("");
    }
  }
  const stages = {
    loading: t("正在生成二维码…", "Creating code…"),
    waiting: t("请用手机扫码登录", "Scan with the mobile app"),
    scanned: t("已扫码，请在手机上确认", "Confirm on your phone"),
    expired: t("二维码已过期", "Code expired"),
    connected: t("正在同步账号…", "Syncing account…"),
    sync: t("等待平台确认", "Awaiting confirmation"),
    error: t("暂时无法连接", "Could not connect"),
  };
  return (
    <>
      {logout && (
        <div className="identity-row">
          {user.avatar ? (
            <img className="identity-avatar" src={user.avatar} alt="" />
          ) : (
            <span className="identity-avatar">
              <UserRound />
            </span>
          )}
          <div>
            <h2>{user.displayName || user.username}</h2>
            <p>
              {user.username && "@" + user.username}
              {user.bio && " · " + user.bio}
            </p>
            <button
              className="mint-change-password"
              type="button"
              disabled={!!busy}
              onClick={() => setPasswordMode("change")}
            >
              {t("修改密码", "Change password")}
            </button>
          </div>
          <button
            className="session-exit"
            disabled={!!busy}
            onClick={async () => {
              setBusy("logout");
              try {
                await logout();
              } finally {
                setBusy("");
              }
            }}
          >
            <LogOut size={16} />
            {t("退出登录", "Sign out")}
          </button>
        </div>
      )}
      {passwordMode && (
        <Dialog
          className="auth-sheet password-sheet"
          title={
            passwordMode === "change"
              ? t("修改薄荷密码", "Change password")
              : t("重置薄荷密码", "Reset password")
          }
          onClose={savingPassword ? null : () => setPasswordMode("")}
        >
          <PasswordForm
            key={passwordMode}
            change={passwordMode === "change"}
            onBusy={setSavingPassword}
            back={() => setPasswordMode("")}
            onForgot={
              passwordMode === "change"
                ? () => setPasswordMode("reset")
                : undefined
            }
            signedIn
          />
        </Dialog>
      )}
      <header className="platform-heading">
        <h2>{t("音乐平台", "Music services")}</h2>
        <span>
          {t("已连接", "Connected")} {active.length} / {providers.length}
        </span>
        <button disabled={!!busy} onClick={() => sync()}>
          <RefreshCw className={busy === "sync" ? "loading" : ""} size={15} />
          {t("刷新", "Refresh")}
        </button>
      </header>
      <div className="provider-list">
        {providers.map((id) => {
          const item = statuses.find((x) => x.id === id),
            linked = connected(item),
            isOpen = id === expanded,
            native = qrSources.has(id),
            selected = prefs.source === id;
          return (
            <div className="provider" key={id}>
              <div className="provider-row">
                <SourceIcon id={id} />
                <div className="provider-name">
                  <strong>
                    {sourceLabel(id)}
                    {membership(item) === "yes" && (
                      <small className="provider-vip">VIP</small>
                    )}
                  </strong>
                  <span className={linked ? "linked" : ""}>
                    {linked ? (
                      <>
                        <i />
                        {item.localSite
                          ? t("本机已连接", "Connected on this device")
                          : item.nickname ||
                            item.nickName ||
                            t("已连接", "Connected")}
                      </>
                    ) : native ? (
                      t("未连接", "Not connected")
                    ) : sites[id] && id === "qq" ? (
                      t("本机 · 已保存网页登录", "Website session saved")
                    ) : (
                      t("未连接", "Not connected")
                    )}
                  </span>
                </div>
                {linked ? (
                  <div className="provider-actions">
                    {!native && (
                      <button
                        aria-expanded={isOpen}
                        onClick={() => open(id)}
                        disabled={!!busy}
                      >
                        <ExternalLink size={14} />
                        {t("官网", "Website")}
                      </button>
                    )}
                    <button
                      disabled={!!busy}
                      className="service-use"
                      aria-pressed={selected}
                      onClick={() => changeSource(id)}
                    >
                      {selected ? (
                        <>
                          <Check size={15} />
                          {t("使用中", "In use")}
                        </>
                      ) : (
                        t("使用", "Use")
                      )}
                    </button>
                    {onImport && (
                      <button
                        className="import-liked"
                        disabled={!!busy}
                        onClick={() => onImport(id)}
                      >
                        <Heart size={15} />
                        {t("导入喜欢", "Import likes")}
                      </button>
                    )}
                    {onOpen && (
                      <button
                        className="service-lists"
                        disabled={!!busy}
                        onClick={() => onOpen(id)}
                      >
                        <ListMusic size={16} />
                        {t("平台歌单", "Playlists")}
                      </button>
                    )}
                    {logout && (
                      <button
                        className="disconnect"
                        disabled={!!busy}
                        aria-label={t("断开", "Disconnect ") + sourceLabel(id)}
                        title={t("断开", "Disconnect")}
                        onClick={() => {
                          clear();
                          setConfirm(confirm === id ? "" : id);
                        }}
                      >
                        <Unlink size={16} />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    className="provider-connect"
                    aria-expanded={isOpen}
                    disabled={!!busy}
                    onClick={() => open(id)}
                  >
                    {isOpen ? (
                      <>
                        <X size={15} />
                        {t("收起", "Close")}
                      </>
                    ) : native ? (
                      <>
                        <QrCode size={15} />
                        {t("扫码登录", "Scan code")}
                      </>
                    ) : (
                      <>
                        <ExternalLink size={15} />
                        {sites[id] && id === "qq"
                          ? t("网页歌单", "Web playlists")
                          : t("官网登录", "Website sign-in")}
                      </>
                    )}
                  </button>
                )}
              </div>
              {confirm === id && (
                <div className="service-detail service-confirm" ref={detail}>
                  <span>
                    {item.localSite
                      ? t(
                          "断开后会清除本机的网易云登录和网页歌单。",
                          "This clears NetEase sign-in and website playlists on this device.",
                        )
                      : t(
                          "断开后将停止同步该平台的歌单。",
                          "Disconnecting stops playlist sync.",
                        )}
                  </span>
                  <button disabled={!!busy} onClick={clear}>
                    {t("取消", "Cancel")}
                  </button>
                  <button
                    disabled={!!busy}
                    className="danger"
                    onClick={() => disconnect(id)}
                  >
                    {t("确认断开", "Disconnect")}
                  </button>
                  {error && (
                    <p role="alert" className="error">
                      {error}
                    </p>
                  )}
                </div>
              )}
              {isOpen && !native && (
                <div className="service-detail" ref={detail}>
                  <MusicSite
                    key={user.id + id}
                    provider={id}
                    owner={user.id}
                    connected={linked}
                    onLists={onSiteLists}
                    onChange={() => refreshSites((v) => v + 1)}
                    onClose={clear}
                    {...{ refresh, notify }}
                  />
                </div>
              )}
              {isOpen && native && !linked && (
                <div className="service-detail" ref={detail}>
                  {native && (
                    <div
                      className={
                        "code-frame" + (id === "qishui" ? " douyin-code" : "")
                      }
                    >
                      {qr && (
                        <img
                          alt={
                            sourceLabel(id) + t("登录二维码", " sign-in code")
                          }
                          src={qr.image}
                          onError={() => {
                            setQr(null);
                            setStep("error");
                            setError(
                              t("二维码加载失败", "Could not load the code"),
                            );
                          }}
                        />
                      )}
                      {[
                        "scanned",
                        "expired",
                        "loading",
                        "connected",
                        "error",
                      ].includes(step) && (
                        <span>
                          {step === "scanned" ? (
                            <Check />
                          ) : step === "expired" || step === "error" ? (
                            <RefreshCw />
                          ) : (
                            <LoaderCircle className="loading" />
                          )}
                        </span>
                      )}
                    </div>
                  )}
                  <div>
                    <strong role="status">
                      {id === "qishui" && step === "waiting"
                        ? t("请用抖音扫一扫", "Scan with Douyin")
                        : stages[step]}
                    </strong>
                    <p>
                      {id === "qishui"
                        ? t(
                            "在抖音中确认授权，关联汽水音乐",
                            "Confirm in Douyin to link Qishui Music",
                          )
                        : sourceLabel(id) + " App"}
                    </p>
                    {error && (
                      <p className="error" role="alert">
                        {error}
                      </p>
                    )}
                    {step === "sync" ? (
                      <button
                        className="link"
                        disabled={!!busy}
                        onClick={() => sync(id)}
                      >
                        {t("立即同步", "Sync now")}
                      </button>
                    ) : (
                      <button
                        className="link"
                        disabled={step === "loading" || step === "connected"}
                        onClick={() => requestCode(id)}
                      >
                        <RefreshCw size={14} />
                        {t("刷新二维码", "Refresh code")}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
