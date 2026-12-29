import { useState, useEffect, useRef } from "react";
import { Puzzle, Plus, Trash2, ChevronRight, Check } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { desktop, readData, writeData, deleteData } from "./platform";
import { useUI } from "./ui";
import { permissions, decodePlugin, metadata, checkCall } from "./plugins.mjs";
import { searchPage } from "./cache";
import { report } from "./diagnostics";
const key = "mint.plugins.v1";
export function SingleInstance({ notify }) {
  const { t } = useUI(),
    [enabled, set] = useState(true),
    [busy, wait] = useState(true);
  useEffect(() => {
    if (desktop)
      invoke("single_instance")
        .then(set)
        .catch((e) => notify(String(e)))
        .finally(() => wait(false));
  }, []);
  return desktop ? (
    <button
      className="toggle-line"
      disabled={busy}
      role="switch"
      aria-checked={enabled}
      onClick={async () => {
        wait(true);
        try {
          set(await invoke("single_instance", { enabled: !enabled }));
        } catch (e) {
          notify(String(e));
        } finally {
          wait(false);
        }
      }}
    >
      {t("仅允许运行一个窗口", "Allow only one instance")}
      <span className="switch" />
    </button>
  ) : null;
}
export function usePlugins(host) {
  const [list, setList] = useState([]),
    [panels, show] = useState({}),
    [failed, fail] = useState({}),
    [ready, setReady] = useState(false);
  const latest = useRef(host);
  latest.current = host;
  const ports = useRef(new Map());
  useEffect(() => {
    let live = true;
    readData(key)
      .then((rows) => {
        if (live) {
          setList(
            (rows || []).map((p) => ({
              ...decodePlugin(JSON.stringify(p)),
              enabled: p.enabled === true,
            })),
          );
          setReady(true);
        }
      })
      .catch(() => host.notify("插件清单读取失败"));
    return () => {
      live = false;
    };
  }, []);
  async function save(next) {
    await writeData(key, next);
    setList(next);
  }
  const emit = (id, event, value) =>
    ports.current.get(id)?.postMessage({ event, value });
  const { player } = host;
  useEffect(() => {
    for (const p of list)
      if (p.enabled && p.permissions.includes("metadata"))
        emit(p.id, "change", {
          current: metadata(player.current),
          playing: player.playing,
        });
  }, [player.current, player.playing, list]);
  return { list, save, latest, ports, show, panels, failed, fail, ready, emit };
}
export function PluginHost({ plugin: p, plugins, scope }) {
  const frame = useRef();
  useEffect(() => {
    const { port1, port2 } = new MessageChannel();
    let active = true,
      loaded = false;
    const { latest, ports, show, fail } = plugins;
    const node = frame.current;
    const records = new Map();
    const storage = "mint.plugin.data." + p.id;
    const controller = new AbortController();
    function stop() {
      active = false;
      controller.abort();
      port1.close();
      ports.current.delete(p.id);
      show((old) => {
        const next = { ...old };
        delete next[p.id];
        return next;
      });
    }
    const fault = () => {
      if (!active) return;
      stop();
      node.src = "about:blank";
      fail((v) => ({ ...v, [p.id]: true }));
      report("plugin");
    };
    fail((v) => ({ ...v, [p.id]: false }));
    let timer = setTimeout(fault, 11000);
    const load = () => {
      if (active && !loaded) {
        loaded = true;
        node.contentWindow.postMessage(p.code, "*", [port2]);
      }
    };
    node.addEventListener("load", load);
    node.src = "/mint-host.html";
    let last = 0;
    async function call(method, [arg, extra]) {
      const { player, search, likes, like, index, prefs, go, update, notify } =
        latest.current;
      const state = () => ({
        current: metadata(player.current),
        playing: player.playing,
        seconds: player.audio.currentTime,
      });
      const known = (id) =>
        records.get(id) ||
        (p.permissions.includes("metadata") && player.current?.id === id
          ? player.current
          : null);
      const pack = (rows) =>
        rows.slice(0, 200).map((r) => {
          records.set(r.id, r);
          if (records.size > 600) records.delete(records.keys().next().value);
          return metadata(r);
        });
      const number = (n, min, max) => {
        if (!Number.isFinite(n) || n < min || n > max) throw Error();
        return n;
      };
      switch (method) {
        case "state":
          return state();
        case "toggle":
          player.toggle();
          break;
        case "previous":
          player.skip(-1);
          break;
        case "next":
          player.skip(1);
          break;
        case "seek":
          player.audio.currentTime = number(arg, 0, player.audio.duration || 0);
          break;
        case "play":
        case "enqueue":
        case "like": {
          const row = known(arg);
          if (!row) throw Error();
          if (method === "like") like(row);
          else if (method === "play") player.play(row);
          else player.enqueue(row, extra === true);
          break;
        }
        case "queue":
          return pack(player.queue);
        case "favorites":
          return pack(likes);
        case "find":
          return pack(await search.find(String(arg).slice(0, 120), 50));
        case "search": {
          if (Date.now() - last < 800) throw Error();
          last = Date.now();
          const term = String(arg || "")
            .trim()
            .slice(0, 120);
          if (!term) return [];
          return pack(
            prefs.source === "local"
              ? await search.find(term, 50)
              : (
                  await searchPage(
                    prefs.source,
                    term,
                    0,
                    false,
                    controller.signal,
                  )
                ).music || [],
          );
        }
        case "navigate":
          if (
            ![
              "home",
              "radio",
              "liked",
              "recent",
              "local",
              "features",
              "settings",
              "library",
              "bili",
            ].includes(arg)
          )
            throw Error();
          go(arg);
          break;
        case "configure":
          if (arg === "speed") update({ speed: number(extra, 0.5, 2) });
          else if (arg === "volume") update({ volume: number(extra, 0, 1) });
          else if (arg === "mode" && ["list", "one", "shuffle"].includes(extra))
            update({ mode: extra });
          else throw Error();
          break;
        case "notify":
          notify(p.name + " · " + String(arg).slice(0, 100));
          break;
        case "get":
          return await readData(storage);
        case "set":
          await writeData(storage, JSON.parse(JSON.stringify(arg)));
          break;
        case "render": {
          const text = String(arg.text || "").slice(0, 1600),
            buttons = (arg.buttons || [])
              .slice(0, 10)
              .map((b) => String(b).slice(0, 40));
          show((v) => ({ ...v, [p.id]: { text, buttons } }));
          break;
        }
      }
      return true;
    }
    port1.onmessage = async ({ data }) => {
      if (!active) return;
      if (data?.fault) return fault();
      if (data?.ready) {
        clearTimeout(timer);
        ports.current.set(p.id, port1);
        if (p.permissions.includes("metadata"))
          port1.postMessage({
            event: "change",
            value: await call("state", []),
          });
        return;
      }
      try {
        checkCall(p, data);
        const result = await call(data.method, data.args);
        if (active) port1.postMessage({ id: data.id, result });
      } catch {
        if (active)
          port1.postMessage({ id: data?.id, error: "操作失败或未授权" });
      }
    };
    return () => {
      clearTimeout(timer);
      node.removeEventListener("load", load);
      stop();
    };
  }, [p, scope]);
  return <iframe hidden sandbox="allow-scripts" title={p.name} ref={frame} />;
}
export function PluginPanel({ plugins, id }) {
  const p = plugins.list.find((x) => x.id === id && x.enabled),
    panel = plugins.panels[id];
  return (
    <div className="plugin-panel">
      <h1>{p?.name || "插件"}</h1>
      <p>
        {!p
          ? "插件已停用"
          : plugins.failed[id]
            ? "插件加载失败，请在设置中停用后重试"
            : panel?.text || "正在等待插件内容…"}
      </p>
      {p &&
        panel?.buttons.map((name, i) => (
          <button key={i} onClick={() => plugins.emit(id, "action", i)}>
            {name}
          </button>
        ))}
    </div>
  );
}
export function PluginSettings({ plugins, notify, go }) {
  const { list, save, failed, ready } = plugins;
  const { prefs, update } = useUI();
  const hidden = prefs.hiddenPlugins || [];
  const input = useRef(),
    [pending, set] = useState(null),
    [remove, confirm] = useState(null),
    [busy, lock] = useState(false);
  async function install(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      if (f.size > 524288) throw Error("插件不能超过 512 KB");
      set(decodePlugin(await f.text()));
    } catch (e) {
      notify(e.message);
    }
  }
  async function change(next, removed) {
    lock(true);
    try {
      await save(next);
      if (removed) await deleteData("mint.plugin.data." + removed);
      set(null);
      confirm(null);
    } catch {
      notify("保存插件失败，请检查本地存储");
    } finally {
      lock(false);
    }
  }
  const grants = (p) =>
    p.permissions.map((x) => permissions[x]).join("、") || "无额外权限";
  return (
    <section className="plugin-settings">
      <input hidden ref={input} type="file" accept=".json" onChange={install} />
      <div className="nav-edit-head">
        <strong>已安装 · {list.length}</strong>
        <button disabled={!ready || busy} onClick={() => input.current.click()}>
          <Plus size={16} />
          安装本地插件
        </button>
      </div>
      <p className="muted">
        选择 .mint.json 文件。请核对来源和权限，仅启用你信任的插件。
      </p>
      {pending && (
        <div className="plugin-card">
          <h3>
            {pending.name} · {pending.version}
          </h3>
          <p>{pending.description}</p>
          <p>申请权限 · {grants(pending)}</p>
          <button
            disabled={busy}
            onClick={() =>
              change([...list.filter((x) => x.id !== pending.id), pending])
            }
          >
            <Check size={16} />
            {list.some((x) => x.id === pending.id)
              ? "替换并停用旧版"
              : "确认安装"}
          </button>
          <button onClick={() => set(null)}>取消</button>
        </div>
      )}
      {list.map((p) => (
        <div className="plugin-card" key={p.id}>
          <div className="nav-edit-head">
            <Puzzle size={18} />
            <strong>{p.name}</strong>
            <small>{p.version}</small>
            <button
              className="push"
              role="switch"
              aria-checked={p.enabled}
              disabled={busy}
              onClick={() =>
                change(
                  list.map((x) =>
                    x === p ? { ...x, enabled: !x.enabled } : x,
                  ),
                )
              }
            >
              {p.enabled ? "已启用" : "启用"}
            </button>
          </div>
          <p>{p.description}</p>
          <p className="muted">{grants(p)}</p>
          {failed[p.id] && p.enabled && (
            <p role="alert">运行异常，已停止。请停用后重新启用。</p>
          )}
          {p.enabled && plugins.panels[p.id] && (
            <button
              onClick={() =>
                update({
                  hiddenPlugins: hidden.includes(p.id)
                    ? hidden.filter((id) => id !== p.id)
                    : [...hidden, p.id],
                })
              }
            >
              {hidden.includes(p.id) ? "添加到侧栏" : "从侧栏移除"}
            </button>
          )}
          {p.enabled && plugins.panels[p.id] && (
            <button onClick={() => go("plugin", p.id)}>
              打开面板
              <ChevronRight size={15} />
            </button>
          )}
          {remove === p.id ? (
            <>
              <button
                disabled={busy}
                onClick={() =>
                  change(
                    list.filter((x) => x !== p),
                    p.id,
                  )
                }
              >
                卸载并删除插件数据
              </button>
              <button onClick={() => confirm(null)}>取消</button>
            </>
          ) : (
            <button onClick={() => confirm(p.id)}>
              <Trash2 size={14} />
              卸载
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
