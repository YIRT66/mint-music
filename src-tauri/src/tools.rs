use serde_json::{json, Value};
use std::{
    ptr::null_mut,
    sync::{mpsc, Mutex},
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, State};
use windows_sys::Win32::UI::{
    Input::KeyboardAndMouse::{
        RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT,
    },
    WindowsAndMessaging::{PeekMessageW, MSG, PM_REMOVE, WM_HOTKEY},
};

#[derive(Default)]
pub struct Shortcuts(Mutex<Option<(mpsc::Sender<()>, thread::JoinHandle<()>)>>);
#[tauri::command]
pub fn global_keys(
    app: AppHandle,
    window: tauri::WebviewWindow,
    state: State<Shortcuts>,
    enabled: bool,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("请在主窗口设置".into());
    }
    let mut control = state.0.lock().unwrap();
    if let Some((cancel, thread)) = control.take() {
        let _ = cancel.send(());
        let _ = thread.join();
    }
    if !enabled {
        return Ok(());
    }
    let (cancel, rx) = mpsc::channel();
    let (ready, result) = mpsc::channel();
    let job = thread::spawn(move || unsafe {
        let mut count = 0;
        for (i, vk) in [0x25_u32, 0x20, 0x27].into_iter().enumerate() {
            if RegisterHotKey(
                null_mut(),
                101 + i as i32,
                MOD_CONTROL | MOD_ALT | MOD_NOREPEAT,
                vk,
            ) == 0
            {
                break;
            }
            count += 1;
        }
        let _ = ready.send(count == 3);
        if count == 3 {
            let mut msg: MSG = std::mem::zeroed();
            while rx.recv_timeout(Duration::from_millis(40)) == Err(mpsc::RecvTimeoutError::Timeout)
            {
                while PeekMessageW(&mut msg, null_mut(), WM_HOTKEY, WM_HOTKEY, PM_REMOVE) != 0 {
                    let _ = app.emit_to("main", "mint-shortcut", msg.wParam as i32 - 102);
                }
            }
        }
        for i in 0..count {
            UnregisterHotKey(null_mut(), 101 + i);
        }
    });
    if result.recv().unwrap_or(false) {
        *control = Some((cancel, job));
        Ok(())
    } else {
        let _ = job.join();
        Err("组合键已被其他程序占用".into())
    }
}

// 仅在用户点击搜索时发送查询，模型输出只作为普通搜索词。
#[tauri::command]
pub async fn smart_search(
    window: tauri::WebviewWindow,
    endpoint: String,
    model: String,
    query: String,
    api_key: String,
) -> Result<String, String> {
    if window.label() != "main" || query.chars().count() > 300 || model.len() > 150 {
        return Err("请检查搜索内容或模型名".into());
    }
    let mut url = reqwest::Url::parse(&endpoint).map_err(|_| "地址格式不正确")?;
    if !(url.scheme() == "https"
        || (url.scheme() == "http" && matches!(url.host_str(), Some("127.0.0.1" | "localhost"))))
        || url.password().is_some()
        || !url.username().is_empty()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("请填写 HTTPS 地址或本机服务地址".into());
    }
    if !url.path().ends_with("/chat/completions") {
        url.set_path(&format!(
            "{}/chat/completions",
            url.path().trim_end_matches('/')
        ))
    }
    let http = reqwest::Client::builder()
        .timeout(Duration::from_secs(24))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "无法初始化服务")?;
    let mut request=http.post(url).json(&json!({"model":model,"stream":false,"max_tokens":80,"messages":[{"role":"system","content":"根据用户对音乐的描述，给出最可能的一首歌的歌名和歌手，用空格分隔，只输出搜索关键词。"},{"role":"user","content":query}]}));
    if !api_key.is_empty() {
        request = request.bearer_auth(api_key)
    }
    let result: Value = request
        .send()
        .await
        .map_err(|_| "无法连接搜索引擎")?
        .error_for_status()
        .map_err(|e| {
            format!(
                "服务请求失败 {}",
                e.status().map(|s| s.to_string()).unwrap_or_default()
            )
        })?
        .json()
        .await
        .map_err(|_| "无法读取搜索建议")?;
    result["choices"][0]["message"]["content"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(150).collect())
        .ok_or_else(|| "未得到搜索关键词".to_string())
}
