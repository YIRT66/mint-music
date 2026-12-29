import { useEffect, useState, Component } from "react";
import { RefreshCw, Trash2, Download, Activity } from "lucide-react";
import { report, logs, descriptions } from "./diagnostics";
import { useUI } from "./ui";

export class Recovery extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    report("render");
  }
  render() {
    return this.state.failed ? (
      <main className="recovery">
        <Activity />
        <h1>界面显示异常</h1>
        <p>本地已记录异常类型，重新载入不会清空资料。</p>
        <button className="primary" onClick={() => location.reload()}>
          重新载入
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}
export function Diagnostics() {
  const { t } = useUI();
  const [rows, setRows] = useState([]),
    [error, setError] = useState(false);
  async function read(action) {
    try {
      setRows(await logs(action));
      setError(false);
    } catch {
      setError(true);
    }
  }
  useEffect(() => {
    read();
  }, []);
  const label = (id) => (descriptions[id] ? t(...descriptions[id]) : id);
  function download() {
    const blob = new Blob(
      [
        rows
          .map(
            (row) => new Date(row.time).toISOString() + "  " + label(row.event),
          )
          .join("\n"),
      ],
      { type: "text/plain;charset=utf-8" },
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "Mint-diagnostics.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  }
  return (
    <section className="log-panel">
      <p className="muted">
        {t(
          "仅在本机记录时间和事件类型。异常中断也可能由断电或强制结束进程引起。",
          "Stored locally. Forced shutdowns can also cause unexpected exits.",
        )}
      </p>
      <div className="log-actions">
        <button onClick={() => read()}>
          <RefreshCw size={15} />
          {t("刷新", "Refresh")}
        </button>
        <button disabled={!rows.length} onClick={download}>
          <Download size={15} />
          {t("导出日志", "Export")}
        </button>
        <button disabled={!rows.length} onClick={() => read("clear")}>
          <Trash2 size={15} />
          {t("清空", "Clear")}
        </button>
      </div>
      {error ? (
        <p role="alert">{t("无法读取日志", "Cannot read log")}</p>
      ) : rows.length === 0 ? (
        <p>{t("暂无记录", "No events")}</p>
      ) : (
        rows.map(({ time, event }, i) => (
          <div className="log-line" key={time + "-" + i}>
            <i data-event={event} />
            <span>{label(event)}</span>
            <time>{new Date(time).toLocaleString()}</time>
          </div>
        ))
      )}
    </section>
  );
}
