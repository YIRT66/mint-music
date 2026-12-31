//! 只转发受信任的播放解析结果。随机句柄有时效，不向网页暴露通用 HTTP 请求能力。
use reqwest::{
    header::{CONTENT_RANGE, CONTENT_TYPE, RANGE},
    Client, Url,
};
use std::{
    collections::HashMap,
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{
    http::{Request, Response},
    Manager,
};
use uuid::Uuid;
#[derive(Clone)]
struct Grant {
    urls: Vec<Url>,
    kind: &'static str,
    created: Instant,
}
pub struct Streams {
    entries: Mutex<HashMap<String, Grant>>,
    pub http: Client,
}
pub(crate) fn valid_media(url: &Url, kind: &str) -> bool {
    url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && url.port().is_none()
        && url.domain().is_some_and(|h| {
            if kind == "netease" {
                h.ends_with(".music.126.net") || h.ends_with(".music.163.com")
            } else if kind == "qq" {
                h.ends_with(".qqmusic.qq.com") || h.ends_with(".music.tc.qq.com")
            } else if kind == "cloud" {
                h.contains('.') && !h.ends_with(".localhost") && !h.ends_with(".local")
            } else {
                h.ends_with(".bilivideo.com")
                    || h.ends_with(".bilivideo.cn")
                    || h.ends_with(".bilibili.com")
            }
        })
}
impl Streams {
    pub fn new() -> Result<Self, reqwest::Error> {
        Ok(Self{entries:Mutex::default(),http:Client::builder().redirect(reqwest::redirect::Policy::none())
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36")
            .tcp_nodelay(true).pool_idle_timeout(Duration::from_secs(120))
            .connect_timeout(Duration::from_secs(7)).timeout(Duration::from_secs(18)).build()?})
    }
    pub fn add(&self, uri: &str, kind: &'static str) -> Result<String, String> {
        self.offer(vec![uri], kind)
    }
    pub fn offer(&self, uris: Vec<&str>, kind: &'static str) -> Result<String, String> {
        let urls: Vec<_> = uris
            .into_iter()
            .filter_map(|s| Url::parse(s).ok())
            .filter(|v| valid_media(v, kind))
            .take(4)
            .collect();
        if urls.is_empty() {
            return Err("不支持此播放地址".into());
        }
        let mut grants = self.entries.lock().unwrap();
        grants.retain(|_, g| g.created.elapsed().as_secs() < 21600);
        if grants.len() >= 192 {
            if let Some(key) = grants
                .iter()
                .min_by_key(|(_, g)| g.created)
                .map(|(id, _)| id.clone())
            {
                grants.remove(&key);
            }
        }
        let id = Uuid::new_v4().simple().to_string();
        grants.insert(
            id.clone(),
            Grant {
                urls,
                kind,
                created: Instant::now(),
            },
        );
        Ok(format!("http://mintstream.localhost/{id}"))
    }
    pub fn clear_cloud(&self) {
        self.entries
            .lock()
            .unwrap()
            .retain(|_, g| !matches!(g.kind, "cloud" | "netease" | "qq"));
    }
    pub fn clear_site(&self, provider: &str) {
        self.entries
            .lock()
            .unwrap()
            .retain(|_, g| g.kind != provider);
    }
}
fn byte_range(s: &str) -> Option<(u64, u64)> {
    let (a, b) = s.strip_prefix("bytes=")?.split_once('-')?;
    let start = a.parse::<u64>().ok()?;
    // 首包缩小到 64 KiB，后续分段保持 1 MiB，减少切歌时废弃的下载。
    let size = if start == 0 { 64 * 1024 } else { 1024 * 1024 };
    let cap = start.checked_add(size - 1)?;
    let end = if b.is_empty() {
        cap
    } else {
        cap.min(b.parse().ok()?)
    };
    (start <= end).then_some((start, end))
}
fn base(status: u16) -> tauri::http::response::Builder {
    Response::builder()
        .status(status)
        .header("Access-Control-Allow-Origin", "*")
        .header("Access-Control-Allow-Headers", "range")
        .header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
        .header(
            "Access-Control-Expose-Headers",
            "Content-Range, Accept-Ranges, Content-Length",
        )
        .header("Cache-Control", "no-store")
        .header("X-Content-Type-Options", "nosniff")
}
async fn read(state: &Streams, req: Request<Vec<u8>>) -> Result<Response<Vec<u8>>, u16> {
    if req.method() == "OPTIONS" {
        return base(204).body(vec![]).map_err(|_| 500u16);
    }
    if req.method() != "GET" && req.method() != "HEAD" {
        return Err(405);
    }
    let key = req.uri().path().trim_start_matches('/');
    let grant = state
        .entries
        .lock()
        .unwrap()
        .get(key)
        .filter(|g| g.created.elapsed().as_secs() < 21600)
        .cloned()
        .ok_or(404u16)?;
    let (start, end) = byte_range(
        req.headers()
            .get(RANGE)
            .and_then(|r| r.to_str().ok())
            .unwrap_or("bytes=0-"),
    )
    .ok_or(416u16)?;
    let mut failure = 502;
    for (i, url) in grant.urls.iter().enumerate() {
        match segment(
            state,
            &grant,
            url.clone(),
            start,
            end,
            req.method() == "HEAD",
        )
        .await
        {
            Ok(response) => {
                if i > 0 {
                    if let Some(g) = state.entries.lock().unwrap().get_mut(key) {
                        if let Some(index) = g.urls.iter().position(|u| u == url) {
                            g.urls.swap(0, index);
                        }
                    }
                }
                return Ok(response);
            }
            Err(code) => {
                failure = code;
                if !matches!(code, 403 | 404 | 410 | 500..=599) {
                    break;
                }
            }
        }
    }
    Err(failure)
}
async fn segment(
    state: &Streams,
    grant: &Grant,
    mut url: Url,
    start: u64,
    end: u64,
    head: bool,
) -> Result<Response<Vec<u8>>, u16> {
    for _ in 0..4 {
        let mut call = state
            .http
            .request(
                if head {
                    reqwest::Method::HEAD
                } else {
                    reqwest::Method::GET
                },
                url.clone(),
            )
            .header(RANGE, format!("bytes={start}-{end}"))
            .header("Accept-Encoding", "identity");
        if grant.kind == "netease" {
            call = call.header("Referer", "https://music.163.com/");
        } else if grant.kind == "qq" {
            call = call.header("Referer", "https://y.qq.com/");
        } else if grant.kind != "cloud" {
            call = call.header("Referer", "https://www.bilibili.com/");
        }
        let mut res = call.send().await.map_err(|_| 502u16)?;
        if res.status().is_redirection() {
            let location = res
                .headers()
                .get("location")
                .and_then(|v| v.to_str().ok())
                .ok_or(502u16)?;
            url = url.join(location).map_err(|_| 502u16)?;
            if !valid_media(&url, grant.kind) {
                return Err(403);
            }
            continue;
        }
        if !res.status().is_success() {
            return Err(res.status().as_u16());
        }
        let mime = match grant.kind {
            "video" => "video/mp4",
            "audio" => "audio/mp4",
            _ => res
                .headers()
                .get(CONTENT_TYPE)
                .and_then(|m| m.to_str().ok())
                .filter(|v| v.starts_with("audio/") || v.starts_with("video/"))
                .unwrap_or("application/octet-stream"),
        };
        let mut result = base(res.status().as_u16())
            .header("Content-Type", mime)
            .header("Accept-Ranges", "bytes");
        if let Some(range) = res.headers().get(CONTENT_RANGE) {
            result = result.header(CONTENT_RANGE, range);
        }
        if head {
            if let Some(n) = res.headers().get(reqwest::header::CONTENT_LENGTH) {
                result = result.header("Content-Length", n);
            }
            return result.body(Vec::new()).map_err(|_| 500u16);
        }
        let mut body =
            Vec::with_capacity(res.content_length().unwrap_or(0).min(1024 * 1024) as usize);
        let limit = if res.status() == 206 {
            1024 * 1024 * 2
        } else {
            64 * 1024 * 1024
        };
        if res.content_length().is_some_and(|n| n > limit as u64) {
            return Err(413);
        }
        while let Some(chunk) = res.chunk().await.map_err(|_| 502u16)? {
            if body.len() + chunk.len() > limit {
                return Err(413);
            }
            body.extend_from_slice(&chunk);
        }
        let size = body.len();

        return result
            .header("Content-Length", size)
            .body(body)
            .map_err(|_| 500u16);
    }
    Err(502)
}
pub fn handle(
    ctx: tauri::UriSchemeContext<'_, tauri::Wry>,
    req: Request<Vec<u8>>,
    responder: tauri::UriSchemeResponder,
) {
    if ctx.webview_label() != "main" {
        responder.respond(base(403).body(Vec::<u8>::new()).unwrap());
        return;
    }
    let app = ctx.app_handle().clone();
    tauri::async_runtime::spawn(async move {
        let res = read(&app.state::<Streams>(), req)
            .await
            .unwrap_or_else(|code| base(code).body(vec![]).unwrap());
        responder.respond(res);
    });
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cloud_playback_handle() {
        let streams = Streams::new().unwrap();
        let source = "https://music.example.org/demo.mp3";
        let address = streams.add(source, "cloud").unwrap();
        let id = address
            .strip_prefix("http://mintstream.localhost/")
            .unwrap();
        assert_eq!(id.len(), 32);
        assert!(id
            .bytes()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase()));
        assert_eq!(streams.entries.lock().unwrap()[id].urls[0].as_str(), source);
        assert!(streams
            .add("http://music.example.org/demo.mp3", "cloud")
            .is_err());
        assert!(streams.add(&address, "cloud").is_err());
        streams.clear_cloud();
        assert!(!streams.entries.lock().unwrap().contains_key(id));
    }
    #[test]
    fn ranges_and_origins() {
        assert!(valid_media(
            &Url::parse("https://isure.stream.qqmusic.qq.com/a").unwrap(),
            "qq"
        ));
        assert!(!valid_media(
            &Url::parse("https://isure.stream.qqmusic.qq.com.invalid/a").unwrap(),
            "qq"
        ));
        assert!(valid_media(
            &Url::parse("https://m10.music.126.net/test").unwrap(),
            "netease"
        ));
        assert!(!valid_media(
            &Url::parse("https://m10.music.126.net.invalid/test").unwrap(),
            "netease"
        ));
        assert_eq!(byte_range("bytes=0-"), Some((0, 64 * 1024 - 1)));
        assert_eq!(byte_range("bytes=0-1"), Some((0, 1)));
        assert_eq!(byte_range("bytes=25-"), Some((25, 1048600)));
        for value in [
            "bytes=2-1",
            "bytes=-1",
            "bytes=0-1,3-4",
            "bytes=18446744073709551615-",
        ] {
            assert!(byte_range(value).is_none());
        }
        for value in [
            "http://foo.bilivideo.com/",
            "https://127.0.0.1/",
            "https://a.bilivideo.com.evil.invalid/",
            "https://bilibili.com@test.net/",
        ] {
            assert!(!valid_media(&Url::parse(value).unwrap(), "audio"));
        }
        assert!(valid_media(
            &Url::parse("https://foo.bilivideo.com/sample").unwrap(),
            "audio"
        ));
    }
}
