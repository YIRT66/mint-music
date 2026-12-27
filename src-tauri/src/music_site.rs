use crate::service::Service;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{sync::mpsc, time::Duration};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

// 官网使用独立的浏览器配置。只把页面显示的歌单名称和编号交给本地界面。
fn allowed(id: &str, url: &Url) -> bool {
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
    {
        return false;
    }
    let host = url.host_str().unwrap_or_default();
    match id {
        "netease" => matches!(
            host,
            "music.163.com"
                | "y.music.163.com"
                | "reg.163.com"
                | "passport.163.com"
                | "dl.reg.163.com"
                | "open.weixin.qq.com"
                | "graph.qq.com"
                | "xui.ptlogin2.qq.com"
                | "ssl.ptlogin2.qq.com"
        ),
        "qq" => matches!(
            host,
            "y.qq.com"
                | "i.y.qq.com"
                | "music.qq.com"
                | "y.tencentmusic.com"
                | "graph.qq.com"
                | "open.weixin.qq.com"
                | "wx.qq.com"
                | "ssl.ptlogin2.qq.com"
                | "xui.ptlogin2.qq.com"
                | "ui.ptlogin2.qq.com"
                | "ptlogin2.qq.com"
                | "res.wx.qq.com"
        ),
        _ => false,
    }
}
fn valid_id(s: &str) -> bool {
    !s.is_empty() && s.len() <= 20 && s.bytes().all(|c| c.is_ascii_digit())
}
fn target(provider: &str, list: Option<&str>) -> Result<Url, String> {
    if list.is_some_and(|s| !valid_id(s)) {
        return Err("歌单编号无效".into());
    }
    let url = match (provider, list) {
        ("netease", None) => "https://music.163.com/#/my/".into(),
        ("qq", None) => "https://y.qq.com/portal/profile.html".into(),
        ("netease", Some(id)) => format!("https://music.163.com/#/playlist?id={id}"),
        ("qq", Some(id)) => format!("https://y.qq.com/n/ryqq/playlist/{id}"),
        _ => return Err("不支持该平台".into()),
    };
    Url::parse(&url).map_err(|_| "无效的平台页面".into())
}
#[derive(Deserialize, Default)]
struct View {
    signed: bool,
    items: Vec<(String, String)>,
    #[serde(default)]
    logged_out: bool,
}
fn public_view(raw: &str) -> Value {
    let mut view = View::default();
    if raw.len() < 150000 {
        view = serde_json::from_str(raw).unwrap_or_default();
    }
    let items:Vec<_>=view.items.into_iter().filter(|(id,title)|valid_id(id)&&!title.trim().is_empty()).take(300)
 .map(|(id,name)|json!({"id":id,"name":name.chars().filter(|c|!c.is_control()).take(96).collect::<String>()})).collect();
    json!({"open":true,"signed":view.signed,"loggedOut":view.logged_out,"items":if view.signed {items}else{vec![]}})
}
pub fn close_all(app: &AppHandle) {
    for (label, window) in app.webview_windows() {
        if label.starts_with("music-site-") {
            let _ = window.destroy();
        }
    }
}
#[tauri::command]
pub async fn music_site(
    window: WebviewWindow,
    app: AppHandle,
    service: tauri::State<'_, Service>,
    provider: String,
    action: String,
    playlist: Option<String>,
) -> Result<Value, String> {
    if window.label() != "main" {
        return Err("请从薄荷音乐主窗口操作".into());
    }
    let destination = target(&provider, playlist.as_deref())?;
    let profile = service.profile()?;
    let label = format!("music-site-{provider}-{profile}");
    let existing = app.get_webview_window(&label);
    if action == "inspect" {
        let Some(site) = existing else {
            return Ok(json!({"open":false}));
        };
        let (tx, rx) = mpsc::channel();
        site.eval_with_callback(include_str!("music_site_view.js"), move |raw| {
            let _ = tx.send(raw);
        })
        .map_err(|_| "无法检查官网窗口")?;
        let raw = tauri::async_runtime::spawn_blocking(move || {
            rx.recv_timeout(Duration::from_secs(3)).unwrap_or_default()
        })
        .await
        .map_err(|_| "读取平台页面失败")?;
        if service.profile()? != profile {
            return Err("账号已切换".into());
        }
        return Ok(public_view(&raw));
    }
    if action == "close" {
        if let Some(site) = existing {
            let _ = site.destroy();
        }
        return Ok(json!({"open":false}));
    }
    if !matches!(action.as_str(), "open" | "library" | "clear") {
        return Err("无效操作".into());
    }
    let clear = action == "clear";
    if clear && provider == "netease" {
        if let Some(worker) = app.get_webview_window(&crate::netease::label(&profile)) {
            let _ = worker.destroy();
        }
        app.state::<crate::streams::Streams>().clear_netease();
    }
    let site = if let Some(site) = existing {
        if !clear && (playlist.is_some() || action == "library") {
            site.navigate(destination).map_err(|_| "打开歌单失败")?;
        }
        site
    } else {
        let dir = crate::data_directory(&app)
            .map_err(|_| "用户目录不可用")?
            .join("music-sites")
            .join(&profile)
            .join(&provider);
        std::fs::create_dir_all(&dir).map_err(|_| "无法建立独立登录窗口")?;
        let id = provider.clone();
        let popup_id = provider.clone();
        let popup_label = label.clone();
        let owner = app.clone();
        let start = if clear {
            Url::parse("about:blank").unwrap()
        } else {
            destination
        };
        WebviewWindowBuilder::new(&app, &label, WebviewUrl::External(start))
            .title(if provider == "qq" {
                "QQ 音乐 · y.qq.com"
            } else {
                "网易云音乐 · music.163.com"
            })
            .data_directory(dir)
            .visible(!clear)
            .inner_size(1100., 760.)
            .min_inner_size(810., 560.)
            .center()
            .on_navigation(move |url| allowed(&id, url) || url.as_str() == "about:blank")
            .on_download(|_, _| false)
            .on_new_window(move |url, _| {
                if allowed(&popup_id, &url) {
                    let owner = owner.clone();
                    let label = popup_label.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Some(site) = owner.get_webview_window(&label) {
                            let _ = site.navigate(url);
                        }
                    });
                }
                tauri::webview::NewWindowResponse::Deny
            })
            .build()
            .map_err(|_| "无法打开官网，请检查 WebView2 后重试")?
    };
    if service.profile().ok().as_deref() != Some(profile.as_str()) {
        let _ = site.destroy();
        return Err("账号已切换".into());
    }
    if clear {
        site.clear_all_browsing_data()
            .map_err(|_| "无法清除网页登录，请重试")?;
        site.destroy().map_err(|_| "无法关闭登录窗口")?;
    } else {
        let _ = site.show();
        let _ = site.unminimize();
        let _ = site.set_focus();
    }
    Ok(json!({"open":!clear}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn provider_boundaries() {
        for id in ["netease", "qq"] {
            assert!(allowed(id, &target(id, None).unwrap()));
            assert!(allowed(id, &target(id, Some("123")).unwrap()));
            for u in [
                "https://music.163.com.evil.invalid",
                "https://user@y.qq.com/",
                "http://y.qq.com/",
                "https://y.qq.com:8080/",
                "file:///a",
            ] {
                assert!(!allowed(id, &Url::parse(u).unwrap()));
            }
            assert!(target(id, Some("../bad")).is_err());
        }
        assert!(target("bad", None).is_err());
    }
    #[test]
    fn visible_list_only() {
        let value = public_view(
            r#"{"signed":true,"secret":"omitted","items":[["23","我的歌单"],["evil","test"]]}"#,
        );
        assert_eq!(value["items"].as_array().unwrap().len(), 1);
        assert!(value.get("secret").is_none());
        assert_eq!(
            public_view(r#"{"signed":false,"items":[["1","music"]]}"#)["items"],
            json!([])
        );
    }
}
