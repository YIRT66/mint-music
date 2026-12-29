use serde_json::{json, Value};
use std::{
    fs::{self, File, OpenOptions},
    io::Write,
    path::PathBuf,
    sync::{Mutex, OnceLock},
    time::{SystemTime, UNIX_EPOCH},
};
static ROOT: OnceLock<PathBuf> = OnceLock::new();
static MARKER: OnceLock<File> = OnceLock::new();
static LOCK: Mutex<()> = Mutex::new(());
fn time() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
pub fn log(event: &str) {
    let Some(root) = ROOT.get() else { return };
    let Ok(_guard) = LOCK.lock() else { return };
    let path = root.join("events.log");
    if fs::metadata(&path).is_ok_and(|m| m.len() > 128 * 1024) {
        let _ = fs::rename(&path, root.join("previous.log"));
    }
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "{} {}", time(), event);
    }
}
pub fn start(app: &tauri::AppHandle) {
    let Ok(dir) = crate::data_directory(app) else {
        return;
    };
    let root = dir.join("diagnostics");
    if fs::create_dir_all(&root).is_err() {
        return;
    }
    let _ = ROOT.set(root.clone());
    if let Ok(mut f) = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(root.join("running"))
    {
        if f.try_lock().is_ok() {
            if f.metadata().is_ok_and(|m| m.len() > 0) {
                log("unexpected")
            }
            let _ = f.write_all(b"1");
            let _ = f.sync_data();
            let _ = MARKER.set(f);
        }
    }
    let prev = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        log("panic");
        prev(info)
    }));
    log("start")
}
pub fn finish() {
    if let Some(marker) = MARKER.get() {
        let _ = marker.set_len(0);
        let _ = marker.sync_data();
    }
    log("clean")
}
#[tauri::command]
pub async fn diagnostics(
    window: tauri::WebviewWindow,
    action: String,
    event: Option<String>,
) -> Result<Value, String> {
    if window.label() != "main" {
        return Err("仅限主窗口".into());
    }
    let root = ROOT.get().ok_or("日志目录不可用")?;
    if action == "log" {
        match event.as_deref() {
            Some(
                s @ ("plugin" | "script" | "promise" | "render" | "stall" | "resume" | "audio"
                | "source" | "frame" | "net_connect" | "net_timeout" | "net_gateway" | "net_recovered"),
            ) => log(s),
            _ => return Err("未知事件".into()),
        }
        return Ok(Value::Null);
    }
    let _guard = LOCK.lock().map_err(|_| "日志繁忙")?;
    let mut list = Vec::new();
    for name in ["events.log", "previous.log"] {
        let path = root.join(name);
        if action == "clear" {
            if path.is_file() {
                fs::remove_file(path).map_err(|_| "清空日志失败")?
            }
            continue;
        }
        if action != "read" {
            return Err("未知操作".into());
        }
        if let Ok(text) = fs::read_to_string(path) {
            for line in text.lines().rev().take(250 - list.len()) {
                if let Some((stamp, event)) = line.split_once(' ') {
                    if let Ok(time) = stamp.parse::<u64>() {
                        list.push(json!({"time":time,"event":event}));
                    }
                }
            }
        }
    }
    Ok(Value::Array(list))
}
