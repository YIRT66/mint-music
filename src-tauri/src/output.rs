use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicU64, Ordering},
        mpsc::{self, SyncSender},
        Arc, Mutex,
    },
    time::Duration,
};

struct Output {
    child: Child,
    device: String,
    info: Value,
    samples: Arc<AtomicU64>,
    sender: SyncSender<Vec<u8>>,
}
impl Drop for Output {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
#[derive(Default)]
pub struct AudioOutput(Mutex<Option<Output>>);

fn helper() -> Result<Command, String> {
    let path = std::env::current_exe()
        .map_err(|_| "无法定位主程序")?
        .with_file_name("MintAudio.exe");
    if !path.is_file() {
        return Err("缺少 MintAudio.exe，请把它放回薄荷音乐同一目录".into());
    }
    let mut cmd = Command::new(path);
    cmd.creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    Ok(cmd)
}
impl Output {
    fn start(device: String, capture: bool) -> Result<Self, String> {
        let mut child = helper()?
            .arg("--output")
            .arg(&device)
            .arg(if capture { "--minimized" } else { "--hidden" })
            .spawn()
            .map_err(|_| "无法启动 MintAudio.exe")?;
        let stdout = child.stdout.take().ok_or("无法连接音频进程")?;
        let mut input = child.stdin.take().ok_or("无法连接输出管道")?;
        let samples = Arc::new(AtomicU64::new(0));
        let count = samples.clone();
        let (tx, rx) = mpsc::sync_channel(1);
        std::thread::spawn(move || {
            let mut lines = BufReader::new(stdout).lines().map_while(Result::ok);
            if let Some(line) = lines.next() {
                if let Ok(info) = serde_json::from_str::<Value>(&line) {
                    let _ = tx.send(info);
                }
            }
            drop(tx);
            for line in lines {
                if let Ok(n) = line.parse() {
                    count.store(n, Ordering::Relaxed);
                }
            }
        });
        let Ok(info) = rx.recv_timeout(Duration::from_secs(6)) else {
            let _ = child.kill();
            let _ = child.wait();
            return Err("无法打开音频输出，请检查所选声卡是否在线".into());
        };
        let (sender, receiver) = mpsc::sync_channel::<Vec<u8>>(12);
        std::thread::spawn(move || {
            for packet in receiver {
                if input.write_all(&packet).is_err() {
                    break;
                }
            }
        });
        Ok(Self {
            child,
            device,
            info,
            samples,
            sender,
        })
    }
}
#[tauri::command]
pub async fn output_control(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AudioOutput>,
    action: String,
    device: Option<String>,
    capture: Option<bool>,
) -> Result<Value, String> {
    if window.label() != "main" {
        return Err("只允许主窗口设置声音".into());
    }
    if action == "list" {
        let result = helper()?
            .arg("--list")
            .output()
            .map_err(|_| "无法列出声卡")?;
        return serde_json::from_slice(&result.stdout).map_err(|_| "读取声卡列表失败".into());
    }
    let mut active = state.0.lock().map_err(|_| "输出进程不可用")?;
    if active
        .as_mut()
        .is_some_and(|p| !matches!(p.child.try_wait(), Ok(None)))
    {
        crate::diagnostics::log("output_exit");
        *active = None;
    }
    match action.as_str() {
        "stop" => *active = None,
        "start" | "restart" => {
            let device = device.unwrap_or_default();
            if device.len() > 1024 || device.contains('\0') {
                return Err("输出设备名称无效".into());
            }
            if action == "restart" || active.as_ref().is_none_or(|p| p.device != device) {
                let new = Output::start(device, capture.unwrap_or(false))?;
                *active = Some(new);
            }
        }
        "status" | "show" | "hide" => {}
        _ => return Err("未知音频指令".into()),
    }
    let Some(out) = active.as_ref() else {
        return Ok(Value::Null);
    };
    let mut value = out.info.clone();
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowThreadProcessId, IsWindowVisible, ShowWindowAsync, SW_HIDE, SW_RESTORE,
    };
    let hwnd = value["hwnd"].as_u64().unwrap_or(0) as usize as *mut std::ffi::c_void;
    let mut owner = 0;
    let visible = unsafe {
        let valid = !hwnd.is_null()
            && GetWindowThreadProcessId(hwnd, &mut owner) != 0
            && owner == out.child.id();
        if matches!(action.as_str(), "show" | "hide") {
            if !valid {
                return Err("捕获窗口不可用，请重新连接音频输出".into());
            }
            ShowWindowAsync(
                hwnd,
                if action == "show" {
                    SW_RESTORE
                } else {
                    SW_HIDE
                },
            );
        }
        valid && IsWindowVisible(hwnd) != 0
    };
    value["visible"] = json!(visible);
    if let Some(info) = value.as_object_mut() {
        info.remove("hwnd");
    }
    value["frames"] = json!(out.samples.load(Ordering::Relaxed));
    Ok(value)
}
// 二进制调用只接受固定长度的双声道采样块，不传 URL，也不开放监听端口。
#[tauri::command]
pub fn audio_packet(
    window: tauri::WebviewWindow,
    state: tauri::State<AudioOutput>,
    request: tauri::ipc::Request<'_>,
) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("音频数据格式有误".into());
    };
    if window.label() != "main" || bytes.len() != 8192 {
        return Err("无效音频数据".into());
    }
    let Ok(active) = state.0.try_lock() else {
        return Ok(());
    };
    let Some(out) = active.as_ref() else {
        return Err("独立音频进程尚未启动".into());
    };
    if matches!(
        out.sender.try_send(bytes.clone()),
        Err(mpsc::TrySendError::Disconnected(_))
    ) {
        return Err("音频输出已断开".into());
    }
    Ok(())
}
