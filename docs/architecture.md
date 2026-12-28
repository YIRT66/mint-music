# 从点歌到输出

```mermaid
flowchart LR
    UI[React 播放队列] --> Cache[内存与 IndexedDB]
    Cache --> Native[Tauri 命令]
    Native --> Cloud[音乐服务]
    Native --> Site[隔离的官网会话]
    Native --> Stream[临时媒体句柄]
    Stream --> Web[WebView2 媒体解码]
    Local[本地文件] --> Web
    Web --> Audio[MintAudio.exe]
    Audio --> Device[Windows 音频设备]
```

## 选曲与切换

`src/usePlayer.js` 管理队列和当前播放请求。手动点歌优先复用同一首歌曲已发起的预解析，并取消其他待处理请求。切换账号或音源时，相应缓存和过期响应会失效。歌曲的临时播放地址不会作为曲库字段持久化。

`src-tauri/src/streams.rs` 在原生层校验媒体来源，为主窗口生成临时句柄，并处理范围请求。首段上限为 192 KiB，后续分段上限为 1 MiB。上游忽略 Range 时另有完整响应大小限制。

## 同步与缓存

`src/useLibrary.js` 先读取快照，再合并刷新期间的编辑。曲库按账号隔离，歌单、歌词与播放解析还有各自的有效期。大于等于 8 KiB 的曲库写入会尝试 gzip，只在压缩后更小时采用。响应解压后有 16 MiB 上限。

## 窗口与音频

主窗口、任务栏迷你播放器、桌面歌词使用各自的 WebView。桌面版通过 `audio-engine` 创建独立的 Windows 音频会话，便于按进程路由。背景视频静音循环，不作为播放队列的音源。

## 官网

`website/` 是静态前端，部署在站点根路径。下载区域从 `/releases/latest.json` 获取版本、安装包、免安装包和 Android 下载信息。本地预览可以在该目录运行静态文件服务器。

## 歌词舞台

播放器提供同一条音频时间线和频谱。封面墙、单曲和 PV 共享队列。PV 视图按用户选择挂载 Folia 或薄荷引擎，具体的模块边界和构建顺序见[歌词舞台](folia.md)。
