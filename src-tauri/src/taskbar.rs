use windows::{
    core::w,
    Win32::{
        Foundation::RECT,
        System::Com::{
            CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER,
            COINIT_MULTITHREADED,
        },
        UI::{
            Accessibility::*,
            WindowsAndMessaging::{FindWindowW, GetWindowRect},
        },
    },
};
use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};

// 任务栏重绘时可能移到小窗前面。仅在任务栏挡住自己的小窗时恢复层级，不激活窗口。
pub fn watch(mini: &tauri::WebviewWindow) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetWindow, GetWindowThreadProcessId, IsWindowVisible, SetWindowPos,
        GW_HWNDPREV, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE,
        SWP_NOOWNERZORDER, SWP_NOSIZE,
    };
    let Ok(handle) = mini.hwnd() else { return };
    let raw = handle.0 as usize;
    let _ = std::thread::Builder::new()
        .name("mint-taskbar".into())
        .spawn(move || unsafe {
            let hwnd = raw as *mut std::ffi::c_void;
            let mut last = false;
            loop {
                let mut pid = 0;
                if GetWindowThreadProcessId(hwnd, &mut pid) == 0 || pid != std::process::id() {
                    break;
                }
                let shown = IsWindowVisible(hwnd) != 0;
                if shown {
                    let shell = FindWindowW(w!("Shell_TrayWnd").as_ptr(), std::ptr::null());
                    let mut next = GetWindow(hwnd, GW_HWNDPREV);
                    let mut covered = false;
                    for _ in 0..160 {
                        if next.is_null() {
                            break;
                        }
                        if next == shell {
                            covered = true;
                            break;
                        }
                        next = GetWindow(next, GW_HWNDPREV);
                    }
                    if !last || covered {
                        SetWindowPos(
                            hwnd,
                            HWND_TOPMOST,
                            0,
                            0,
                            0,
                            0,
                            SWP_NOACTIVATE
                                | SWP_NOSIZE
                                | SWP_NOMOVE
                                | SWP_NOOWNERZORDER
                                | SWP_ASYNCWINDOWPOS,
                        );
                    }
                }
                last = shown;
                std::thread::sleep(std::time::Duration::from_millis(if shown {
                    420
                } else {
                    850
                }));
            }
        });
}
// 仅在任务栏空位上采样三处底色，按亮度适配透明主题。只返回明暗判断。
pub fn contrast(dock: Option<(i32, i32, i32, i32)>) -> bool {
    use windows::Win32::Graphics::Gdi::{GetDC, GetPixel, ReleaseDC};
    if let Some((x, y, w, h)) = dock {
        unsafe {
            let dc = GetDC(None);
            if !dc.0.is_null() {
                let mut samples = Vec::new();
                for pos in [w / 4, w / 2, 3 * w / 4] {
                    let c = GetPixel(dc, x + pos, y + (h / 12).max(1)).0;
                    if c != u32::MAX {
                        samples.push(
                            ((c & 255) * 299 + ((c >> 8) & 255) * 587 + ((c >> 16) & 255) * 114)
                                / 1000,
                        );
                    }
                }
                ReleaseDC(None, dc);
                samples.sort_unstable();
                if let Some(mid) = samples.get(samples.len() / 2) {
                    return *mid >= 136;
                }
            }
        }
    }
    light()
}
pub fn light() -> bool {
    let mut value = 1u32;
    let mut len = 4u32;
    unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize").as_ptr(),
            w!("SystemUsesLightTheme").as_ptr(),
            RRF_RT_REG_DWORD,
            std::ptr::null_mut(),
            (&mut value as *mut u32).cast(),
            &mut len,
        );
    }
    value != 0
}

// 只读任务栏控件的类型和矩形。空间不足时退至工作区，避免挡住系统按钮。
fn slot(mut ranges: Vec<(i32, i32)>, left: i32, right: i32, scale: f64) -> Option<(i32, i32)> {
    let gap = (8. * scale).round() as i32;
    let full = (358. * scale).round() as i32;
    let min = (216. * scale).round() as i32;
    let mut x = left + gap;
    ranges.sort_unstable();
    for (start, end) in ranges {
        if end <= left || start >= right {
            continue;
        }
        if start - gap - x >= min {
            return Some((x, full.min(start - gap - x)));
        }
        x = x.max(end + gap);
        if x > left + (200. * scale) as i32 {
            break;
        }
    }
    None
}

