import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useMemo, useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { editionKey } from "./pvAuto.mjs";
import {
  Sparkles,
  Check,
  LoaderCircle,
  Shuffle,
  RotateCcw,
} from "lucide-react";
import { useUI } from "./ui";
import { load, save } from "./core.mjs";
import { desktop, api } from "./platform";
import {
  songFeatures,
  readAutoPlan,
  instruction,
  parsePlan,
  planKey,
  requestPayload,
} from "./pvDirection.mjs";

const plansBySong = new Map();
export function useDirection(track, lines, enabled) {
  const { prefs } = useUI();
  const key = useMemo(
    () => planKey(track, lines),
    [track.id, track.provider, lines],
  );
  const [online, setOnline] = useState(null);
  const automatic =
    enabled && prefs.stageDirector === "cloud" && prefs.stageScene === "auto";
  const cacheKey = key + ":" + Math.round(track.duration || 0);
  useEffect(() => {
    if (!automatic || plansBySong.has(cacheKey)) return;
    const control = new AbortController();
    let follow;
    const timer = setTimeout(
      async () => {
        const { positions, body } = songFeatures(track, lines);
        try {
          const query = async (attempt) => {
            if (control.signal.aborted) return;
            try {
              const response = await api(
                "/v1/mobile/stage/direct",
                attempt ? { ...body, format: 3 } : body,
                "POST",
                control.signal,
              );
              if (control.signal.aborted) return;
              const plan = readAutoPlan(response, positions);
              const pending = !!response.pending && attempt < 6;
              const result = {
                cacheKey,
                plan,
                pending,
                deep: response.engine === "deepseek",
              };
              if (!pending && result.deep) {
                if (plansBySong.size >= 48)
                  plansBySong.delete(plansBySong.keys().next().value);
                plansBySong.set(cacheKey, result);
              }
              setOnline((old) =>
                attempt && pending && old?.cacheKey === cacheKey ? old : result,
              );
              if (pending)
                follow = setTimeout(
                  () => query(attempt + 1),
                  [2600, 3700, 4900, 5600, 6400, 7000][attempt],
                );
            } catch {
              if (!control.signal.aborted)
                setOnline((old) => ({
                  cacheKey,
                  failed: true,
                  plan: old?.cacheKey === cacheKey ? old.plan : null,
                }));
            }
          };
          await query(0);
        } catch {
          if (!control.signal.aborted) setOnline({ cacheKey, failed: true });
        }
      },
      lines.length ? 180 : 1150,
    );
    return () => {
      clearTimeout(timer);
      clearTimeout(follow);
      control.abort();
    };
  }, [automatic, cacheKey]);
  const result = automatic
    ? plansBySong.get(cacheKey) ||
      (online?.cacheKey === cacheKey ? online : null)
    : null;
  const cloud = result?.plan;
  const status = !automatic
    ? "idle"
    : result?.failed
      ? "offline"
      : result?.deep
        ? "deepseek"
        : result?.pending || !cloud
          ? "pending"
          : "ready";
  const [plans, setPlans] = useState(() => {
    const data = load("stage-plans", []);
    return Array.isArray(data)
      ? data.filter((row) => typeof row?.key === "string").slice(0, 32)
      : [];
  });
  const plan = useMemo(() => {
    const cached = plans.find((item) => item.key === key);
    if (cached)
      try {
        return parsePlan(JSON.stringify(cached.plan), lines);
      } catch {
        return null;
      }
    return null;
  }, [plans, key, lines]);
  function remember(plan) {
    const next = plans.filter((r) => r.key !== key);
    if (plan) next.unshift({ key, plan });
    const data = next.slice(0, 32);
    save("stage-plans", data);
    setPlans(data);
  }
  return { key, plan, remember, cloud, status };
}
async function generate(values, signal) {
  if (desktop) return invoke("stage_direction", values);
  const url = new URL(values.endpoint);
  if (
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname)
      )) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("请填写 HTTPS 或本机服务地址");
  url.pathname = url.pathname.replace(/\/+$/, "");
  if (!url.pathname.endsWith("/chat/completions"))
    url.pathname = url.pathname.replace(/\/+$/, "") + "/chat/completions";
  const res = await fetch(url, {
    method: "POST",
    signal,
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: {
      "Content-Type": "application/json",
      ...(values.apiKey ? { Authorization: "Bearer " + values.apiKey } : {}),
    },
    body: JSON.stringify({
      model: values.model,
      stream: false,
      max_tokens: 2000,
      messages: [
        { role: "system", content: instruction },
        { role: "user", content: values.query },
      ],
    }),
  });
  if (!res.ok) throw Error("模型请求失败 · HTTP " + res.status);
  const result = await res.json();
  return result.choices?.[0]?.message?.content;
}
export function StageDirector({ direction, track, lines, apply }) {
  const { prefs, t, update } = useUI();
  const config = load("stage-model", load("smart-search", {}));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const active =
    prefs.stageDirector === "model" && !direction.plan
      ? "local"
      : prefs.stageDirector;
  const editionId = editionKey(track);
  const edition = prefs.stageEditions?.[editionId] || 0;
  function changeCut(next) {
    const keep = Object.entries(prefs.stageEditions || {})
      .filter(([k]) => k !== editionId)
      .slice(-63);
    if (next) keep.push([editionId, next]);
    update({
      stageEditions: Object.fromEntries(keep),
      stageScene: "auto",
      stageDirector: active,
    });
  }
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function run(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort("timeout"), 66000);
    setBusy(true);
    setError("");
    try {
      const values = {
        endpoint: data.endpoint.trim(),
        model: data.model.trim(),
        apiKey: data.apiKey.trim(),
        query: requestPayload(track, lines, data.style),
        instruction,
      };
      const result = await generate(values, controller.signal);
      if (controller.signal.aborted) return;
      const plan = parsePlan(result, lines);
      save("stage-model", { endpoint: values.endpoint, model: values.model });
      direction.remember(plan);
      form.elements.apiKey.value = "";
      apply("model");
    } catch (err) {
      if (!controller.signal.aborted)
        setError(
          err instanceof TypeError
            ? t(
                "连接失败，请检查模型地址和浏览器跨域设置。",
                "Check endpoint and CORS settings.",
              )
            : String(err?.message || err),
        );
    } finally {
      clearTimeout(timer);
      if (controller.signal.reason === "timeout")
        setError(t("模型响应超时，请稍后重试。", "Model timed out."));
      if (pending.current === controller) setBusy(false);
    }
  }
  return (
    <div className="pv-director">
      <SlidingGroup className="pv-options">
        {[
          ["cloud", "自动", "Auto"],
          ["local", "仅本机", "Local"],
          ["off", "关闭", "Off"],
          ...(direction.plan ? [["model", "歌曲分镜", "Song plan"]] : []),
        ].map(([id, zh, en]) => (
          <button
            disabled={busy}
            key={id}
            aria-pressed={id === active}
            onClick={() => apply(id)}
          >
            {t(zh, en)}
          </button>
        ))}
      </SlidingGroup>
      <p>
        {active === "cloud"
          ? t(
              "DeepSeek 为每首歌选择场景、字体和运镜。只发送情绪分值、句速等数字特征，音频和歌词留在本机。",
              "DeepSeek selects scenes, type and motion from numeric features. Audio and lyrics stay on your device.",
            )
          : active === "off"
            ? t(
                "按固定顺序切换画面，不调用模型。",
                "Use the built-in sequence without AI.",
              )
            : active === "model"
              ? t(
                  "这首歌使用已保存的分镜，其他歌曲在本机分析。",
                  "Saved direction for this song. Other songs use local analysis.",
                )
              : t(
                  "本机根据歌词匹配画面，全程离线。",
                  "Classify lyrics and direct scenes entirely offline.",
                )}
      </p>
      {["local", "cloud"].includes(active) && (
        <div className="pv-remix">
          <button onClick={() => changeCut(edition + 1)}>
            <Shuffle size={16} />
            {t("换一版分镜", "New arrangement")}
          </button>
          {edition > 0 && (
            <button onClick={() => changeCut(0)}>
              <RotateCcw size={15} />
              {t("原版", "Original")}
            </button>
          )}
          <button
            onClick={() =>
              update({
                stageScene: "auto",
                stageDirector: active,
                stageArtwork: "auto",
                stageFace: "auto",
                stageLayout: "auto",
                stageInterlude: "auto",
                stageEffects: {},
                stageCamera: "auto",
                stageRoute: "auto",
                stageDistance: "auto",
                stageMotion: "auto",
                stageCameraStrength: 100,
                stageStrength: 100,
                ...(prefs.stagePalette === "custom"
                  ? { stagePalette: "midnight" }
                  : {}),
              })
            }
          >
            {t("全部跟随分镜", "Follow all cues")}
          </button>
        </div>
      )}
      {direction.plan && (
        <div className="pv-saved">
          <div>
            {direction.plan.map((s) => (
              <i key={s.row} style={{ background: s.color }} />
            ))}
          </div>
          <span>
            {direction.plan.length} {t("段分镜", "shots")}
          </span>
          <button
            disabled={busy}
            onClick={() => {
              direction.remember(null);
              if (active === "model") update({ stageDirector: "local" });
            }}
          >
            {t("移除", "Remove")}
          </button>
        </div>
      )}
      <details className="pv-advanced">
        <summary>{t("高级 · 自定义模型", "Advanced · Custom model")}</summary>
        <form onSubmit={run}>
          <h3>{t("用大模型编排这首歌", "Direct this song with a model")}</h3>
          <input
            name="style"
            maxLength={200}
            aria-label={t("导演要求", "Direction")}
            placeholder={t(
              "例如，主歌用水墨，副歌用冷色光束",
              "Describe the look of the verse and chorus",
            )}
          />
          <input
            required
            name="endpoint"
            aria-label={t("接口地址", "API URL")}
            type="url"
            maxLength={2048}
            defaultValue={config.endpoint || "http://127.0.0.1:11434/v1"}
          />
          <input
            required
            name="model"
            aria-label={t("模型名", "Model")}
            placeholder={t("模型名", "Model")}
            maxLength={150}
            defaultValue={config.model || ""}
          />
          <input
            type="password"
            name="apiKey"
            autoComplete="off"
            aria-label={t("API 密钥", "API key")}
            placeholder={t("API 密钥，仅本次使用", "API key · not saved")}
          />
          <p>
            {t(
              "点击生成会将歌名、歌词样本和要求发给所填接口。仅在本机保存分镜，切歌不会自动发送。",
              "Generate sends the title, lyric samples and direction to this endpoint only once. Plans stay on this device.",
            )}
          </p>
          {!lines.some((l) => !l.credit && l.text.trim()) && (
            <p>{t("请先在歌词列表中导入歌词。", "Import lyrics first.")}</p>
          )}
          {error && <p role="alert">{error}</p>}
          <button
            className="pv-generate"
            disabled={busy || !lines.some((l) => !l.credit && l.text.trim())}
          >
            {busy ? (
              <LoaderCircle className="pv-busy" size={16} />
            ) : direction.plan ? (
              <Check size={16} />
            ) : (
              <Sparkles size={16} />
            )}
            {busy
              ? t("正在编排…", "Directing…")
              : direction.plan
                ? t("重新生成分镜", "Regenerate")
                : t("生成并应用", "Generate and apply")}
          </button>
        </form>
      </details>
    </div>
  );
}
