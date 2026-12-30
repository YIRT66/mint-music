use serde::Deserialize;
use std::{
    collections::{hash_map::DefaultHasher, HashMap},
    fs,
    hash::{Hash, Hasher},
    io::Write,
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_opener::OpenerExt;

#[derive(Deserialize)]
pub struct Item {
    id: String,
    title: String,
    artist: String,
    lyrics: String,
}
fn clean(s: &str) -> String {
    let value: String = s
        .chars()
        .filter(|c| !c.is_control() && !r#"<>:"/\|?*"#.contains(*c))
        .take(80)
        .collect();
    let v = value.trim_matches([' ', '.']);
    if v.is_empty() {
        "未命名".into()
    } else {
        v.into()
    }
}
fn root(app: &AppHandle) -> Result<PathBuf, String> {
    let base = if std::env::var("MINT_TEST").as_deref() == Ok("1") {
        crate::data_directory(app).map_err(|_| "测试目录不可用")?
    } else {
        app.path().download_dir().map_err(|_| "下载目录不可用")?
    };
    Ok(base.join("薄荷音乐"))
}
fn new_file(dest: &Path) -> std::io::Result<fs::File> {
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(dest)
}
fn write_one(dir: &Path, paths: &HashMap<String, PathBuf>, row: &Item) -> std::io::Result<()> {
    let src = paths.get(&row.id).ok_or(std::io::ErrorKind::NotFound)?;
    let ext = src
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("mp3")
        .to_lowercase();
    if !["mp3", "m4a", "aac", "flac", "ogg", "opus", "wav", "webm"].contains(&ext.as_str()) {
        return Err(std::io::ErrorKind::InvalidData.into());
    }
    let name = clean(&format!("{} - {}", row.artist, row.title));
    for n in 0..1000 {
        let stem = if n == 0 {
            name.clone()
        } else {
            format!("{name} ({n})")
        };
        let out = dir.join(format!("{stem}.{ext}"));
        let mut file = match new_file(&out) {
            Ok(f) => f,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        };
        let result = (|| -> std::io::Result<()> {
            let mut input = fs::File::open(src)?;
            std::io::copy(&mut input, &mut file)?;
            file.flush()
        })();
        drop(file);
        if let Err(e) = result {
            let _ = fs::remove_file(&out);
            return Err(e);
        }
        if !row.lyrics.is_empty() {
            if let Ok(mut lrc) = new_file(&dir.join(format!("{stem}.lrc"))) {
                let _ = lrc.write_all(row.lyrics.as_bytes());
            }
        }
        return Ok(());
    }
    Err(std::io::ErrorKind::AlreadyExists.into())
}
#[tauri::command]
pub async fn save_songs(
    app: AppHandle,
    window: WebviewWindow,
    items: Vec<Item>,
    folder: String,
) -> Result<usize, String> {
    if window.label() != "main"
        || items.is_empty()
        || items.len() > 100
        || items
            .iter()
            .any(|x| x.lyrics.len() > 500000 || x.title.len() + x.artist.len() > 4000)
    {
        return Err("下载参数无效".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut dir = root(&app)?;
        if !folder.is_empty() {
            dir = dir.join(clean(&folder));
        }
        fs::create_dir_all(&dir).map_err(|_| "无法创建下载文件夹")?;
        let index = crate::data_directory(&app)
            .map_err(|_| "曲库不可用")?
            .join("files.json");
        let files: Vec<PathBuf> = fs::read(index)
            .ok()
            .and_then(|v| serde_json::from_slice(&v).ok())
            .unwrap_or_default();
        let paths = files
            .into_iter()
            .map(|p| {
                let mut h = DefaultHasher::new();
                p.hash(&mut h);
                (format!("file-{:x}", h.finish()), p)
            })
            .collect();
        Ok(items
            .iter()
            .filter(|r| write_one(&dir, &paths, r).is_ok())
            .count())
    })
    .await
    .map_err(|_| "下载失败".to_string())?
}
#[tauri::command]
pub fn show_downloads(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Err("仅限主窗口".into());
    }
    app.opener()
        .open_path(root(&app)?.to_string_lossy(), None::<&str>)
        .map_err(|_| "无法打开下载目录".into())
}
