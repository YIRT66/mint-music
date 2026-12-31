use flate2::{read::GzDecoder, write::GzEncoder, Compression};
use futures_util::future::{AbortHandle, Abortable};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::{fs, path::PathBuf, ptr, sync::Mutex, time::Duration};
use tauri::{AppHandle, State};
use windows_sys::Win32::{Foundation::LocalFree, Security::Cryptography::*};

pub struct Service {
    pub(crate) http: reqwest::Client,
    api_http: reqwest::Client,
    origin: String,
    token: Mutex<String>,
    profile: Mutex<Option<String>>,
    file: PathBuf,
    resolves: Mutex<HashMap<String, AbortHandle>>,
}

// 只读公开发行信息，不携带薄荷账号凭据，不下载或执行更新文件。
#[tauri::command]
pub async fn latest_release(
    service: State<'_, Service>,
    window: tauri::WebviewWindow,
) -> Result<Value, String> {
    if window.label() != "main" {
        return Err("仅限主窗口".into());
    }
    let request = |url: &str| {
        service.http.get(url)
            .header("User-Agent", concat!("MintMusic/", env!("CARGO_PKG_VERSION")))
            .timeout(Duration::from_secs(7))
    };
    if let Ok(response) = request("https://api.github.com/repos/YIRT66/mint-music/releases/latest")
        .header("Accept", "application/vnd.github+json")
        .send().await
    {
        if response.status().is_success() {
            if let Ok(release) = response.json::<Value>().await {
                if release["tag_name"].is_string() && release["draft"] == false && release["prerelease"] == false {
                    return Ok(json!({
                        "tag_name":release["tag_name"], "published_at":release["published_at"],
                        "body":release["body"], "draft":false, "prerelease":false
                    }));
                }
            }
        }
    }
    // 共享网络下 GitHub 匿名 API 可能已限流。只解析同仓库的正式发布标签，
    // 不跟随外部重定向，也不把主分支上尚未发布的版本推送给用户。
    let response = request("https://github.com/YIRT66/mint-music/releases/latest")
        .send().await.map_err(|_|"无法连接 GitHub")?;
    if !response.status().is_redirection() { return Err("无法确认正式发行版".into()); }
    let tag = response.headers().get(reqwest::header::LOCATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.strip_prefix("https://github.com/YIRT66/mint-music/releases/tag/v"))
        .filter(|v| v.split('.').count()==3 && v.split('.').all(|n| !n.is_empty() && n.len()<=8 && n.bytes().all(|b| b.is_ascii_digit())))
        .ok_or("无效的发布标签")?;
    let mut notes = String::new();
    let url = format!("https://raw.githubusercontent.com/YIRT66/mint-music/v{tag}/src/changes.md");
    if let Ok(resp) = request(&url).send().await {
        if resp.status().is_success() {
            notes = resp.text().await.unwrap_or_default();
        }
    }
    Ok(json!({"tag_name":format!("v{tag}"),"body":notes,"draft":false,"prerelease":false}))
}


