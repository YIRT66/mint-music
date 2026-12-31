import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { api } from "./platform";
import { useUI } from "./ui";
import "./password.css";

function Secret({ name, label, current = false }) {
  const { t } = useUI();
  const [visible, show] = useState(false);
  return (
    <div className="password-line">
      <input
        name={name}
        type={visible ? "text" : "password"}
        aria-label={label}
        placeholder={label}
        required
        autoComplete={current ? "current-password" : "new-password"}
        minLength={current ? 1 : 10}
        maxLength={128}
      />
      <button
        type="button"
        aria-label={
          visible
            ? t("隐藏密码", "Hide password")
            : t("显示密码", "Show password")
        }
        aria-pressed={visible}
        onClick={() => show(!visible)}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}

export function PasswordForm({
  change = false,
  inline = false,
  signedIn = false,
  back,
  onBusy,
  onForgot,
}) {
  const { t } = useUI();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState(false);
  const [sent, setSent] = useState("");
  const [email, setEmail] = useState("");
  const [until, setUntil] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!until) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setUntil(0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until]);
  const address = email.trim().toLowerCase();
  async function submit(event, sending = false) {
    event.preventDefault();
    if (busy) return;
    const form = sending ? event.currentTarget.form : event.currentTarget;
    if (sending && (!form.elements.email.reportValidity() || seconds)) return;
    const { currentPassword, code, newPassword, confirm } = Object.fromEntries(
      new FormData(form),
    );
    setError("");
    if (!sending && newPassword !== confirm) {
      setError(t("两次输入的新密码不一致", "The passwords do not match."));
      return;
    }
    setBusy(sending ? "send" : "save");
    onBusy(true);
    try {
      if (sending) {
        const result = await api("/v1/auth/password-reset/code", {
          email: address,
        });
        setSent(address);
        setUntil(Date.now() + (result.retryAfter || 60) * 1000);
        form.elements.code.value = "";
        form.elements.code.focus();
      } else {
        if (change)
          await api("/v1/auth/change-password", {
            currentPassword,
            newPassword,
          });
        else
          await api("/v1/auth/password-reset", {
            email: address,
            code,
            newPassword,
          });
        setDone(true);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
      onBusy(false);
    }
  }
  const backLabel =
    change || signedIn ? t("取消", "Cancel") : t("返回登录", "Back to sign in");
  return (
    <form className="auth mint-password" onSubmit={submit}>
      {!inline && <img className="auth-mark" src="/mint.png" alt="" />}
      {inline && <strong>{t("重置薄荷密码", "Reset password")}</strong>}
      {done ? (
        <>
          <p role="status">
            {change
              ? t(
                  "密码已修改，其他设备已退出登录。",
                  "Password changed. Other devices were signed out.",
                )
              : t(
                  "密码已重置，请用用户名和新密码登录。",
                  "Sign in with your username and new password.",
                )}
          </p>
          <button type="button" className="primary" onClick={back}>
            {change || signedIn ? t("完成", "Done") : backLabel}
          </button>
        </>
      ) : (
        <>
          <p>
            {change
              ? t(
                  "修改后，这台设备将保持登录，其他设备需要重新登录。",
                  "This device will stay signed in. Others will need to sign in again.",
                )
              : t(
                  "填写注册薄荷账号时使用的邮箱。验证码 10 分钟内有效。",
                  "Enter your Mint account email. The code expires in 10 minutes.",
                )}
          </p>
          {change ? (
            <Secret
              current
              name="currentPassword"
              label={t("当前密码", "Current password")}
            />
          ) : (
            <>
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                maxLength={254}
                placeholder={t("注册邮箱", "Account email")}
                aria-label={t("注册邮箱", "Account email")}
                value={email}
                readOnly={!!busy}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
              />
              <div className="mint-code-row">
                <input
                  name="code"
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  aria-label={t("验证码", "Verification code")}
                  placeholder={t("6 位验证码", "6-digit code")}
                />
                <button
                  type="button"
                  disabled={!!busy || !!seconds}
                  onClick={(e) => submit(e, true)}
                >
                  {seconds
                    ? seconds + "s"
                    : busy === "send"
                      ? "…"
                      : t("获取验证码", "Send code")}
                </button>
              </div>
              {sent && sent === address && (
                <p role="status">
                  {t(
                    "若邮箱已绑定账号，请查收重置邮件，也可检查垃圾邮件。",
                    "If the email is registered, check your inbox and spam folder.",
                  )}
                </p>
              )}
            </>
          )}
          <Secret
            name="newPassword"
            label={t("新密码，至少 10 位", "New password, 10+ characters")}
          />
          <Secret
            name="confirm"
            label={t("再次输入新密码", "Confirm new password")}
          />
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" type="submit" disabled={!!busy}>
            {busy === "save"
              ? "…"
              : change
                ? t("确认修改", "Change password")
                : t("重置密码", "Reset password")}
          </button>
          <div className="mint-auth-links">
            <button
              type="button"
              disabled={!!busy}
              className="link"
              onClick={back}
            >
              {backLabel}
            </button>
            {onForgot && (
              <button
                type="button"
                className="link"
                disabled={!!busy}
                onClick={onForgot}
              >
                {t("忘记密码", "Forgot password?")}
              </button>
            )}
          </div>
        </>
      )}
    </form>
  );
}
