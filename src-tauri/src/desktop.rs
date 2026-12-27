use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
#[tauri::command]
pub async fn open_browser(
    app: AppHandle,
    window: tauri::WebviewWindow,
    address: String,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("请从主窗口打开网页".into());
    }
    let url = tauri::Url::parse(&address).map_err(|_| "请输入有效链接")?;
    if url.scheme() != "https"
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err("仅支持 HTTPS 网址".into());
    }
    if let Some(other) = app.get_webview_window("web") {
        other.navigate(url).map_err(|e| e.to_string())?;
        let _ = other.show();
        let _ = other.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(&app, "web", WebviewUrl::External(url))
        .title("薄荷音乐 · 浏览器")
        .inner_size(1024., 730.)
        .on_navigation(|url| url.scheme() == "https")
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[derive(Clone, Copy, serde::Serialize, serde::Deserialize)]
struct LyricsRect {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

fn position_lyrics(
    main: &tauri::WebviewWindow,
    overlay: &tauri::WebviewWindow,
    saved: Option<LyricsRect>,
) {
    if let (Some(rect), Ok(monitors)) = (saved, main.available_monitors()) {
        for monitor in monitors {
            let area = monitor.work_area();
            let x = area.position.x;
            let y = area.position.y;
            if rect.width >= 400
                && rect.height >= 130
                && rect.width <= area.size.width
                && rect.height <= area.size.height
                && rect.x >= x
                && rect.y >= y
                && rect.x.saturating_add(rect.width as i32) <= x + area.size.width as i32
                && rect.y.saturating_add(rect.height as i32) <= y + area.size.height as i32
            {
                let _ = overlay.set_position(tauri::PhysicalPosition::new(rect.x, rect.y));
                let _ = overlay.set_size(tauri::PhysicalSize::new(rect.width, rect.height));
                return;
            }
        }
    }
    if let Ok(Some(m)) = main.current_monitor() {
        let scale = m.scale_factor();
        let area = m.work_area();
        let w = (area.size.width as f64 / scale - 24.).clamp(400., 960.);
        let _ = overlay.set_size(tauri::LogicalSize::new(w, 188.));
        let _ = overlay.set_position(tauri::PhysicalPosition::new(
            area.position.x + (area.size.width as i32 - (w * scale) as i32) / 2,
            area.position.y + area.size.height as i32 - (214. * scale) as i32,
        ));
    }
}

// 拖动时只更新内存，停止后写入一次；显示器移除后回到当前屏幕。
fn remember_lyrics(window: &tauri::WebviewWindow, file: std::path::PathBuf) {
    let (Ok(pos), Ok(size)) = (window.outer_position(), window.inner_size()) else {
        return;
    };
    let rect = std::sync::Mutex::new(LyricsRect {
        x: pos.x,
        y: pos.y,
        width: size.width,
        height: size.height,
    });
    let (tx, rx) = std::sync::mpsc::channel::<LyricsRect>();
    window.on_window_event(move |event| {
        let Ok(mut r) = rect.lock() else { return };
        match event {
            tauri::WindowEvent::Moved(p) if p.x > -30000 && p.y > -30000 => {
                r.x = p.x;
                r.y = p.y;
            }
            tauri::WindowEvent::Resized(s) if s.width > 0 && s.height > 0 => {
                r.width = s.width;
                r.height = s.height;
            }
            _ => return,
        }
        let _ = tx.send(*r);
    });
    std::thread::spawn(move || {
        while let Ok(mut value) = rx.recv() {
            while let Ok(next) = rx.recv_timeout(std::time::Duration::from_millis(350)) {
                value = next;
            }
            if let Ok(bytes) = serde_json::to_vec(&value) {
                let _ = std::fs::write(&file, bytes);
            }
        }
    });
}

#[tauri::command]
pub async fn desktop_lyrics(
    app: AppHandle,
    window: tauri::WebviewWindow,
    enabled: bool,
    locked: bool,
    top: bool,
    reset: Option<bool>,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("请在主播放器中设置桌面歌词".into());
    }
    if !enabled {
        if let Some(window) = app.get_webview_window("lyrics") {
            window.close().map_err(|e| e.to_string())?;
        }
        return Ok(());
    }
    let main = app.get_webview_window("main").ok_or("找不到主播放器")?;
    let file = crate::data_directory(&app)
        .map_err(|_| "歌词设置不可用")?
        .join("lyrics-window.json");
    let overlay = if let Some(window) = app.get_webview_window("lyrics") {
        if reset.unwrap_or(false) {
            position_lyrics(&main, &window, None);
        }
        window
    } else {
        let window = WebviewWindowBuilder::new(
            &app,
            "lyrics",
            WebviewUrl::App("index.html#desktop-lyrics".into()),
        )
        .title("薄荷音乐 · 桌面歌词")
        .inner_size(960., 188.)
        .min_inner_size(420., 150.)
        .resizable(true)
        .decorations(false)
        .shadow(false)
        .transparent(true)
        .always_on_top(top)
        .skip_taskbar(true)
        .visible(false)
        .focused(false)
        .build()
        .map_err(|e| e.to_string())?;
        let saved = std::fs::read(&file)
            .ok()
            .and_then(|v| serde_json::from_slice(&v).ok());
        position_lyrics(&main, &window, saved);
        remember_lyrics(&window, file);
        window
    };
    overlay
        .set_ignore_cursor_events(locked)
        .map_err(|e| e.to_string())?;
    overlay.set_always_on_top(top).map_err(|e| e.to_string())?;
    overlay.show().map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn mini_player(
    app: AppHandle,
    window: tauri::WebviewWindow,
    action: String,
) -> Result<serde_json::Value, String> {
    if window.label() != "main" {
        return Err("仅允许主播放器操作".into());
    }
    let empty = serde_json::Value::Null;
    if action == "restore" {
        crate::show_player(&app);
        return Ok(empty);
    }
    if action == "hide" {
        if let Some(mini) = app.get_webview_window("mini") {
            mini.hide().map_err(|e| e.to_string())?
        }
        return Ok(empty);
    }
    if action != "show" && action != "layout" {
        return Err("无效的小窗操作".into());
    }
    let mini = if let Some(mini) = app.get_webview_window("mini") {
        mini
    } else {
        if action != "show" {
            return Ok(empty);
        }
        let created = WebviewWindowBuilder::new(
            &app,
            "mini",
            WebviewUrl::App("index.html#mini-player".into()),
        )
        .title("薄荷音乐 · 任务栏播放器")
        .inner_size(358., 48.)
        .decorations(false)
        .resizable(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .focused(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
        crate::taskbar::watch(&created);
        created
    };
    let m = window
        .primary_monitor()
        .map_err(|e| e.to_string())?
        .ok_or("没有找到主显示器")?;
    let area = m.work_area();
    let scale = m.scale_factor();
    let left = area.position.x;
    let bottom = area.position.y + area.size.height as i32;
    let dock =
        tauri::async_runtime::spawn_blocking(move || crate::taskbar::locate((left, bottom), scale))
            .await
            .unwrap_or(None);
    let (x, y, width, height) = dock.unwrap_or((
        left + (8. * scale) as i32,
        bottom - (56. * scale) as i32,
        (358. * scale) as i32,
        (48. * scale) as i32,
    ));
    let pos = tauri::PhysicalPosition::new(x, y);
    let size = tauri::PhysicalSize::new(width as u32, height as u32);
    if mini.outer_size().ok() != Some(size) {
        mini.set_size(size).map_err(|e| e.to_string())?
    }
    if mini.outer_position().ok() != Some(pos) {
        mini.set_position(pos).map_err(|e| e.to_string())?
    }
    if action == "show" {
        mini.show().map_err(|e| e.to_string())?;
        let _ = mini.set_always_on_top(true);
    }
    Ok(
        serde_json::json!({"docked":dock.is_some(),"light":crate::taskbar::contrast(dock),"systemLight":crate::taskbar::light()}),
    )
}
