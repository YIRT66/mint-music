use serde::Serialize;
use std::{
    collections::hash_map::DefaultHasher,
    fs,
    hash::{Hash, Hasher},
    path::{Path, PathBuf},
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

#[tauri::command]
pub async fn local_files(
    app: AppHandle,
    pick: bool,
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
        if pick {
            let selected = app
                .dialog()
                .file()
                .add_filter("Audio", EXTENSIONS)
                .blocking_pick_files()
                .unwrap_or_default();
            for path in selected.into_iter().filter_map(|p| p.into_path().ok()) {
                if supported(&path) && !paths.contains(&path) {
                    paths.push(path);
                }
            }
        }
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
        if pick || remove.is_some() {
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
