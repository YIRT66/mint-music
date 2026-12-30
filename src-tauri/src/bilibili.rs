use crate::streams::Streams;
use reqwest::{RequestBuilder, Url};
use scraper::{Html, Selector};
use serde_json::{json, Value};
use tauri::Manager;
const HOME: &str = "https://www.bilibili.com/";
fn valid_id(id: &str) -> bool {
    (id.len() == 12 && id.starts_with("BV") && id.bytes().all(|b| b.is_ascii_alphanumeric()))
        || (id.len() > 2
            && id.len() <= 20
            && id.starts_with("av")
            && id[2..].bytes().all(|b| b.is_ascii_digit()))
}
async fn fetch(call: RequestBuilder) -> Result<Vec<u8>, String> {
    let mut r = call
        .header("Referer", HOME)
        .send()
        .await
        .map_err(|_| "暂时无法连接哔哩哔哩")?;
    if !r.status().is_success() {
        return Err(format!("哔哩哔哩暂时无法访问（{}）", r.status().as_u16()));
    }
    let mut data = vec![];
    while let Some(chunk) = r.chunk().await.map_err(|_| "视频信息接收中断")? {
        if data.len() + chunk.len() > 5 * 1024 * 1024 {
            return Err("视频信息过大".into());
        }
        data.extend_from_slice(&chunk);
    }
    Ok(data)
}
async fn data(call: RequestBuilder) -> Result<Value, String> {
    let mut doc: Value = serde_json::from_slice(&fetch(call).await?)
        .map_err(|_| "哔哩哔哩返回了验证页，请稍后尝试或使用站内播放")?;
    if doc["code"] != 0 || doc["data"].is_null() {
        return Err(match doc["code"].as_i64() {
            Some(-101) => "B 站登录已失效，请重新登录",
            Some(-404) => "视频不存在或已下架",
            Some(-352 | -412) => "哔哩哔哩需要验证，请在站内打开",
            _ => "该内容暂不可用，请在哔哩哔哩查看权限",
        }
        .into());
    }
    Ok(doc["data"].take())
}
fn image(value: &str) -> String {
    let value = value.split('@').next().unwrap_or("");
    let src = if value.starts_with("//") {
        format!("https:{value}")
    } else {
        value.replacen("http://", "https://", 1)
    };
    if Url::parse(&src).is_ok_and(|url| {
        url.scheme() == "https"
            && url
                .domain()
                .is_some_and(|h| h.ends_with(".hdslb.com") || h.ends_with(".bilibili.com"))
    }) {
        format!("{src}@640w_360h_1c.webp")
    } else {
        String::new()
    }
}
fn parse_search(html: &str) -> Vec<Value> {
    let doc = Html::parse_document(html);
    let sel = |s| Selector::parse(s).unwrap();
    let (cards, href, img, title, author, duration) = (
        sel(".bili-video-card__wrap"),
        sel("a[href*='/video/BV']"),
        sel("img"),
        sel("h3"),
        sel(".bili-video-card__info--author"),
        sel(".bili-video-card__stats__duration"),
    );
    let mut seen = std::collections::HashSet::new();
    doc.select(&cards).filter_map(|card|{
        let url=card.select(&href).next()?.attr("href")?;
        let id=url.split("/video/").nth(1)?.split(['/', '?']).next()?;
        if !valid_id(id)||!seen.insert(id){return None}
        let text=|s:&Selector|card.select(s).next().map(|el|el.text().collect::<String>().trim().to_owned()).unwrap_or_default();
        let title=text(&title);if title.is_empty(){return None;}
        let seconds=text(&duration).split(':').fold(0u32,|n,v|n.saturating_mul(60).saturating_add(v.parse().unwrap_or(0)));
        let cover=card.select(&img).next().and_then(|el|el.attr("src")).map(image).unwrap_or_default();
        Some(json!({"bvid":id,"title":title,"artist":text(&author),"cover":cover,"duration":seconds}))
    }).take(48).collect()
}
async fn search(state: &Streams, term: &str, page: u32) -> Result<Value, String> {
    let body = fetch(
        state
            .http
            .get("https://search.bilibili.com/all")
            .query(&[("keyword", term), ("page", &page.to_string())]),
    )
    .await?;
    let rows = parse_search(&String::from_utf8_lossy(&body));
    if rows.is_empty() && !String::from_utf8_lossy(&body).contains("没有找到") {
        return Err("暂未获取到结果，换个关键词或在哔哩哔哩内搜索".into());
    }
    Ok(json!(rows))
}
fn short_target(url: &str) -> Option<(String, u32)> {
    let url = Url::parse(url).ok()?;
    if !matches!(
        url.host_str(),
        Some("www.bilibili.com" | "m.bilibili.com" | "bilibili.com")
    ) || !matches!(url.scheme(), "http" | "https")
    {
        return None;
    }
    let id = url.path().strip_prefix("/video/")?.split('/').next()?;
    if !valid_id(id) {
        return None;
    }
    Some((
        id.to_owned(),
        url.query_pairs()
            .find(|(k, _)| k == "p")
            .and_then(|(_, v)| v.parse().ok())
            .unwrap_or(1),
    ))
}
async fn detail(state: &Streams, key: &str, mut part: u32) -> Result<Value, String> {
    let mut id = key.to_string();
    if let Some(code) = key.strip_prefix("short:") {
        if code.is_empty() || code.len() > 32 || !code.bytes().all(|b| b.is_ascii_alphanumeric()) {
            return Err("短链接格式不正确".into());
        }
        let r = state
            .http
            .get(format!("https://b23.tv/{code}"))
            .send()
            .await
            .map_err(|_| "短链接暂时无法打开")?;
        let location = r
            .headers()
            .get("location")
            .and_then(|v| v.to_str().ok())
            .and_then(short_target)
            .ok_or("该短链接未指向公开投稿视频")?;
        id = location.0;
        part = location.1;
    }
    if !valid_id(&id) {
        return Err("请输入有效的 BV 号、av 号或视频链接".into());
    }
    let mut request = state
        .http
        .get("https://api.bilibili.com/x/web-interface/view");
    if let Some(aid) = id.strip_prefix("av") {
        request = request.query(&[("aid", aid)])
    } else {
        request = request.query(&[("bvid", id)])
    }
    let d = data(request).await?;
    let pages: Vec<_> = d["pages"]
        .as_array()
        .ok_or("未找到可播放的分集")?
        .iter()
        .take(1000)
        .map(
            |v| json!({"part":v["page"],"title":v["part"],"duration":v["duration"],"cid":v["cid"]}),
        )
        .collect();
    if part < 1 || part as usize > pages.len() {
        return Err("找不到这个分集，请检查链接中的分集编号".into());
    }
    let selected = &pages[part as usize - 1];
    Ok(
        json!({"bvid":d["bvid"],"cover":image(d["pic"].as_str().unwrap_or("")),"title":d["title"],"artist":d["owner"]["name"],"pages":pages,"part":part,"duration":selected["duration"],"cid":selected["cid"]}),
    )
}
fn stream_urls(item: &Value) -> Vec<&str> {
    let primary = item["baseUrl"]
        .as_str()
        .or_else(|| item["base_url"].as_str());
    let backups = item["backupUrl"]
        .as_array()
        .or_else(|| item["backup_url"].as_array());
    let mut urls: Vec<_> = primary
        .into_iter()
        .chain(backups.into_iter().flatten().filter_map(Value::as_str))
        .collect();
    urls.sort_by_key(|s| !s.starts_with("https://upos-"));
    urls.dedup();
    urls
}
// 使用独立的官网窗口完成登录，按薄荷账号隔离浏览器数据。
// 会话只用于 api.bilibili.com 上的固定接口，不进入 React、媒体转发或薄荷服务器。
fn official(url: &Url) -> bool {
    url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && url.port().is_none()
        && url
            .domain()
            .is_some_and(|h| h == "bilibili.com" || h.ends_with(".bilibili.com"))
}
fn browser(
    app: &tauri::AppHandle,
    owner: &str,
    login: bool,
) -> Result<Option<tauri::WebviewWindow>, String> {
    let label = format!("music-site-bili-{owner}");
    let dir = crate::data_directory(app)
        .map_err(|_| "无法打开用户目录")?
        .join("music-sites")
        .join(owner)
        .join("bilibili");
    if let Some(site) = app.get_webview_window(&label) {
        return Ok(Some(site));
    }
    if !login && !dir.exists() {
        return Ok(None);
    }
    std::fs::create_dir_all(&dir).map_err(|_| "无法创建 B 站登录目录")?;
    let blank = Url::parse("about:blank").unwrap();
    let site = tauri::WebviewWindowBuilder::new(app, &label, tauri::WebviewUrl::External(blank))
        .title("哔哩哔哩 · 官网登录")
        .inner_size(1050., 760.)
        .center()
        .data_directory(dir)
        .visible(false)
        .on_download(|_, _| false)
        .on_navigation(|url| url.as_str() == "about:blank" || official(url))
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .build()
        .map_err(|_| "无法创建 B 站登录窗口")?;
    Ok(Some(site))
}
fn api_request(
    state: &Streams,
    path: &str,
    session: &Option<reqwest::header::HeaderValue>,
) -> RequestBuilder {
    let req = state.http.get(format!("https://api.bilibili.com{path}"));
    if let Some(value) = session {
        req.header(reqwest::header::COOKIE, value.clone())
    } else {
        req
    }
}
fn session_cookie(
    site: &tauri::WebviewWindow,
) -> Result<Option<reqwest::header::HeaderValue>, String> {
    let cookies = site
        .cookies_for_url(Url::parse("https://api.bilibili.com/").unwrap())
        .map_err(|_| "无法读取 B 站登录状态")?;
    let Some(session) = cookies
        .iter()
        .find(|v| v.name() == "SESSDATA" && !v.value().is_empty())
    else {
        return Ok(None);
    };
    let mut value =
        reqwest::header::HeaderValue::from_str(&format!("SESSDATA={}", session.value()))
            .map_err(|_| "B 站登录已失效")?;
    value.set_sensitive(true);
    Ok(Some(value))
}
fn favorite_rows(d: &Value) -> Value {
    let rows:Vec<_>=d["medias"].as_array().into_iter().flatten().filter_map(|item|{
        let id=item["bvid"].as_str().filter(|s|valid_id(s))?;
        if item["type"].as_u64().unwrap_or(2)!=2 || item["attr"].as_u64().unwrap_or(0)&1!=0 || item["title"]=="已失效视频" {return None;}
        Some(json!({"bvid":id,"title":item["title"],"artist":item["upper"]["name"],"cover":image(item["cover"].as_str().unwrap_or("")),"duration":item["duration"]}))
    }).collect();
    json!({"items":rows,"more":d["has_more"]==true || d["has_more"]==1})
}
async fn account_action(
    app: &tauri::AppHandle,
    state: &Streams,
    owner: &str,
    action: &str,
    query: &str,
    page: u32,
) -> Result<Value, String> {
    let Some(site) = browser(app, owner, action == "login")? else {
        return if action == "account" || action == "logout" {
            Ok(json!({"signed":false}))
        } else {
            Err("请先登录哔哩哔哩".into())
        };
    };
    if action == "login" {
        site.navigate(Url::parse("https://passport.bilibili.com/login").unwrap())
            .map_err(|_| "无法打开 B 站官网")?;
        site.show().map_err(|_| "无法显示登录窗口")?;
        let _ = site.unminimize();
        let _ = site.set_focus();
        return Ok(json!({"open":true}));
    }
    if action == "logout" {
        site.clear_all_browsing_data()
            .map_err(|_| "未能清除 B 站登录，请重试")?;
        let _ = site.destroy();
        return Ok(json!({"signed":false}));
    }
    let session = session_cookie(&site)?;
    if session.is_none() {
        return if action == "account" {
            Ok(json!({"signed":false,"open":site.is_visible().unwrap_or(false)}))
        } else {
            Err("请重新登录哔哩哔哩".into())
        };
    }
    match action {
        "account" | "folders" => {
            let nav = data(api_request(state, "/x/web-interface/nav", &session)).await?;
            let uid = nav["mid"]
                .as_u64()
                .filter(|_| nav["isLogin"] == true)
                .ok_or("请重新登录哔哩哔哩")?;
            if action == "account" {
                if site.is_visible().unwrap_or(false) {
                    let _ = site.hide();
                    let _ = site.navigate(Url::parse("about:blank").unwrap());
                }
                return Ok(json!({"signed":true,"name":nav["uname"],"mid":uid.to_string()}));
            }
            let d = data(
                api_request(state, "/x/v3/fav/folder/created/list-all", &session)
                    .query(&[("up_mid", uid.to_string())]),
            )
            .await?;
            Ok(Value::Array(
                d["list"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|f| {
                        let id = f["id"].as_u64()?;
                        Some(
                            json!({"id":id.to_string(),"name":f["title"],"count":f["media_count"]}),
                        )
                    })
                    .collect(),
            ))
        }
        "favorites"
            if !query.is_empty()
                && query.len() <= 20
                && query.bytes().all(|b| b.is_ascii_digit()) =>
        {
            let d = data(
                api_request(state, "/x/v3/fav/resource/list", &session).query(&[
                    ("media_id", query),
                    ("pn", &page.to_string()),
                    ("ps", "20"),
                    ("platform", "web"),
                    ("order", "mtime"),
                ]),
            )
            .await?;
            Ok(favorite_rows(&d))
        }
        _ => Err("无效收藏夹".into()),
    }
}

