//! 让枚举窗口的伴奏软件和枚举 WASAPI 会话的混音器都能找到真正发声的 PID。
use std::{
    ptr::{null, null_mut},
    sync::{
        atomic::{AtomicU32, Ordering},
        mpsc, OnceLock,
    },
};
use windows::{
    core::{w, Interface, HSTRING},
    Win32::{Media::Audio::*, System::Com::*},
};
use windows_sys::{
    core::w as wide,
    Win32::{
        Foundation::{HWND, RECT},
        Graphics::Gdi::*,
        System::LibraryLoader::GetModuleHandleW,
        UI::WindowsAndMessaging::*,
    },
};
static DEVICE: OnceLock<String> = OnceLock::new();
pub static PEAK: AtomicU32 = AtomicU32::new(0);

pub fn label_session() -> bool {
    unsafe {
        let initialized = CoInitializeEx(None, COINIT_MULTITHREADED).is_ok();
        let result = name_active_session().unwrap_or(false);
        if initialized {
            CoUninitialize();
        }
        result
    }
}
unsafe fn name_active_session() -> windows::core::Result<bool> {
    let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
    let endpoints = devices.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
    for i in 0..endpoints.GetCount()? {
        let Ok(endpoint) = endpoints.Item(i) else {
            continue;
        };
        let Ok(manager) = endpoint.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
            continue;
        };
        let Ok(sessions) = manager.GetSessionEnumerator() else {
            continue;
        };
        for j in 0..sessions.GetCount().unwrap_or(0) {
            let Ok(s) = sessions.GetSession(j) else {
                continue;
            };
            let Ok(control) = s.cast::<IAudioSessionControl2>() else {
                continue;
            };
            if control.GetProcessId().ok() != Some(std::process::id())
                || s.GetState().ok() != Some(AudioSessionStateActive)
            {
                continue;
            }
            s.SetDisplayName(w!("薄荷音乐 · 音频输出"), null())?;
            if let Ok(exe) = std::env::current_exe() {
                let _ = s.SetIconPath(&HSTRING::from(format!("{},0", exe.display())), null());
            }
            return Ok(true);
        }
    }
    Ok(false)
}
pub fn open(device: String, visible: bool) -> usize {
    let _ = DEVICE.set(device);
    let (tx, rx) = mpsc::sync_channel(1);
    std::thread::spawn(move || unsafe {
        let instance = GetModuleHandleW(null());
        let class = wide!("MintAudioOutput");
        let wc = WNDCLASSW {
            hInstance: instance,
            lpfnWndProc: Some(proc),
            lpszClassName: class,
            hCursor: LoadCursorW(null_mut(), IDC_ARROW),
            hIcon: LoadIconW(instance, 32512usize as *const u16),
            ..Default::default()
        };
        if RegisterClassW(&wc) == 0 {
            return;
        }
        let style = WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX;
        let mut size = RECT {
            left: 0,
            top: 0,
            right: 394,
            bottom: 140,
        };
        AdjustWindowRectEx(&mut size, style, 0, WS_EX_APPWINDOW);
        let hwnd = CreateWindowExW(
            WS_EX_APPWINDOW,
            class,
            wide!("薄荷音乐 · 音频输出"),
            style,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            size.right - size.left,
            size.bottom - size.top,
            null_mut(),
            null_mut(),
            instance,
            null(),
        );
        if hwnd.is_null() {
            return;
        }
        if visible {
            ShowWindow(hwnd, SW_SHOWMINNOACTIVE);
        }
        let _ = tx.send(hwnd as usize);
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
    rx.recv_timeout(std::time::Duration::from_secs(1))
        .unwrap_or(0)
}
unsafe extern "system" fn proc(hwnd: HWND, msg: u32, wp: usize, lp: isize) -> isize {
    match msg {
        WM_CLOSE => {
            ShowWindow(hwnd, SW_HIDE);
            0
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            0
        }
        WM_SIZE | WM_SHOWWINDOW => {
            if (msg == WM_SIZE && wp == SIZE_MINIMIZED as usize)
                || (msg == WM_SHOWWINDOW && wp == 0)
            {
                KillTimer(hwnd, 1);
            } else {
                SetTimer(hwnd, 1, 72, None);
            }
            DefWindowProcW(hwnd, msg, wp, lp)
        }
        WM_TIMER => {
            if IsIconic(hwnd) == 0 && IsWindowVisible(hwnd) != 0 {
                InvalidateRect(
                    hwnd,
                    &RECT {
                        left: 24,
                        top: 84,
                        right: 370,
                        bottom: 91,
                    },
                    0,
                );
            }
            0
        }
        WM_PAINT => {
            let mut ps = PAINTSTRUCT::default();
            let dc = BeginPaint(hwnd, &mut ps);
            FillRect(dc, &ps.rcPaint, GetStockObject(WHITE_BRUSH));
            SetBkMode(dc, TRANSPARENT as i32);
            let label = |text: &str, y: i32, size: i32, weight: i32, color: u32| {
                let font = CreateFontW(
                    -size,
                    0,
                    0,
                    0,
                    weight,
                    0,
                    0,
                    0,
                    DEFAULT_CHARSET as u32,
                    0,
                    0,
                    5,
                    0,
                    wide!("Microsoft YaHei UI"),
                );
                let old = SelectObject(dc, font);
                SetTextColor(dc, color);
                let chars: Vec<u16> = text.encode_utf16().collect();
                let mut rect = RECT {
                    left: 24,
                    top: y,
                    right: 370,
                    bottom: y + 30,
                };
                DrawTextW(
                    dc,
                    chars.as_ptr(),
                    chars.len() as i32,
                    &mut rect,
                    DT_NOPREFIX | DT_END_ELLIPSIS | DT_SINGLELINE,
                );
                SelectObject(dc, old);
                DeleteObject(font);
            };
            label("薄荷音乐 · 音频输出", 16, 20, 600, 0x201e1a);
            label(
                DEVICE.get().map(String::as_str).unwrap_or(""),
                51,
                14,
                400,
                0x605e59,
            );
            label(
                &format!("MintAudio.exe    ·    PID {}", std::process::id()),
                105,
                13,
                400,
                0x706a67,
            );
            let level = PEAK.load(Ordering::Relaxed).min(100) as i32;
            for (width, color) in [(346, 0xedece9), (346 * level / 100, 0x8fba00)] {
                let brush = CreateSolidBrush(color);
                FillRect(
                    dc,
                    &RECT {
                        left: 24,
                        top: 84,
                        right: 24 + width,
                        bottom: 91,
                    },
                    brush,
                );
                DeleteObject(brush);
            }
            EndPaint(hwnd, &ps);
            0
        }
        _ => DefWindowProcW(hwnd, msg, wp, lp),
    }
}
