//! 只读取已安装的 Wallpaper Engine 项目。禁止执行脚本、解包或访问项目外路径。
use serde::Serialize;
use serde_json::Value;
use std::{
    collections::{hash_map::DefaultHasher, HashSet},
    fs,
    hash::{Hash, Hasher},
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager, WebviewWindow};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Wallpaper {
    id: String,
    title: String,
    kind: String,
    preview: Option<PathBuf>,
    file: Option<PathBuf>,
}
#[cfg(windows)]
fn steam_dir() -> Option<PathBuf> {
    use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ};
    let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<_>>();
    let mut buf = [0u16; 1024];
    let mut bytes = std::mem::size_of_val(&buf) as u32;
    let result = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            wide(r"Software\Valve\Steam").as_ptr(),
            wide("SteamPath").as_ptr(),
            RRF_RT_REG_SZ,
            std::ptr::null_mut(),
            buf.as_mut_ptr().cast(),
            &mut bytes,
        )
    };
    if result != 0 {
        return None;
    }
    Some(PathBuf::from(String::from_utf16_lossy(
        &buf[..buf.iter().position(|c| *c == 0)?],
    )))
}
#[cfg(not(windows))]
fn steam_dir() -> Option<PathBuf> {
    None
}

fn libraries(steam: &Path) -> Vec<PathBuf> {
    let mut roots = vec![steam.to_owned()];
    if let Ok(vdf) = fs::read_to_string(steam.join("steamapps/libraryfolders.vdf")) {
        for line in vdf.lines() {
            let mut fields = line.split('"');
            if fields.nth(1) != Some("path") {
                continue;
            }
            if let Some(path) = fields.nth(1) {
                let p = PathBuf::from(path.replace(r"\\", r"\"));
                if p.is_absolute() && !p.to_string_lossy().starts_with(r"\\") && !roots.contains(&p)
                {
                    roots.push(p)
                }
            }
        }
    }
    roots
}
fn asset(root: &Path, declared: &Value, extensions: &[&str]) -> Option<PathBuf> {
    let name = declared.as_str()?;
    if name.contains(':')
        || name.starts_with(['\\', '/'])
        || Path::new(name)
            .components()
            .any(|p| matches!(p, std::path::Component::ParentDir))
    {
        return None;
    }
    let path = root.join(name);
    if !extensions.contains(&path.extension()?.to_str()?.to_ascii_lowercase().as_str()) {
        return None;
    }
    let resolved = path.canonicalize().ok()?;
    if !resolved.starts_with(root.canonicalize().ok()?)
        || !resolved.is_file()
        || !extensions.contains(
            &resolved
                .extension()?
                .to_str()?
                .to_ascii_lowercase()
                .as_str(),
        )
    {
        return None;
    }
    Some(path)
}
fn project(root: &Path) -> Option<Wallpaper> {
    let meta = root.join("project.json");
    let info = fs::symlink_metadata(&meta).ok()?;
    if !info.is_file() || info.len() > 2_000_000 {
        return None;
    }
    let text = fs::read_to_string(meta).ok()?;
    let entry: Value = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
    let kind = entry["type"].as_str()?.to_ascii_lowercase();
    if !matches!(kind.as_str(), "video" | "scene" | "web") {
        return None;
    }
    let preview = asset(
        root,
        &entry["preview"],
        &["jpg", "jpeg", "gif", "webp", "png"],
    );
    let file = if kind == "video" {
        asset(root, &entry["file"], &["mp4", "webm", "m4v"])
    } else {
        None
    };
    if file.is_none() && preview.is_none() {
        return None;
    }
    let title = entry["title"]
        .as_str()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(root.file_name()?.to_str()?)
        .chars()
        .take(140)
        .collect();
    let mut hash = DefaultHasher::new();
    root.hash(&mut hash);
    Some(Wallpaper {
        id: format!("{:016x}", hash.finish()),
        title,
        kind,
        preview,
        file,
    })
}
fn list(steam: &Path, id: Option<&str>) -> Vec<Wallpaper> {
    let mut seen = HashSet::new();
    let mut rows = Vec::new();
    for lib in libraries(steam) {
        for path in [
            "steamapps/workshop/content/431960",
            "steamapps/common/wallpaper_engine/projects/myprojects",
            "steamapps/common/wallpaper_engine/projects/defaultprojects",
        ] {
            let base = lib.join(path);
            let Ok(children) = fs::read_dir(&base) else {
                continue;
            };
            let Ok(canonical) = base.canonicalize() else {
                continue;
            };
            for dir in children.flatten() {
                let root = dir.path();
                if !dir.file_type().is_ok_and(|v| v.is_dir()) {
                    continue;
                }
                let mut hash = DefaultHasher::new();
                root.hash(&mut hash);
                if id.is_some_and(|v| v != format!("{:016x}", hash.finish())) {
                    continue;
                }
                if !root.canonicalize().is_ok_and(|r| r.starts_with(&canonical)) {
                    continue;
                }
                if let Some(row) = project(&root) {
                    if seen.insert(row.id.clone()) {
                        rows.push(row);
                    }
                    if id.is_some() {
                        return rows;
                    }
                }
            }
        }
    }
    rows.sort_by_key(|v| (v.file.is_none(), v.title.to_lowercase()));
    rows
}
#[tauri::command]
pub async fn wallpaper_engine(
    app: AppHandle,
    window: WebviewWindow,
    id: Option<String>,
) -> Result<Vec<Wallpaper>, String> {
    if window.label() != "main" {
        return Err("仅限主窗口".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let Some(steam) = steam_dir() else {
            return Ok(vec![]);
        };
        let mut items = list(&steam, id.as_deref());
        let scope = app.asset_protocol_scope();
        for item in &mut items {
            if let Some(preview) = &item.preview {
                scope
                    .allow_file(preview)
                    .map_err(|_| "无法访问壁纸缩略图")?;
            }
            if id.is_some() {
                if let Some(path) = &item.file {
                    scope.allow_file(path).map_err(|_| "无法访问视频壁纸")?;
                }
            }
        }
        Ok(items)
    })
    .await
    .map_err(|_| "扫描壁纸库失败")?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn workshop_paths() {
        let base = std::env::temp_dir().join(uuid::Uuid::new_v4().simple().to_string());
        let root = base.join("steamapps/workshop/content/431960/123");
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("test.mp4"), b"fixture").unwrap();
        fs::write(
            root.join("project.json"),
            r#"{"title":"test","type":"Video","file":"test.mp4"}"#,
        )
        .unwrap();
        let rows = list(&base, None);
        assert_eq!(rows.len(), 1);
        assert!(list(&base, Some(&rows[0].id))[0].file.is_some());
        assert!(asset(&root, &Value::String("../test.mp4".into()), &["mp4"]).is_none());
        assert!(asset(&root, &Value::String("project.json".into()), &["mp4"]).is_none());
        fs::remove_dir_all(base).unwrap();
    }
}