pub fn locate(area: (i32, i32), scale: f64) -> Option<(i32, i32, i32, i32)> {
    unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED).ok().ok()?;
        let value = query(area, scale);
        CoUninitialize();
        value
    }
}
unsafe fn query(area: (i32, i32), scale: f64) -> Option<(i32, i32, i32, i32)> {
    let hwnd = FindWindowW(w!("Shell_TrayWnd"), None).ok()?;
    let mut rect = RECT::default();
    GetWindowRect(hwnd, &mut rect).ok()?;
    let h = rect.bottom - rect.top;
    if (rect.left - area.0).abs() > 3
        || (rect.top - area.1).abs() > 3
        || !(30.0..=105.0).contains(&(h as f64 / scale))
    {
        return None;
    }
    let api: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok()?;
    let task = api.ElementFromHandle(hwnd).ok()?;
    let cache = api.CreateCacheRequest().ok()?;
    cache.AddProperty(UIA_ControlTypePropertyId).ok()?;
    cache.AddProperty(UIA_BoundingRectanglePropertyId).ok()?;
    let elements = task
        .FindAllBuildCache(
            TreeScope_Descendants,
            &api.CreateTrueCondition().ok()?,
            &cache,
        )
        .ok()?;
    let mut ranges = Vec::new();
    for i in 0..elements.Length().ok()? {
        let el = elements.GetElement(i).ok()?;
        let kind = el.CachedControlType().ok()?;
        if ![
            UIA_ButtonControlTypeId,
            UIA_ListItemControlTypeId,
            UIA_CheckBoxControlTypeId,
            UIA_EditControlTypeId,
            UIA_MenuItemControlTypeId,
            UIA_SplitButtonControlTypeId,
        ]
        .contains(&kind)
        {
            continue;
        }
        let r = el.CachedBoundingRectangle().ok()?;
        if r.bottom > rect.top && r.top < rect.bottom && r.right > r.left {
            ranges.push((r.left, r.right))
        }
    }
    if ranges.len() < 3 {
        return None;
    }
    // 正式版与实时预览同时存在时，给已显示的音乐条留出位置。
    use windows_sys::Win32::UI::WindowsAndMessaging as wm;
    let mut other = std::ptr::null_mut();
    let mut start = rect.left;
    for _ in 0..12 {
        other = wm::FindWindowExW(
            std::ptr::null_mut(),
            other,
            w!("Tauri Window").as_ptr(),
            w!("薄荷音乐 · 任务栏播放器").as_ptr(),
        );
        if other.is_null() {
            break;
        }
        let mut pid = 0;
        wm::GetWindowThreadProcessId(other, &mut pid);
        if pid == std::process::id() || wm::IsWindowVisible(other) == 0 {
            continue;
        }
        let mut r = windows_sys::Win32::Foundation::RECT::default();
        if wm::GetWindowRect(other, &mut r) != 0 && r.top < rect.bottom && r.bottom > rect.top {
            if r.left <= start + (16. * scale) as i32 {
                start = start.max(r.right)
            } else {
                ranges.push((r.left, r.right))
            }
        }
    }
    let (x, width) = slot(ranges, start, rect.right, scale)?;
    let visible = h.min((56. * scale).round() as i32);
    Some((x, rect.top + (h - visible) / 2, width, visible))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn respects_start_and_widgets() {
        assert_eq!(slot(vec![(620, 664)], 0, 2560, 1.), Some((8, 358)));
        assert_eq!(slot(vec![(620, 664)], 366, 2560, 1.), Some((374, 238)));
        assert_eq!(
            slot(vec![(0, 110), (550, 593)], 0, 1920, 1.),
            Some((118, 358))
        );
        assert_eq!(
            slot(
                vec![(0, 48), (48, 96), (96, 144), (144, 195), (195, 242)],
                0,
                1280,
                1.
            ),
            None
        );
        assert_eq!(slot(vec![(420, 473)], 0, 1920, 1.5), Some((12, 396)));
    }
}
