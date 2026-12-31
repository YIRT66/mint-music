#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod bilibili;
mod corners;
mod desktop;
mod diagnostics;
mod instance;
mod local;
mod downloads;
mod media;
mod music_site;
mod netease;
mod output;
mod service;
mod streams;
mod taskbar;
mod tools;
mod wallpaper;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};
#[derive(Default)]
struct TrayMode(AtomicBool);
#[tauri::command]
fn tray_mode(
    window: tauri::WebviewWindow,
    enabled: bool,
    state: tauri::State<TrayMode>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("仅限主窗口".into());
    }
    if let Some(icon) = window.app_handle().tray_by_id("mint") {
        icon.set_visible(enabled).map_err(|e| e.to_string())?;
    } else {
        return Err("系统托盘不可用".into());
    }
    state.0.store(enabled, Ordering::Relaxed);
    Ok(())
}
fn show_player(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        let _ = app.emit_to("main", "mint-hidden", false);
    }
}
fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "show", "打开薄荷音乐", true, None::<&str>)?;
    let mini = MenuItem::with_id(app, "mini", "显示 / 隐藏迷你播放器", true, None::<&str>)?;
    let play = MenuItem::with_id(app, "play", "播放 / 暂停", true, None::<&str>)?;
    let next = MenuItem::with_id(app, "next", "下一首", true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let lyrics = MenuItem::with_id(app, "lyrics", "显示 / 隐藏桌面歌词", true, None::<&str>)?;
    let unlock = MenuItem::with_id(app, "unlock", "解锁桌面歌词", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &mini, &lyrics, &unlock, &play, &next, &exit])?;
    let mut tray = TrayIconBuilder::with_id("mint")
        .tooltip("薄荷音乐")
        .menu(&menu)
        .show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone())
    }
    let icon = tray
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_player(app),
            "lyrics" | "unlock" => {
                let _ = app.emit_to("main", "mint-lyrics", event.id().as_ref() == "unlock");
            }
            "mini" => {
                let _ = app.emit_to("main", "mint-tray", 2);
            }
            "play" => {
                let _ = app.emit_to("main", "mint-tray", 0);
            }
            "next" => {
                let _ = app.emit_to("main", "mint-tray", 1);
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                show_player(tray.app_handle())
            }
        })
        .build(app)?;
    icon.set_visible(false)?;
    Ok(())
}
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
fn open_music_profile(app: tauri::AppHandle, window: tauri::WebviewWindow, provider:String, uid:String) -> Result<(),String>{
    let numeric=uid.bytes().all(|b| b.is_ascii_digit());
    if window.label()!="main"||uid.is_empty()||uid.len()>100||!uid.bytes().all(|b| b.is_ascii_alphanumeric() || b"_=*-".contains(&b)){return Err("无效的用户标识".into())}
    let url=match provider.as_str(){
        "netease" if numeric=>format!("https://music.163.com/#/user/home?id={uid}"),
        "qq"=>format!("https://y.qq.com/n/ryqq/profile/{uid}"),
        "kugou" if numeric=>format!("https://www.kugou.com/yy/user/home/{uid}.html"),
        _=>return Err("平台未提供用户主页".into())
    };
    app.opener().open_url(url,None::<&str>).map_err(|e|e.to_string())
}

#[tauri::command]
fn open_author(app: tauri::AppHandle) -> Result<(), String> {
    app.opener()
        .open_url("https://space.bilibili.com/1247730173", None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn open_project(app: tauri::AppHandle, project: String) -> Result<(), String> {
    let url = match project.as_str() {
        "mint" => "https://github.com/YIRT66/mint-music",
        "releases" => "https://github.com/YIRT66/mint-music/releases/latest",
        "folia" => "https://github.com/chthollyphile/folia-major/tree/v0.8.6",
        _ => return Err("未知的开源项目".into()),
    };
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

// 自动化测试同时隔离 WebView 配置和原生账号、文件索引。
fn data_directory(app: &tauri::AppHandle) -> tauri::Result<std::path::PathBuf> {
    if std::env::var("MINT_TEST").as_deref() == Ok("1") {
        return Ok(std::env::temp_dir().join(format!("mint-v2-test-{}", std::process::id())));
    }
    app.path().app_data_dir()
}

fn main() {
    let instance = match instance::enter() {
        Ok(Some(slot)) => Some(slot),
        Ok(None) => return,
        Err(_) => None,
    };
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("mintstream", streams::handle)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .on_webview_event(|view, event| {
            if view.label() == "main" {
                if let tauri::WebviewEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                    local::remember_drop(view.app_handle(), paths);
                }
            }
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                    local::remember_drop(window.app_handle(), paths);
                }
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    if window.state::<TrayMode>().0.load(Ordering::Relaxed) && window.hide().is_ok()
                    {
                        api.prevent_close();
                        let _ = window.emit_to("main", "mint-hidden", true);
                    }
                }
            }
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                music_site::close_all(window.app_handle());
                if let Some(mini) = window.get_webview_window("mini") {
                    let _ = mini.destroy();
                }
                if let Some(web) = window.get_webview_window("web") {
                    let _ = web.destroy();
                }
                if let Some(lyrics) = window.get_webview_window("lyrics") {
                    let _ = lyrics.destroy();
                }
            }
        })
        .setup(move |app| {
            if let Some(slot) = instance {
                slot.listen(app.handle().clone())
            }
            diagnostics::start(app.handle());
            if let Some(window) = app.get_webview_window("main") {
                corners::install(&window);
            }
            app.manage(TrayMode::default());
            app.manage(local::DroppedPaths::default());
            app.manage(output::AudioOutput::default());
            app.manage(streams::Streams::new()?);
            let _ = setup_tray(app);
            app.manage(tools::Shortcuts::default());
            app.manage(media::AudioCache::default());
            app.manage(service::Service::new(app.handle())?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            output::output_control,
            diagnostics::diagnostics,
            instance::single_instance,
            output::audio_packet,
            bilibili::bili,
            service::request,
            service::latest_release,
            service::cancel_resolve,
            service::has_session,
            service::forget_session,
            local::local_files,
            downloads::save_songs,
            downloads::show_downloads,
            wallpaper::wallpaper_engine,
            media::audio_cache,
            media::catalog,
            media::biography,
            tools::global_keys,
            tools::smart_search,
            tools::stage_direction,
            desktop::open_browser,
            music_site::music_site,
            netease::netease_request,
            netease::qq_resolve,
            desktop::mini_player,
            desktop::desktop_lyrics,
            tray_mode,
            open_music_profile,
            open_author,
            open_project
        ])
        .build(tauri::generate_context!())
        .expect("无法启动薄荷音乐")
        .run(|_, event| {
            if let tauri::RunEvent::Exit = event {
                diagnostics::finish()
            }
        });
}
