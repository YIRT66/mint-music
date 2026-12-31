//! 官网授权只在对应账号的独立 WebView 内使用。页面地址和请求动作均固定。
use crate::{service::Service, streams::Streams};
use serde_json::{json, Value};
use std::{
    sync::{mpsc, Mutex},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
static CREATING: Mutex<()> = Mutex::new(());
pub fn label(profile: &str, provider: &str) -> String {
    format!("music-site-data-{provider}-{profile}")
}
fn webview(app: &AppHandle, profile: &str, provider: &str) -> Result<WebviewWindow, String> {
    let (origin, title) = match provider {
        "qq" => ("https://y.qq.com", "薄荷音乐 · QQ 音乐会话"),
        "netease" => ("https://music.163.com", "薄荷音乐 · 网易云会话"),
        _ => return Err("不支持的本机音源".into()),
    };
    let _lock = CREATING.lock().map_err(|_| "无法初始化本机音源")?;
    let key = label(profile, provider);
    if let Some(site) = app.get_webview_window(&key) {
        return Ok(site);
    }
    let dir = crate::data_directory(app)
        .map_err(|_| "用户目录不可用")?
        .join("music-sites")
        .join(profile)
        .join(provider);
    if !dir.is_dir() {
        return Err("未在本机登录此音源".into());
    }
    WebviewWindowBuilder::new(app, &key, WebviewUrl::External(origin.parse().unwrap()))
        .title(title)
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .data_directory(dir)
        .on_navigation(move |url| url.origin().ascii_serialization() == origin)
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .on_download(|_, _| false)
        .build()
        .map_err(|_| "本机音源会话启动失败，请关闭其他版本后重试".into())
}
fn evaluate(view: &WebviewWindow, script: &str) -> Result<Value, String> {
    let (tx, rx) = mpsc::sync_channel(1);
    view.eval_with_callback(script, move |v| {
        let _ = tx.try_send(v);
    })
    .map_err(|_| "网易云页面已关闭")?;
    let raw = rx
        .recv_timeout(Duration::from_secs(3))
        .map_err(|_| "网易云页面暂时没有响应")?;
    if raw.len() > 4_000_000 {
        return Err("网易云返回的数据过大".into());
    }
    Ok(serde_json::from_str(&raw).unwrap_or(Value::Null))
}
fn input(action: &str, id: &str, query: &str, page: u32) -> Result<Value, String> {
    match action {
        "status" | "discover" | "recommend" | "library" => {}
        "details"
            if id.len() <= 1900
                && id.split(',').count() <= 100
                && id.split(',').all(|v| {
                    !v.is_empty() && v.len() <= 18 && v.bytes().all(|b| b.is_ascii_digit())
                }) => {}
        "played"
            if (5..=86400).contains(&page)
                && !id.is_empty()
                && id.len() <= 18
                && id.bytes().all(|b| b.is_ascii_digit()) => {}
        "like" | "unlike" | "save" | "unsave" | "playlist" | "resolve" | "lyrics"
            if !id.is_empty() && id.len() <= 18 && id.bytes().all(|v| v.is_ascii_digit()) => {}
        "search" | "playlists" | "suggest"
            if !query.trim().is_empty() && query.chars().count() <= 200 && page <= 10000 => {}
        _ => return Err("无效的网易云请求".into()),
    }
    Ok(json!({"action":action,"id":id,"q":query,"page":page}))
}
fn run(app: &AppHandle, profile: &str, provider: &str, params: Value) -> Result<Value, String> {
    let view = webview(app, profile, provider)?;
    let code = if provider == "qq" {
        include_str!("qq_site.js")
    } else {
        include_str!("netease_site.js")
    };
    let playback = params["action"] == "resolve";
    let key = format!("mint_{}", uuid::Uuid::new_v4().simple());
    let script = format!(
        "({})('{}',{})",
        code.trim_end().trim_end_matches(';'),
        key,
        params
    );
    let ready = Instant::now();
    loop {
        if evaluate(&view, &script)?.as_bool() == Some(true) {
            break;
        }
        if ready.elapsed() > Duration::from_secs(if playback { 4 } else { 10 }) {
            if !playback {
                let _ = view.destroy();
            }
            return Err("网易云页面未能载入，请检查网络后重试".into());
        }
        std::thread::sleep(Duration::from_millis(if playback { 50 } else { 140 }));
    }
    let poll =
        format!("(()=>{{const v=window['{key}'];if(v)delete window['{key}'];return v||null}})()");
    let start = Instant::now();
    loop {
        std::thread::sleep(Duration::from_millis(
            if playback && start.elapsed().as_millis() < 1000 {
                35
            } else if start.elapsed().as_millis() < 800 {
                95
            } else {
                240
            },
        ));
        let data = evaluate(&view, &poll)?;
        if let Some(error) = data["error"].as_str() {
            if provider == "qq" {
                return Err(if error == "rights" {
                    "QQ 音乐未授予完整播放权限"
                } else {
                    "QQ 音乐本机会话不可用"
                }
                .into());
            }
            return Err(match error {
                "auth" => "网易云登录已失效，请在账号与音源中重新登录网易云",
                "rights" => "网易云未授予这首歌的完整播放权限",
                "empty" => "网易云暂未返回私人漫游曲目，请稍后换一批",
                "limit" => "网易云请求过于频繁，请稍后再试",
                _ => "网易云连接暂时不可用，请稍后重试",
            }
            .into());
        }
        if data["result"].is_object() {
            return Ok(data["result"].clone());
        }
        if start.elapsed() > Duration::from_secs(16) {
            return Err("网易云响应超时，请稍后重试".into());
        }
    }
}
#[tauri::command]
pub async fn netease_request(
    app: AppHandle,
    window: WebviewWindow,
    service: tauri::State<'_, Service>,
    action: String,
    id: Option<String>,
    query: Option<String>,
    page: Option<u32>,
    quality: Option<u32>,
) -> Result<Value, String> {
    if window.label() != "main" {
        return Err("仅限主窗口".into());
    }
    let profile = service.profile()?;
    if profile == "guest" && std::env::var("MINT_TEST").as_deref() != Ok("1") {
        return Err("请先登录薄荷音乐".into());
    }
    if action == "status"
        && profile != "guest"
        && !crate::data_directory(&app)
            .map_err(|_| "用户目录不可用")?
            .join("music-sites")
            .join(&profile)
            .join("netease")
            .is_dir()
    {
        return Ok(json!({"signed": false}));
    }
    let mut params = input(
        &action,
        id.as_deref().unwrap_or(""),
        query.as_deref().unwrap_or(""),
        page.unwrap_or(0),
    )?;
    if action == "resolve" {
        if let Some(br @ (128000 | 192000 | 320000 | 999000)) = quality {
            params["quality"] = json!(br);
        }
    }
    let root = app.clone();
    let owner = profile.clone();
    let result =
        tauri::async_runtime::spawn_blocking(move || run(&root, &owner, "netease", params))
            .await
            .map_err(|_| "网易云服务暂时不可用")??;
    if service.profile()? != profile {
        return Err("账号已切换".into());
    }
    if action == "resolve" {
        let uri = result["url"].as_str().ok_or("网易云未提供播放地址")?;
        let handle = app.state::<Streams>().add(uri, "netease")?;
        return Ok(json!({"url":handle,"quality":result["quality"]}));
    }
    Ok(result)
}
#[tauri::command]
pub async fn qq_resolve(
    app: AppHandle,
    window: WebviewWindow,
    service: tauri::State<'_, Service>,
    id: String,
) -> Result<Value, String> {
    let profile = service.profile()?;
    if window.label() != "main"
        || profile == "guest"
        || id.is_empty()
        || id.len() > 32
        || !id.bytes().all(|v| v.is_ascii_alphanumeric())
    {
        return Err("无效的 QQ 音乐请求".into());
    }
    let root = app.clone();
    let owner = profile.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        run(&root, &owner, "qq", json!({"id":id,"action":"resolve"}))
    })
    .await
    .map_err(|_| "QQ 音乐本机播放暂不可用")??;
    if service.profile()? != profile {
        return Err("账号已切换".into());
    }
    let uri = result["url"].as_str().ok_or("QQ 音乐未提供播放地址")?;
    Ok(json!({"url":app.state::<Streams>().add(uri, "qq")?}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fixed_actions() {
        assert!(input("details", "12,34", "", 0).is_ok());
        assert!(input("details", "12,,34", "", 0).is_err());
        assert!(input("details", "12&foo=1", "", 0).is_err());
        assert!(input("resolve", "23456", "", 0).is_ok());
        assert!(input("playlist", "12&other=1", "", 0).is_err());
        assert!(input("https://example.org", "", "", 0).is_err());
        assert!(input("search", "", "", 0).is_err());
    }
}
