import { useEffect, useRef, useState } from "react";
import { Login, Platforms, Policy } from "./Account";
import { api, clearSession, desktop, hasSession } from "./platform";
import { checkNetease, setLocalNetease } from "./netease";
import { useUI } from "./ui";
import { LoaderCircle, CheckCircle2 } from "lucide-react";

export function GuideAccounts({ onVerified, onGuest }) {
  const { t, update } = useUI();
  const [phase, setPhase] = useState("checking");
  const [identity, setIdentity] = useState(null);
  const [rows, setRows] = useState([]);
  const [message, notify] = useState("");
  const generation = useRef(0);
  const statusRequest = useRef(0);
  const cloud = useRef([]);

  async function refresh(localOnly = false) {
    const request = ++statusRequest.current;
    try {
      if (!localOnly) {
        const result = await api("/v1/mobile/platforms");
        if (request !== statusRequest.current) return;
        if (!Array.isArray(result.platforms))
          throw Error(t("无法读取平台列表", "Invalid service list"));
        cloud.current = result.platforms;
      }
      const remote = cloud.current.find((x) => x.id === "netease");
      const site =
        desktop &&
        !(remote?.authenticated ?? remote?.connected) &&
        (await checkNetease());
      if (request !== statusRequest.current) return;
      setLocalNetease(!!site);
      const list = site
        ? [
            ...cloud.current.filter((x) => x.id !== "netease"),
            {
              id: "netease",
              localSite: true,
              authenticated: true,
              connected: true,
            },
          ]
        : cloud.current;
      setRows(list);
      notify("");
      return list;
    } catch (error) {
      if (request === statusRequest.current) {
        setRows(cloud.current);
        notify(error.message || String(error));
      }
    }
  }

  function verified(user) {
    setIdentity(user);
    setPhase("services");
    onVerified(user);
    refresh();
  }
  async function restore(account) {
    const id = ++generation.current;
    setPhase("checking");
    notify("");
    try {
      const signedIn = account || (await hasSession());
      if (id !== generation.current) return;
      if (!signedIn) return setPhase("signin");
      const [{ user }, legal] = await Promise.all([
        account ? { user: account } : api("/v1/auth/me"),
        api("/v1/legal/status"),
      ]);
      if (id !== generation.current) return;
      if (!user?.id)
        throw Error(t("请重新登录薄荷音乐", "Please sign in again"));
      if (legal.accepted) verified(user);
      else {
        setIdentity(user);
        setPhase("policy");
      }
    } catch (error) {
      if (id !== generation.current) return;
      if (error.status === 401) return setPhase("signin");
      notify(error.message || String(error));
      setPhase("retry");
    }
  }
  useEffect(() => {
    const expired = () => {
      generation.current++;
      statusRequest.current++;
      onVerified(null);
      setIdentity(null);
      cloud.current = [];
      setRows([]);
      setPhase("signin");
      notify(
        t("登录已过期，请重新登录", "Session expired. Please sign in again."),
      );
    };
    window.addEventListener("mint-session-expired", expired);
    restore();
    return () => {
      generation.current++;
      statusRequest.current++;
      window.removeEventListener("mint-session-expired", expired);
    };
  }, []);
  return (
    <div className="guide-access">
      {phase === "checking" && (
        <div className="guide-check" role="status">
          <LoaderCircle className="loading" size={19} />
          {t("正在检查登录状态", "Checking your account")}
        </div>
      )}
      {message && (
        <div role="status" className="guide-feedback">
          {message}
        </div>
      )}
      {phase === "retry" && (
        <button className="secondary" onClick={() => restore()}>
          {t("重试", "Retry")}
        </button>
      )}
      {phase === "signin" && <Login inline onSuccess={restore} />}
      {["signin", "retry"].includes(phase) && (
        <button
          type="button"
          className="secondary guest-start"
          onClick={onGuest}
        >
          {t("游客使用 · 仅本地音乐", "Continue as guest · Local only")}
        </button>
      )}
      {phase === "policy" && (
        <Policy
          close={async () => {
            await clearSession();
            setIdentity(null);
            setPhase("signin");
          }}
          accept={async (proof) => {
            const id = generation.current;
            await api("/v1/legal/accept", proof);
            if (id === generation.current) verified(identity);
          }}
        />
      )}
      {phase === "services" && (
        <div className="guide-platforms">
          <div className="guide-signed">
            <CheckCircle2 size={17} />
            {identity.displayName || identity.username} ·{" "}
            {t("已登录薄荷音乐", "Signed in to Mint Music")}
          </div>
          <Platforms
            user={identity}
            statuses={rows}
            refresh={refresh}
            notify={notify}
            changeSource={(source) => update({ source })}
          />
        </div>
      )}
    </div>
  );
}
