use std::ffi::c_void;
use std::{
    fs::{self, File, OpenOptions},
    io,
    path::PathBuf,
};
#[link(name = "kernel32")]
extern "system" {
    fn CreateEventW(
        attributes: *mut c_void,
        manual: i32,
        initial: i32,
        name: *const u16,
    ) -> *mut c_void;
    fn SetEvent(event: *mut c_void) -> i32;
    fn WaitForSingleObject(event: *mut c_void, ms: u32) -> u32;
    fn CloseHandle(handle: *mut c_void) -> i32;
}
fn directory() -> io::Result<PathBuf> {
    let root = if std::env::var("MINT_TEST").as_deref() == Ok("1") {
        std::env::temp_dir().join(format!(
            "mint-instance-test-{}",
            std::env::var("MINT_INSTANCE_TEST")
                .ok()
                .and_then(|v| v.parse::<u32>().ok())
                .unwrap_or_else(std::process::id)
        ))
    } else {
        PathBuf::from(std::env::var_os("APPDATA").ok_or(io::ErrorKind::NotFound)?)
            .join("studio.mint.music.v2")
    };
    let dir = root.join("instances");
    fs::create_dir_all(&dir)?;
    Ok(dir)
}
fn lock_file(path: PathBuf) -> io::Result<File> {
    OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(path)
}
fn event(pid: u32) -> io::Result<usize> {
    let name: Vec<u16> = format!("Local\\MintMusic.Activate.{pid}\0")
        .encode_utf16()
        .collect();
    let raw = unsafe { CreateEventW(std::ptr::null_mut(), 0, 0, name.as_ptr()) };
    if raw.is_null() {
        return Err(io::Error::last_os_error());
    }
    Ok(raw as usize)
}
pub struct Instance {
    _slot: File,
    handle: usize,
}
impl Instance {
    pub fn listen(self, app: tauri::AppHandle) {
        std::thread::spawn(move || {
            let slot = self;
            while unsafe { WaitForSingleObject(slot.handle as *mut _, u32::MAX) } == 0 {
                crate::show_player(&app)
            }
            unsafe {
                CloseHandle(slot.handle as *mut _);
            }
        });
    }
}
// 启动时串行登记，系统自动释放崩溃进程的文件锁。已多开时重新启用限制不关闭现有窗口。
pub fn enter() -> io::Result<Option<Instance>> {
    let dir = directory()?;
    let gate = lock_file(dir.join("startup.lock"))?;
    gate.lock()?;
    let single = !dir.join("multiple").exists();
    for entry in fs::read_dir(&dir)? {
        let path = entry?.path();
        if path.extension().and_then(|s| s.to_str()) != Some("slot") {
            continue;
        }
        let Some(pid) = path
            .file_stem()
            .and_then(|s| s.to_str())
            .and_then(|s| s.parse::<u32>().ok())
        else {
            continue;
        };
        let file = lock_file(path.clone())?;
        match file.try_lock() {
            Ok(()) => {
                drop(file);
                let _ = fs::remove_file(path);
            }
            Err(std::fs::TryLockError::WouldBlock) if single => {
                let handle = event(pid)?;
                unsafe {
                    windows_sys::Win32::UI::WindowsAndMessaging::AllowSetForegroundWindow(pid);
                    SetEvent(handle as *mut _);
                    CloseHandle(handle as *mut _);
                }
                return Ok(None);
            }
            Err(std::fs::TryLockError::Error(e)) => return Err(e),
            _ => {}
        }
    }
    let pid = std::process::id();
    let slot = lock_file(dir.join(format!("{pid}.slot")))?;
    slot.lock()?;
    Ok(Some(Instance {
        _slot: slot,
        handle: event(pid)?,
    }))
}
#[tauri::command]
pub fn single_instance(
    window: tauri::WebviewWindow,
    enabled: Option<bool>,
) -> Result<bool, String> {
    if window.label() != "main" {
        return Err("仅限主窗口".into());
    }
    let dir = directory().map_err(|_| "无法读取启动设置")?;
    let path = dir.join("multiple");
    match enabled {
        Some(true) if path.exists() => fs::remove_file(&path).map_err(|_| "无法启用单实例")?,
        Some(false) => fs::write(&path, b"1").map_err(|_| "无法保存多开设置")?,
        _ => {}
    }
    Ok(!path.exists())
}