// Windows DPAPI 使用当前用户的系统密钥。WebView 只接收用户信息。
fn protect(input: &[u8], encrypt: bool) -> Result<Vec<u8>, String> {
    let data = CRYPT_INTEGER_BLOB {
        cbData: input.len() as u32,
        pbData: input.as_ptr() as *mut u8,
    };
    let mut out = CRYPT_INTEGER_BLOB::default();
    unsafe {
        let ok = if encrypt {
            CryptProtectData(
                &data,
                ptr::null(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        } else {
            CryptUnprotectData(
                &data,
                ptr::null_mut(),
                ptr::null(),
                ptr::null(),
                ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 {
            return Err("Windows 无法读取或保存登录信息".into());
        }
        let result = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        LocalFree(out.pbData.cast());
        Ok(result)
    }
}

impl Service {
    pub fn profile(&self) -> Result<String, String> {
        if self.token.lock().unwrap().is_empty() {
            return Ok("guest".to_owned());
        }
        self.profile
            .lock()
            .unwrap()
            .clone()
            .ok_or_else(|| "请等待薄荷账号验证完成".into())
    }
    pub fn tag(&self) -> String {
        crate::media::session_tag(&self.token.lock().unwrap())
    }
    pub fn new(app: &AppHandle) -> Result<Self, Box<dyn std::error::Error>> {
        let dir = crate::data_directory(app)?;
        fs::create_dir_all(&dir)?;
        let file = dir.join("session.bin");
        let token = fs::read(&file)
            .ok()
            .and_then(|data| protect(&data, false).ok())
            .and_then(|bytes| String::from_utf8(bytes).ok())
            .unwrap_or_default();
        let config: Value = serde_json::from_str(include_str!("../../config/client.json"))?;
        let origin = config["serverUrl"]
            .as_str()
            .ok_or("缺少服务器地址")?
            .trim_end_matches('/')
            .to_owned();
        let url = reqwest::Url::parse(&origin)?;
        if url.scheme() != "https" && url.host_str() != Some("127.0.0.1") {
            return Err("服务器需要 HTTPS".into());
        }
        let transport = || reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .pool_idle_timeout(Duration::from_secs(90))
            .pool_max_idle_per_host(6)
            .tcp_keepalive(Duration::from_secs(30))
            .connect_timeout(Duration::from_secs(9))
            .timeout(Duration::from_secs(40));
        // API 允许协商 HTTP/2。旧协议连接池用于媒体和连接中断后的第二次尝试。
        let api_http = transport().http2_keep_alive_interval(Duration::from_secs(25))
            .http2_keep_alive_timeout(Duration::from_secs(8)).build()?;
        let http = transport().http1_only().build()?;
        Ok(Self {
            http,
            api_http,
            origin,
            token: Mutex::new(token),
            profile: Mutex::new(None),
            file,
            resolves: Mutex::new(HashMap::new()),
        })
    }

    fn clear(&self) -> Result<(), String> {
        self.profile.lock().unwrap().take();
        self.token.lock().unwrap().clear();
        for (_, handle) in self.resolves.lock().unwrap().drain() {
            handle.abort();
        }
        if self.file.exists() {
            fs::remove_file(&self.file).map_err(|_| "无法清除本地会话")?;
        }
        Ok(())
    }
}

#[tauri::command]
pub fn has_session(service: State<Service>) -> bool {
    !service.token.lock().unwrap().is_empty()
}

#[tauri::command]
pub fn forget_session(
    app: AppHandle,
    service: State<Service>,
    cache: State<crate::media::AudioCache>,
) -> Result<(), String> {
    if let Ok(dir) = crate::media::directory(&app) {
        cache.clear(&dir);
    }
    use tauri::Manager;
    app.state::<crate::streams::Streams>().clear_cloud();
    crate::music_site::close_all(&app);
    service.clear()
}

fn route_allowed(path: &str) -> bool {
    let route = path.split('?').next().unwrap_or_default();
    !route.contains(['%', '\\', '.'])
        && (matches!(
            route,
            "/v1/library"
                | "/v1/profile"
                | "/v1/devices"
                | "/v1/services/status"
                | "/v1/registration/options"
                | "/v1/auth/me"
                | "/v1/auth/login"
                | "/v1/auth/register"
                | "/v1/auth/logout"
                | "/v1/auth/email-code"
                | "/v1/auth/password-reset/code"
                | "/v1/auth/password-reset"
                | "/v1/auth/change-password"
        ) || route.starts_with("/v1/mobile/")
            || route.starts_with("/v1/legal/")
            || route.starts_with("/v1/devices/")
            || route == "/v1/rooms"
            || route.starts_with("/v1/rooms/")
            || route.starts_with("/v1/community/"))
}

// 只返回状态和错误种类，避免把网关页面、带签名的地址或凭据送到界面。
fn decode_body(bytes: &[u8]) -> Option<Value> {
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
    serde_json::from_slice(bytes).ok()
}

fn transport_failure(status: u16, error: reqwest::Error) -> Value {
    let failure = if error.is_connect() && status == 0 {
        "connect"
    } else if error.is_timeout() {
        "timeout"
    } else if status == 0 {
        "network"
    } else {
        "interrupted"
    };
    json!({"status":status, "failure":failure})
}

const MAX_JSON: usize = 16 * 1024 * 1024;
fn decode_payload(bytes: &[u8], gzip: bool) -> Option<Value> {
    if !gzip {
        return decode_body(bytes);
    }
    let mut inflated = Vec::new();
    GzDecoder::new(bytes)
        .take((MAX_JSON + 1) as u64)
        .read_to_end(&mut inflated)
        .ok()?;
    if inflated.len() > MAX_JSON {
        return None;
    }
    decode_body(&inflated)
}
fn compress_library(bytes: &[u8]) -> Option<Vec<u8>> {
    if bytes.len() < 8192 {
        return None;
    }
    let mut encoder = GzEncoder::new(Vec::new(), Compression::fast());
    encoder.write_all(bytes).ok()?;
    let data = encoder.finish().ok()?;
    (data.len() < bytes.len()).then_some(data)
}
async fn read_response(
    req: reqwest::RequestBuilder,
) -> Result<(reqwest::StatusCode, Value), Value> {
    let mut response = req.send().await.map_err(|e| transport_failure(0, e))?;
    let status = response.status();
    let gzip = response
        .headers()
        .get(reqwest::header::CONTENT_ENCODING)
        .is_some_and(|v| v == "gzip");
    let invalid = || json!({"status":status.as_u16(),"failure":"invalid"});
    let mut bytes =
        Vec::with_capacity(response.content_length().unwrap_or(0).min(256 * 1024) as usize);
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| transport_failure(status.as_u16(), e))?
    {
        if bytes.len() + chunk.len() > MAX_JSON {
            return Err(invalid());
        }
        bytes.extend_from_slice(&chunk);
    }
    let data = decode_payload(&bytes, gzip)
        .ok_or_else(|| json!({"status":status.as_u16(),"failure":"invalid"}))?;
    Ok((status, data))
}

#[tauri::command]
pub fn cancel_resolve(service: State<Service>, window: tauri::WebviewWindow, request_id: String) {
    if window.label() == "main" {
        if let Some(handle) = service.resolves.lock().unwrap().remove(&request_id) {
            handle.abort();
        }
    }
}

#[tauri::command]
pub async fn request(
    service: State<'_, Service>,
    cache: State<'_, crate::media::AudioCache>,
    window: tauri::WebviewWindow,
    path: String,
    method: String,
    body: Option<Value>,
    timeout_ms: Option<u64>,
    request_id: Option<String>,
    fallback: Option<bool>,
) -> Result<Value, String> {
    if window.label() != "main"
        || !route_allowed(&path)
        || !matches!(method.as_str(), "GET" | "POST" | "PUT" | "PATCH" | "DELETE")
    {
        return Err("无效的服务请求".into());
    }
    let auth = matches!(path.as_str(), "/v1/auth/login" | "/v1/auth/register");
    let token = service.token.lock().unwrap().clone();
    let client = if fallback.unwrap_or(false) { &service.http } else { &service.api_http };
    let mut req = client.request(
        method.parse().map_err(|_| "请求方法无效")?,
        format!("{}{}", service.origin, path),
    );
    req = req
        .header(reqwest::header::ACCEPT, "application/json")
        .header(reqwest::header::ACCEPT_ENCODING, "gzip")
        .timeout(Duration::from_millis(
            timeout_ms.unwrap_or(40000).clamp(1000, 40000),
        ));
    if !auth && !token.is_empty() && path != "/v1/mobile/stage/direct" {
        req = req.bearer_auth(&token);
    }
    if let Some(value) = &body {
        if path == "/v1/library" && method == "PUT" {
            let bytes = serde_json::to_vec(value).map_err(|_| "无法编码曲库")?;
            req = req.header(reqwest::header::CONTENT_TYPE, "application/json");
            req = if let Some(compressed) = compress_library(&bytes) {
                req.header(reqwest::header::CONTENT_ENCODING, "gzip")
                    .body(compressed)
            } else {
                req.body(bytes)
            };
        } else {
            req = req.json(&value);
        }
    }
    let resolve_id = request_id.filter(|id| {
        (path == "/v1/mobile/music/resolve"
            || path == "/v1/mobile/stage/direct"
            || (method == "GET"
                && [
                    "/v1/mobile/music/search?",
                    "/v1/mobile/music/playlists?",
                    "/v1/mobile/music/suggest?",
                ]
                .iter()
                .any(|prefix| path.starts_with(prefix))))
            && !id.is_empty()
            && id.len() <= 64
    });
    let result = if let Some(id) = resolve_id {
        let (handle, registration) = AbortHandle::new_pair();
        {
            let mut active = service.resolves.lock().unwrap();
            if active.contains_key(&id) {
                return Err("重复的播放请求".into());
            }
            active.insert(id.clone(), handle);
        }
        let response = Abortable::new(read_response(req), registration).await;
        service.resolves.lock().unwrap().remove(&id);
        match response {
            Ok(result) => result,
            Err(_) => return Ok(json!({"status":0,"failure":"cancelled"})),
        }
    } else {
        read_response(req).await
    };
    let (status, mut data) = match result {
        Ok(response) => response,
        Err(failure) => return Ok(failure),
    };
    if auth && status.is_success() {
        if !data["user"]["id"].is_string() {
            return Err("登录信息不完整，请重试".into());
        }
        let key = data
            .get_mut("token")
            .map(Value::take)
            .ok_or("缺少登录凭据")?;
        let key = key
            .as_str()
            .filter(|v| !v.is_empty())
            .ok_or("无效登录凭据")?;
        let bytes = protect(key.as_bytes(), true)?;
        fs::write(&service.file, bytes).map_err(|_| "无法保存登录信息")?;
        *service.token.lock().unwrap() = key.to_owned();
    } else if !token.is_empty() && token != *service.token.lock().unwrap() {
        return Err("账号已切换，请重试".into());
    }
    if (auth || path == "/v1/auth/me") && status.is_success() {
        if let Some(owner) = data["user"]["id"].as_str().filter(|s| !s.is_empty()) {
            *service.profile.lock().unwrap() = Some(crate::media::session_tag(&format!(
                "{}|{}",
                service.origin, owner
            )));
        }
    }
    if path == "/v1/mobile/music/resolve" && status.is_success() {
        if let Some(value) = &body {
            cache.remember(&token, &value["track"], &data);
            if let Some(url) = data["url"].as_str() {
                use tauri::Manager;
                let stream = window
                    .state::<crate::streams::Streams>()
                    .add(url, "cloud")?;
                data["url"] = json!(stream);
            }
        }
    }
    Ok(json!({"status":status.as_u16(),"data":data}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn gateway_and_body_errors_keep_status() {
        use std::io::{Read, Write};
        use std::net::TcpListener;
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            for response in [
                "HTTP/1.1 503 Unavailable\r\nConnection: close\r\n\r\n<html>offline</html>",
                "HTTP/1.1 200 OK\r\nContent-Length: 77\r\nConnection: close\r\n\r\n{\"url\":",
                "HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n{\"error\":\"denied\"}",
            ] {
                let (mut socket, _) = listener.accept().unwrap();
                let mut request = [0; 2048];
                assert!(socket.read(&mut request).unwrap() > 0);
                socket.write_all(response.as_bytes()).unwrap();
            }
        });
        tauri::async_runtime::block_on(async {
            let client = reqwest::Client::builder()
                .no_proxy()
                .timeout(Duration::from_secs(3))
                .build()
                .unwrap();
            let read = || read_response(client.get(&origin));
            assert_eq!(
                read().await.unwrap_err(),
                json!({"status":503,"failure":"invalid"})
            );
            assert_eq!(
                read().await.unwrap_err(),
                json!({"status":200,"failure":"interrupted"})
            );
            let (status, data) = read().await.unwrap();
            assert_eq!(status, 403);
            assert_eq!(data["error"], "denied");
        });
        server.join().unwrap();
    }
    #[test]
    fn compressed_library_roundtrip() {
        let data = json!({"tracks":(0..1200).map(|n|json!({"id":format!("ne-{n}"),"title":"模拟曲目","artist":"Mint Sessions"})).collect::<Vec<_>>()});
        let raw = serde_json::to_vec(&data).unwrap();
        let zipped = compress_library(&raw).unwrap();
        println!("library bytes {} -> {}", raw.len(), zipped.len());
        assert!(zipped.len() < raw.len() / 2);
        assert_eq!(decode_payload(&zipped, true).unwrap(), data);
        assert!(decode_payload(&zipped[..8], true).is_none());
        assert!(compress_library(b"{}").is_none());
    }
    #[test]
    fn api_responses() {
        assert_eq!(
            decode_body(b"\xef\xbb\xbf{\"ok\":true}"),
            Some(json!({"ok":true}))
        );
        assert_eq!(
            decode_body(b"{\"error\":\"denied\"}"),
            Some(json!({"error":"denied"}))
        );
        for bytes in [b"".as_slice(), b"<html>bad gateway</html>", b"{\"url\":"] {
            assert_eq!(decode_body(bytes), None);
        }
    }
    #[test]
    fn limited_routes() {
        assert!(route_allowed("/v1/mobile/music/search?q=%E4%B8%AD"));
        assert!(!route_allowed("/v1/mobile/../account"));
        assert!(!route_allowed("https://example.org/"));
    }
    #[test]
    fn local_session_round_trip() {
        let sealed = protect(b"mint-local-test", true).unwrap();
        assert_ne!(sealed, b"mint-local-test");
        assert_eq!(protect(&sealed, false).unwrap(), b"mint-local-test");
    }
}
