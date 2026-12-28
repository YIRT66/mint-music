//! 只处理主窗口，任务栏小窗和桌面歌词保留各自的透明区域。
use std::{ffi::c_void, mem::size_of, sync::Mutex};
use tauri::{WebviewWindow, WindowEvent};
use windows::Win32::{
    Foundation::{HWND, POINT, RECT},
    Graphics::Gdi::{
        ClientToScreen, CreateRoundRectRgn, DeleteObject, GetMonitorInfoW, MonitorFromWindow,
        SetWindowRgn, HGDIOBJ, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    },
    UI::WindowsAndMessaging::{GetClientRect, GetWindowRect, IsIconic, IsZoomed},
};

#[link(name = "dwmapi")]
extern "system" {
    fn DwmSetWindowAttribute(
        hwnd: *mut c_void,
        attribute: u32,
        value: *const i32,
        size: u32,
    ) -> i32;
}

fn native(hwnd: HWND, square: bool) -> bool {
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    let preference: i32 = if square { 1 } else { 2 };
    unsafe { DwmSetWindowAttribute(hwnd.0, DWMWA_WINDOW_CORNER_PREFERENCE, &preference, 4) >= 0 }
}

struct Shape {
    scale: f64,
    native: bool,
    applied: Option<[i32; 5]>,
}

impl Shape {
    fn apply(&mut self, hwnd: HWND) {
        unsafe {
            let mut rect = RECT::default();
            if IsIconic(hwnd).as_bool() || GetWindowRect(hwnd, &mut rect).is_err() {
                return;
            }
            let (w, h) = (rect.right - rect.left, rect.bottom - rect.top);
            if w <= 0 || h <= 0 {
                return;
            }
            let mut monitor = MONITORINFO {
                cbSize: size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            let screen = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            let fullscreen = GetMonitorInfoW(screen, &mut monitor).as_bool()
                && rect.left <= monitor.rcMonitor.left
                && rect.top <= monitor.rcMonitor.top
                && rect.right >= monitor.rcMonitor.right
                && rect.bottom >= monitor.rcMonitor.bottom;
            let square = fullscreen || IsZoomed(hwnd).as_bool();
            let diameter = (16.0 * self.scale).round() as i32;
            let key = if square {
                [0; 5]
            } else if self.native {
                [1; 5]
            } else {
                let mut client = RECT::default();
                let mut origin = POINT::default();
                if GetClientRect(hwnd, &mut client).is_err()
                    || !ClientToScreen(hwnd, &mut origin).as_bool()
                    || client.right <= 0
                    || client.bottom <= 0
                {
                    return;
                }
                let (x, y) = (origin.x - rect.left, origin.y - rect.top);
                [x, y, x + client.right, y + client.bottom, diameter]
            };
            if self.applied == Some(key) {
                return;
            }

            // Windows 11 优先由 DWM 处理抗锯齿、阴影和贴靠。旧系统不支持该属性。
            if self.native {
                if native(hwnd, square) {
                    self.applied = Some(key);
                }
                return;
            }
            if square {
                if SetWindowRgn(hwnd, None, true) != 0 {
                    self.applied = Some(key);
                }
                return;
            }
            // GDI 的右边和下边不包含在区域内。成功时区域的所有权移交给系统。
            let [x, y, right, bottom, _] = key;
            let region = CreateRoundRectRgn(x, y, right + 1, bottom + 1, diameter, diameter);
            if region.0.is_null() {
                return;
            }
            if SetWindowRgn(hwnd, Some(region), true) == 0 {
                let _ = DeleteObject(HGDIOBJ(region.0));
            } else {
                self.applied = Some(key);
            }
        }
    }
}

pub fn install(window: &WebviewWindow) {
    let Ok(handle) = window.hwnd() else { return };
    let raw = handle.0 as usize;
    let test_region = std::env::var("MINT_TEST").as_deref() == Ok("1")
        && std::env::var("MINT_TEST_LEGACY_CORNERS").as_deref() == Ok("1");
    let supported = !test_region && native(HWND(raw as _), false);
    // 旧版系统的 DWM 扩展边框会遮住客户区圆角，改用无阴影窗口的原生缩放边缘。
    if !supported {
        let _ = window.set_shadow(false);
    }
    let mut shape = Shape {
        scale: window.scale_factor().unwrap_or(1.0),
        native: supported,
        applied: None,
    };
    shape.apply(HWND(raw as _));
    let state = Mutex::new(shape);
    window.on_window_event(move |event| {
        if !matches!(
            event,
            WindowEvent::Resized(_)
                | WindowEvent::Moved(_)
                | WindowEvent::ScaleFactorChanged { .. }
        ) {
            return;
        }
        // SetWindowRgn 本身可能触发位置消息，避免重入。
        let Ok(mut shape) = state.try_lock() else {
            return;
        };
        if let WindowEvent::ScaleFactorChanged { scale_factor, .. } = event {
            shape.scale = *scale_factor;
        }
        shape.apply(HWND(raw as _));
    });
}
