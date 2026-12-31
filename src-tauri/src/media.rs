use crate::service::Service;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicU64, Ordering};
use std::{
    collections::{hash_map::DefaultHasher, HashMap},
    fs,
    hash::{Hash, Hasher},
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant, SystemTime},
};
use tauri::{AppHandle, Manager, State};
static LIMIT: AtomicU64 = AtomicU64::new(1024 * 1024 * 1024);
const SINGLE: u64 = 64 * 1024 * 1024;
const AGE: u64 = 24 * 3600;
#[derive(Default)]
pub struct AudioCache {
    drafts: Mutex<HashMap<String, (String, Instant)>>,
    epoch: Mutex<u64>,
}
fn key(name: &str) -> String {
    let mut h = DefaultHasher::new();
    name.hash(&mut h);
    format!("{:016x}", h.finish())
}
// 自动档沿用已有的缓存，其他音质按请求参数分开。参数不会作为文件路径使用。
fn track_key(id: &str, quality: &Value) -> String {
    if quality.is_null() {
        key(id)
    } else {
        key(&format!("{id}\0{quality}"))
    }
}
pub fn session_tag(token: &str) -> String {
    if token.is_empty() {
        String::new()
    } else {
        key(token)
    }
}
impl AudioCache {
    pub fn remember(&self, token: &str, track: &Value, result: &Value) {
        let (Some(id), Some(url)) = (track["id"].as_str(), result["url"].as_str()) else {
            return;
        };
        if token.is_empty()
            || result["playbackTrack"]["id"]
                .as_str()
                .is_some_and(|actual| actual != id)
            || (!track["quality"].is_null()
                && result["playbackTrack"]["quality"] != track["quality"])
            || track["vip"] == true
            || result["vip"] == true
            || result["playbackTrack"]["vip"] == true
            || result["cacheable"] == false
            || result["preview"] == true
            || !result["freeTrialInfo"].is_null()
            || result["trial"] == true
            || !url.starts_with("https://")
        {
            return;
        }
        let mut drafts = self.drafts.lock().unwrap();
        drafts.retain(|_, (_, at)| at.elapsed().as_secs() < 300);
        if drafts.len() > 96 {
            drafts.clear()
        }
        drafts.insert(
            format!(
                "{}-{}",
                session_tag(token),
                track_key(id, &track["quality"])
            ),
            (url.into(), Instant::now()),
        );
    }
    pub fn clear(&self, dir: &Path) {
        let mut version = self.epoch.lock().unwrap();
        *version += 1;
        self.drafts.lock().unwrap().clear();
        trim(dir, 0);
    }
}
fn trim(dir: &Path, limit: u64) -> u64 {
    let mut items = vec![];
    let mut total = 0;
    if let Ok(files) = fs::read_dir(dir) {
        for file in files.flatten() {
            let path = file.path();
            if !matches!(
                path.extension().and_then(|v| v.to_str()),
                Some("mp3" | "flac" | "m4a" | "ogg" | "wav" | "aac" | "webm" | "part")
            ) {
                continue;
            }
            let Ok(meta) = file.metadata() else { continue };
            let Ok(time) = meta.modified() else { continue };
            let age = time.elapsed().unwrap_or_default().as_secs();
            if path.extension().is_some_and(|v| v == "part") && age < 180 {
                continue;
            }
            if age > AGE || limit == 0 {
                let _ = fs::remove_file(path);
                continue;
            }
            total += meta.len();
            items.push((time, path, meta.len()));
        }
    }
    items.sort_by_key(|item| item.0);
    for (_, path, size) in items {
        if total <= limit {
            break;
        }
        if fs::remove_file(path).is_ok() {
            total -= size
        }
    }
    total
}
fn locate(dir: &Path, stem: &str) -> Option<PathBuf> {
    for ext in ["mp3", "flac", "m4a", "ogg", "wav", "aac", "webm"] {
        let path = dir.join(format!("{stem}.{ext}"));
        if let Ok(meta) = path.metadata() {
            if meta.len() > 0
                && meta
                    .modified()
                    .ok()?
                    .elapsed()
                    .unwrap_or_default()
                    .as_secs()
                    < AGE
            {
                return Some(path);
            }
            let _ = fs::remove_file(path);
        }
    }
    None
}
pub fn directory(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(crate::data_directory(app)
        .map_err(|_| "缓存目录不可用")?
        .join("audio-cache-v1"))
}
#[tauri::command]
pub async fn audio_cache(
    app: AppHandle,
    window: tauri::WebviewWindow,
    service: State<'_, Service>,
    cache: State<'_, AudioCache>,
    action: String,
    id: String,
    quality: Option<Value>,
) -> Result<Value, String> {
    if window.label() != "main" {
        return Err("只允许主窗口访问".into());
    }
    let dir = directory(&app)?;
    if action == "clear" {
        cache.clear(&dir);
        return Ok(json!(0));
    }
    if action == "limit" {
        let mb = id.parse::<u64>().map_err(|_| "缓存容量无效")?;
        if !matches!(mb, 256 | 512 | 1024 | 2048 | 4096) {
            return Err("缓存容量无效".into());
        }
        LIMIT.store(mb * 1024 * 1024, Ordering::Relaxed);
    }
    if action == "size" || action == "limit" {
        return Ok(json!(trim(&dir, LIMIT.load(Ordering::Relaxed))));
    }
    let tag = service.tag();
    if action == "namespace" {
        return Ok(json!(tag));
    }
    if tag.is_empty() || id.is_empty() || id.len() > 180 {
        return Ok(Value::Null);
    }
    let stem = format!(
        "{}-{}",
        tag,
        track_key(&id, &quality.unwrap_or(Value::Null))
    );
    if let Some(path) = locate(&dir, &stem) {
        if action == "remove" {
            let _ = fs::remove_file(path);
            return Ok(Value::Null);
        }
        app.asset_protocol_scope()
            .allow_file(&path)
            .map_err(|_| "无法读取缓存")?;
        return Ok(json!(path));
    }
    if action != "fill" {
        return Ok(Value::Null);
    }
    let version = *cache.epoch.lock().unwrap();
    let Some((url, at)) = cache.drafts.lock().unwrap().remove(&stem) else {
        return Ok(Value::Null);
    };
    if at.elapsed().as_secs() > 300 {
        return Ok(Value::Null);
    }
    let mut response = service
        .http
        .get(url)
        .send()
        .await
        .map_err(|_| "歌曲暂时无法缓存")?;
    let headers = response.headers();
    if response.status() != 200
        || response.content_length().is_some_and(|n| n > SINGLE)
        || headers
            .get("cache-control")
            .and_then(|x| x.to_str().ok())
            .is_some_and(|v| v.to_ascii_lowercase().contains("no-store"))
    {
        return Ok(Value::Null);
    }
    let mime = headers
        .get("content-type")
        .and_then(|x| x.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("");
    let ext = match mime {
        "audio/mp4" | "audio/x-m4a" => "m4a",
        "audio/flac" | "audio/x-flac" => "flac",
        "audio/aac" => "aac",
        "audio/ogg" => "ogg",
        "audio/wav" | "audio/x-wav" => "wav",
        "audio/webm" => "webm",
        "audio/mpeg" | "audio/mp3" | "application/octet-stream" => "mp3",
        _ => return Ok(Value::Null),
    };
    fs::create_dir_all(&dir).map_err(|_| "无法建立缓存目录")?;
    let path = dir.join(format!("{stem}.{ext}"));
    let tmp = dir.join(format!(
        "{stem}-{}.part",
        SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos()
    ));
    let result = async {
        let mut file = fs::File::create(&tmp).map_err(|_| "无法写入缓存")?;
        let mut size = 0;
        while let Some(chunk) = response.chunk().await.map_err(|_| "音频传输中断")? {
            size += chunk.len() as u64;
            if size > SINGLE || service.tag() != tag || *cache.epoch.lock().unwrap() != version {
                return Err("缓存已取消");
            }
            file.write_all(&chunk).map_err(|_| "无法写入缓存")?;
        }
        drop(file);
        if size < 1024 {
            return Err("音频数据为空");
        }
        let lock = cache.epoch.lock().unwrap();
        if *lock != version || service.tag() != tag {
            return Err("缓存已取消");
        }
        fs::rename(&tmp, &path).map_err(|_| "无法保存缓存")?;
        trim(&dir, LIMIT.load(Ordering::Relaxed));
        Ok(())
    }
    .await;
    if let Err(e) = result {
        let _ = fs::remove_file(&tmp);
        return Err(e.into());
    }
    Ok(json!(true))
}

// 只在歌手本名、译名或别名一致时补充文字资料，不替换当前平台的歌曲。
#[tauri::command]
pub async fn biography(window: tauri::WebviewWindow, name: String) -> Result<Value, String> {
    let term = name.trim();
    if window.label() != "main" || term.is_empty() || term.chars().count() > 90 {
        return Err("歌手名称无效".into());
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(6))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("MintMusic/2.1")
        .build()
        .map_err(|_| "资料服务不可用")?;
    let data: Value = client
        .get("https://music.163.com/api/search/get")
        .query(&[
            ("s", term),
            ("type", "100"),
            ("limit", "10"),
            ("offset", "0"),
        ])
        .send()
        .await
        .map_err(|_| "无法获取资料")?
        .json()
        .await
        .map_err(|_| "无法读取资料")?;
    let same = |v: &Value| {
        v.as_str()
            .is_some_and(|s| s.trim().eq_ignore_ascii_case(term))
    };
    let item = data["result"]["artists"]
        .as_array()
        .and_then(|rows| {
            rows.iter().find(|v| {
                same(&v["name"])
                    || same(&v["trans"])
                    || v["alias"].as_array().is_some_and(|a| a.iter().any(same))
            })
        })
        .ok_or("未找到匹配的歌手")?;
    let id = item["id"].as_u64().ok_or("未找到歌手编号")?;
    let d: Value = client
        .get(format!("https://music.163.com/api/v1/artist/{id}"))
        .send()
        .await
        .map_err(|_| "无法获取歌手资料")?
        .json()
        .await
        .map_err(|_| "无法读取歌手资料")?;
    let a = &d["artist"];
    if a["id"].as_u64() != Some(id) {
        return Err("歌手资料不可用".into());
    }
    Ok(
        json!({"name":a["name"],"briefDesc":a["briefDesc"],"picUrl":a["picUrl"],"alias":a["alias"],"trans":a["trans"],"source":"netease"}),
    )
}
// 只接受预定义的公开音乐资料请求，平台凭据不会随此请求发出。
#[tauri::command]
pub async fn catalog(
    window: tauri::WebviewWindow,
    kind: String,
    provider: String,
    id: String,
    page: u32,
) -> Result<Value, String> {
    let search = provider == "netease" && matches!(kind.as_str(), "findArtists" | "findAlbums");
    if window.label() != "main"
        || id.trim().is_empty()
        || (search && id.chars().count() > 200)
        || (!search && (id.len() > 25 || !id.bytes().all(|v| v.is_ascii_digit())))
    {
        return Err("资料编号无效".into());
    }
    let page = page.clamp(1, 100);
    let url = match (provider.as_str(), kind.as_str()) {
        ("bodian", "artist") => format!("https://bd-api.kuwo.cn/api/service/artist/{id}"),
        ("bodian", "songs") => format!(
            "https://bd-api.kuwo.cn/api/service/artist/music/{id}?artistId={id}&pn={page}&rn=50"
        ),
        ("bodian", "albums") => {
            format!("https://bd-api.kuwo.cn/api/service/artist/album/{id}?pn={page}&rn=50")
        }
        ("bodian", "album") => {
            format!("https://bd-api.kuwo.cn/api/service/album/music/{id}?pn={page}&rn=100")
        }
        ("netease", "artist") => format!("https://music.163.com/api/v1/artist/{id}"),
        ("netease", "findArtists" | "findAlbums") => {
            let mut url = reqwest::Url::parse("https://music.163.com/api/search/get")
                .map_err(|_| "搜索地址无效")?;
            url.query_pairs_mut()
                .append_pair("s", id.trim())
                .append_pair("type", if kind == "findArtists" { "100" } else { "10" })
                .append_pair("limit", "30")
                .append_pair("offset", &((page - 1) * 30).to_string());
            url.to_string()
        }
        ("netease", "songs") => format!(
            "https://music.163.com/api/v1/artist/songs?id={id}&order=hot&limit=50&offset={}",
            (page - 1) * 50
        ),
        ("netease", "albums") => {
            format!(
                "https://music.163.com/api/artist/albums/{id}?offset={}&limit=50",
                (page - 1) * 50
            )
        }
        ("netease", "album") => format!("https://music.163.com/api/album/{id}"),
        _ => return Err("当前音源未提供这项资料".into()),
    };
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "资料服务不可用")?;
    let data: Value = client
        .get(url)
        .header("User-Agent", "MintMusic/2.1")
        .header("plat", "win")
        .header("api-ver", "application/json")
        .send()
        .await
        .map_err(|_| "无法连接资料服务")?
        .error_for_status()
        .map_err(|_| "资料暂不可用")?
        .json()
        .await
        .map_err(|_| "无法读取资料")?;
    if data.get("code").is_some_and(|v| v != 200) {
        return Err("暂无公开资料".into());
    }
    Ok(data.get("data").cloned().unwrap_or(data))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bounded_files() {
        let root = std::env::temp_dir().join(format!("mint-cache-test-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("one.mp3"), [0; 16]).unwrap();
        fs::write(root.join("two.m4a"), [0; 20]).unwrap();
        assert!(locate(&root, "one").is_some());
        assert!(trim(&root, 20) <= 20);
        assert_eq!(trim(&root, 0), 0);
        assert!(locate(&root, "one").is_none());
        fs::remove_dir(root).unwrap();
    }
    #[test]
    fn playback_cache_partitions_quality() {
        assert_eq!(track_key("one", &Value::Null), key("one"));
        assert_ne!(track_key("one", &json!(320)), key("one"));
        assert_ne!(
            track_key("one", &json!("flac")),
            track_key("one", &json!(320))
        );
        let cache = AudioCache::default();
        let track = json!({"id":"kg-1","quality":320});
        cache.remember(
            "a",
            &track,
            &json!({"url":"https://example.org","playbackTrack":{"id":"kg-1"}}),
        );
        assert!(cache.drafts.lock().unwrap().is_empty());
        cache.remember(
            "a",
            &track,
            &json!({"url":"https://example.org","playbackTrack":track}),
        );
        assert_eq!(cache.drafts.lock().unwrap().len(), 1);
    }
    #[test]
    fn limits_sources() {
        let cache = AudioCache::default();
        cache.remember(
            "account",
            &json!({"id":"bd-1","vip":true}),
            &json!({"url":"https://example.org"}),
        );
        assert!(cache.drafts.lock().unwrap().is_empty());
        assert_ne!(session_tag("a"), session_tag("b"))
    }
}