async fn play(
    state: &Streams,
    id: &str,
    part: u32,
    session: &Option<reqwest::header::HeaderValue>,
) -> Result<Value, String> {
    let details = detail(state, id, part).await?;
    let video_id = details["bvid"].as_str().ok_or("无效视频编号")?;
    let cid = details["cid"].as_u64().ok_or("未获取到分集信息")?;
    let payload = data(api_request(state, "/x/player/playurl", session).query(&[
        ("bvid", video_id),
        ("cid", &cid.to_string()),
        ("fnval", "4048"),
        ("fourk", "1"),
        ("qn", "127"),
    ]))
    .await?;
    if payload["is_preview"] == 1
        || payload["is_preview"] == true
        || payload["is_drm"] == true
        || payload["is_drm"] == 1
    {
        return Err("此视频需要在哔哩哔哩内观看".into());
    }
    let dash = &payload["dash"];
    let mut audio: Vec<_> = dash["audio"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|v| v["codecs"].as_str().is_some_and(|s| s.starts_with("mp4a")))
        .collect();
    audio.sort_by_key(|v| std::cmp::Reverse(v["bandwidth"].as_u64()));
    let audio: Vec<_> = audio
        .into_iter()
        .filter_map(|v| state.offer(stream_urls(v), "audio").ok())
        .collect();
    let primary = audio.first().ok_or("未提供公开音轨，请在哔哩哔哩内播放")?;
    let mut picture: Vec<_> = dash["video"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|v| {
            v["codecs"].as_str().is_some_and(|s| {
                ["avc1", "hev1", "hvc1", "av01"]
                    .iter()
                    .any(|prefix| s.starts_with(prefix))
            }) && v["id"].as_u64().is_some_and(|n| n > 0)
        })
        .collect();
    picture.sort_by_key(|v| {
        (
            std::cmp::Reverse(v["id"].as_u64()),
            !v["codecs"].as_str().unwrap_or("").starts_with("avc1"),
        )
    });
    let choices: Vec<_> = picture
        .into_iter()
        .filter_map(|v| {
            state
                .offer(stream_urls(v), "video")
                .ok()
                .map(|url| json!({"url":url,"height":v["height"],"id":v["id"],"codecs":v["codecs"],"fps":v["frameRate"]}))
        })
        .collect();
    Ok(
        json!({"audio":primary,"audios":audio,"video":choices.first().map(|v|&v["url"]),"pictures":choices,"detail":details}),
    )
}
#[tauri::command]
pub async fn bili(
    window: tauri::WebviewWindow,
    service: tauri::State<'_, crate::service::Service>,
    state: tauri::State<'_, Streams>,
    action: String,
    query: String,
    page: u32,
) -> Result<Value, String> {
    if window.label() != "main" || page == 0 || page > 1000 || query.len() > 850 {
        return Err("无效的哔哩哔哩请求".into());
    }
    let owner = service.profile()?;
    if owner == "guest" {
        return Err("请先登录薄荷音乐".into());
    }
    let result = match action.as_str() {
        "login" | "logout" | "account" | "folders" | "favorites" => {
            account_action(window.app_handle(), &state, &owner, &action, &query, page).await
        }
        "search" if !query.is_empty() && page <= 50 => search(&state, &query, page).await,
        "detail" => detail(&state, &query, page).await,
        "play" => {
            let session = browser(window.app_handle(), &owner, false)?
                .as_ref()
                .map(session_cookie)
                .transpose()?
                .flatten();
            play(&state, &query, page, &session).await
        }
        "music" => {
            let items = data(
                state
                    .http
                    .get("https://api.bilibili.com/x/web-interface/ranking/region?rid=3&day=3"),
            )
            .await?;
            let rows:Vec<_>=items.as_array().into_iter().flatten().filter(|v|v["bvid"].as_str().is_some_and(valid_id)).take(24).map(|v|json!({"bvid":v["bvid"],"title":v["title"],"cover":image(v["pic"].as_str().unwrap_or("")),"artist":v["author"],"duration":v["duration"]})).collect();
            if rows.is_empty() {
                return search(&state, "音乐现场", 1).await;
            }
            Ok(json!(rows))
        }
        _ => Err("不支持此哔哩哔哩操作".into()),
    };
    if service.profile()? != owner {
        return Err("账号已切换".into());
    }
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_video_links() {
        assert_eq!(
            short_target("https://www.bilibili.com/video/BV1B7411m7LV?p=3")
                .unwrap()
                .1,
            3
        );
        assert!(short_target("https://www.bilibili.com.example.net/video/BV1B7411m7LV").is_none());
        assert!(!valid_id("av12?x=y"));
        assert!(!valid_id("BV123"));
        assert!(image("https://x.hdslb.com.example.net/evil").is_empty());
    }
    #[test]
    fn plain_text_results() {
        let result = parse_search(
            r#"<div class="bili-video-card__wrap"><a href="//www.bilibili.com/video/BV1B7411m7LV/"></a><img src="//i0.hdslb.com/bfs/a.jpg@200w"><h3>一段<em>音乐</em></h3><span class="bili-video-card__stats__duration">1:02:03</span></div>"#,
        );
        assert_eq!(result[0]["duration"], 3723);
        assert_eq!(result[0]["title"], "一段音乐");
    }
}
