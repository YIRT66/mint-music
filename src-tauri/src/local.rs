use serde::Serialize;
use std::{
    collections::{hash_map::DefaultHasher, HashSet},
    fs,
    hash::{Hash, Hasher},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

const EXTENSIONS: &[&str] = &["mp3", "m4a", "aac", "flac", "ogg", "opus", "wav", "webm"];

#[derive(Serialize)]
pub struct SongFile {
    id: String,
    path: PathBuf,
    name: String,
}

fn supported(path: &Path) -> bool {
    path.is_file()
        && path
            .extension()
            .and_then(|x| x.to_str())
            .is_some_and(|x| EXTENSIONS.contains(&x.to_ascii_lowercase().as_str()))
}

// 拖入项必须来自系统的真实投放事件。网页只能消费一次，不能提交任意文件路径。
#[derive(Default)]
pub struct DroppedPaths(Mutex<Option<(Instant, Vec<PathBuf>)>>);

pub fn remember_drop(app: &AppHandle, paths: &[PathBuf]) {
    if let Some(drops) = app.try_state::<DroppedPaths>() {
        if let Ok(mut guard) = drops.0.lock() {
            *guard = Some((Instant::now(), paths.to_vec()));
        }
    }
}

fn take_drop(app: &AppHandle) -> Result<Vec<PathBuf>, String> {
    let state = app.state::<DroppedPaths>();
    let (_, paths) = state.0.lock().map_err(|_| "请重新拖入文件")?
        .take().filter(|(at, _)| at.elapsed() < Duration::from_secs(20))
        .ok_or("拖入的文件已失效，请重新拖入")?;
    let mut selected = Vec::new();
    for path in paths {
        let Ok(metadata) = path.symlink_metadata() else { continue };
        if metadata.is_symlink() { continue }
        #[cfg(windows)]
        {
            use std::os::windows::fs::MetadataExt;
            if metadata.file_attributes() & 0x400 != 0 { continue }
        }
        if metadata.is_dir() {
            selected.extend(scan_folder(path));
        } else if supported(&path) {
            selected.push(path);
        }
    }
    if selected.is_empty() {
        return Err("没有找到可导入的音频文件".into());
    }
    Ok(selected)
}

// 只扫描用户选定或拖入的目录。跳过符号链接和 Windows 目录联接，避免循环和越界。
fn scan_folder(root: PathBuf) -> Vec<PathBuf> {
    let mut stack = vec![root];
    let mut files = Vec::new();
    while let Some(dir) = stack.pop() {
        let Ok(entries) = fs::read_dir(dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let Ok(kind) = entry.file_type() else {
                continue;
            };
            if kind.is_symlink() {
                continue;
            }
            #[cfg(windows)]
            {
                use std::os::windows::fs::MetadataExt;
                if !entry
                    .metadata()
                    .is_ok_and(|m| m.file_attributes() & 0x400 == 0)
                {
                    continue;
                }
            }
            let path = entry.path();
            if kind.is_dir() {
                stack.push(path);
            } else if kind.is_file() && supported(&path) {
                files.push(path);
            }
        }
    }
    files.sort();
    files
}

fn path_key(path: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        PathBuf::from(path.to_string_lossy().to_lowercase())
    }
    #[cfg(not(windows))]
    {
        path.to_path_buf()
    }
}

#[tauri::command]
pub async fn local_files(
    app: AppHandle,
    pick: bool,
    folder: Option<bool>,
    dropped: Option<bool>,
    remove: Option<String>,
) -> Result<Vec<SongFile>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let file = crate::data_directory(&app)
            .map_err(|_| "无法打开音乐目录")?
            .join("files.json");
        let mut paths: Vec<PathBuf> = if file.exists() {
            serde_json::from_slice(&fs::read(&file).map_err(|_| "无法读取音乐索引")?)
                .map_err(|_| "本地音乐索引损坏")?
        } else {
            vec![]
        };
        let folder = folder.unwrap_or(false);
        let selected = if dropped.unwrap_or(false) {
            take_drop(&app)?
        } else if folder {
            match app
                .dialog()
                .file()
                .blocking_pick_folder()
                .and_then(|p| p.into_path().ok())
            {
                Some(dir) => {
                    let found = scan_folder(dir);
                    if found.is_empty() {
                        return Err("此文件夹及其子目录中没有可读取的音频文件".into());
                    }
                    found
                }
                None => Vec::new(),
            }
        } else if pick {
            app.dialog()
                .file()
                .add_filter("Audio", EXTENSIONS)
                .blocking_pick_files()
                .unwrap_or_default()
                .into_iter()
                .filter_map(|p| p.into_path().ok())
                .filter(|p| supported(p))
                .collect()
        } else {
            Vec::new()
        };
        let old_len = paths.len();
        let mut seen: HashSet<_> = paths.iter().map(|p| path_key(p)).collect();
        paths.extend(selected.into_iter().filter(|p| seen.insert(path_key(p))));
        let mut songs = vec![];
        paths.retain(|path| {
            let mut hash = DefaultHasher::new();
            path.hash(&mut hash);
            let id = format!("file-{:x}", hash.finish());
            if remove.as_ref() == Some(&id) {
                return false;
            }
            if supported(path) && app.asset_protocol_scope().allow_file(path).is_ok() {
                let name = path
                    .file_stem()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned();
                songs.push(SongFile {
                    id,
                    path: path.to_owned(),
                    name,
                });
            }
            true
        });
        if old_len != paths.len() {
            let temp = file.with_extension("tmp");
            fs::write(
                &temp,
                serde_json::to_vec(&paths).map_err(|_| "无法编码音乐索引")?,
            )
            .and_then(|_| fs::rename(temp, file))
            .map_err(|_| "保存音乐索引失败")?;
        }
        Ok(songs)
    })
    .await
    .map_err(|_| "导入本地歌曲失败".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recursive_audio_import() {
        let root = std::env::temp_dir().join(format!("mint-audio-scan-{}", std::process::id()));
        let sub = root.join("专辑");
        fs::create_dir(&root).unwrap();
        fs::create_dir(&sub).unwrap();
        let files = [root.join("a.MP3"), sub.join("b.FlAc"), sub.join("封面.jpg")];
        for f in &files {
            fs::write(f, []).unwrap();
        }
        let found = scan_folder(root.clone());
        for f in &files {
            fs::remove_file(f).unwrap();
        }
        fs::remove_dir(sub).unwrap();
        fs::remove_dir(root).unwrap();
        assert_eq!(found, files[..2]);
        #[cfg(windows)]
        assert_eq!(path_key(Path::new("A.MP3")), path_key(Path::new("a.mp3")));
    }
}
