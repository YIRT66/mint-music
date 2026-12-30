//! 本机登录只在网易云同源 WebView 内使用。只允许音乐功能，不提供任意网址、脚本或请求头入口。
use crate::{service::Service, streams::Streams};
use serde_json::{json, Value};
use std::{
    sync::{mpsc, Mutex},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
static CREATING: Mutex<()> = Mutex::new(());
pub fn label(profile: &str) -> String {
    format!("music-site-data-{profile}")
}
fn webview(app: &AppHandle, profile: &str) -> Result<WebviewWindow, String> {
    let _lock = CREATING.lock().map_err(|_| "无法初始化网易云")?;
    let key = label(profile);
    if let Some(site) = app.get_webview_window(&key) {
        return Ok(site);
    }
    let dir = crate::data_directory(app)
        .map_err(|_| "用户目录不可用")?
        .join("music-sites")
        .join(profile)
        .join("netease");
    std::fs::create_dir_all(&dir).map_err(|_| "网易云本机目录不可用")?;
    WebviewWindowBuilder::new(
        app,
        &key,
        WebviewUrl::External("https://music.163.com/".parse().unwrap()),
    )
    .title("薄荷音乐 · 网易云会话")
    .visible(false)
    .focused(false)
    .skip_taskbar(true)
    .data_directory(dir)
    .on_navigation(|url| url.origin().ascii_serialization() == "https://music.163.com")
    .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
    .on_download(|_, _| false)
    .build()
    .map_err(|_| "网易云本机会话启动失败，请关闭其他版本后重试".into())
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
fn run(app: &AppHandle, profile: &str, params: Value) -> Result<Value, String> {
    let view = webview(app, profile)?;
    let key = format!("mint_{}", uuid::Uuid::new_v4().simple());
    let script = format!(
        "({})('{}',{})",
        include_str!("netease_site.js")
            .trim_end()
            .trim_end_matches(';'),
        key,
        params
    );
    let ready = Instant::now();
    loop {
        if evaluate(&view, &script)?.as_bool() == Some(true) {
            break;
        }
        if ready.elapsed() > Duration::from_secs(10) {
            let _ = view.destroy();
            return Err("网易云页面未能载入，请检查网络后重试".into());
        }
        std::thread::sleep(Duration::from_millis(140));
    }
    let poll =
        format!("(()=>{{const v=window['{key}'];if(v)delete window['{key}'];return v||null}})()");
    let start = Instant::now();
    loop {
        std::thread::sleep(Duration::from_millis(
            if start.elapsed().as_millis() < 800 {
                95
            } else {
                240
            },
        ));
        let data = evaluate(&view, &poll)?;
        if let Some(error) = data["error"].as_str() {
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
    let result = tauri::async_runtime::spawn_blocking(move || run(&root, &owner, params))
        .await
        .map_err(|_| "网易云服务暂时不可用")??;
    if service.profile()? != profile {
        return Err("账号已切换".into());
    }
    if action == "resolve" {
        let uri = result["url"].as_str().ok_or("网易云未提供播放地址")?;
        let handle = app.state::<Streams>().add(uri, "netease")?;
        return Ok(json!({"url":handle}));
    }
    Ok(result)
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
