<p align="center"><img src="public/mint.png" width="76" alt="薄荷音乐图标"></p>

<h1 align="center">薄荷音乐 · Mint Music</h1>

<p align="center">为 Windows 设计的音乐播放器，整合本地曲库、私人漫游与独立音频输出。</p>

<p align="center">
  <a href="https://music.tyxowo.top/">官网与下载</a> ·
  <a href="https://github.com/YIRT66/mint-music/releases">版本记录</a> ·
  <a href="docs/architecture.md">架构与数据流</a>
</p>

<p align="center">
  <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-18241f?style=flat-square">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-08755a?style=flat-square">
  <img alt="MIT" src="https://img.shields.io/badge/license-MIT-18241f?style=flat-square">
</p>

![薄荷音乐发现页，含私人漫游与内置器乐曲](website/assets/discover.png)

薄荷音乐把本地文件、平台收藏和私人漫游放进同一个播放队列。关掉主窗口后，可以从系统托盘切歌，让桌面歌词留在屏幕上。直播或录制时，可以单独捕获 `MintAudio.exe`，保留通话和系统提示音原有的输出设备。

## 从一首歌开始

| 想做什么 | 在哪里操作 |
| --- | --- |
| 离线听歌 | 打开「本地音乐」，选择文件，或直接试听内置的六首器乐小样 |
| 带回喜欢的歌 | 进入「账号与音源」，连接平台，选择「导入喜欢」。重复导入会跳过已有收藏 |
| 只听视频里的音乐 | 从哔哩哔哩页面切换到听歌模式，展开队列或全屏播放 |
| 把歌词放在桌面 | 开启桌面歌词，调整字体、透明度和时间偏移，再锁定位置 |
| 更换播放器背景 | 点播放器的调色板，选择照片、静音循环视频或已安装的 Wallpaper Engine 视频壁纸 |
| 分开音乐与通话 | 在 Windows 音量合成器或虚拟声卡中选择「薄荷音乐 · 音频输出」 |

<p align="center"><img src="website/assets/player.png" width="49%" alt="黑胶唱片与逐字歌词"> <img src="website/assets/design.png" width="49%" alt="播放背景实时预览"></p>

## 安装

面向 **Windows 10 / 11 x64**，需要 WebView2 Runtime。前往 [发行页面](https://github.com/YIRT66/mint-music/releases/latest) 下载 Windows 安装程序，或将免安装 ZIP 完整解压到同一目录。当前发布的 Windows 文件未做 Authenticode 签名。可将下列命令输出与发行页提供的 SHA-256 比对。

```powershell
Get-FileHash .\MintMusic-Setup-2.3.5-x64.exe -Algorithm SHA256
```

## 从源码构建

使用 Node.js 22.12 或更高版本、npm、Rust stable 和 Visual Studio C++ Build Tools。安装 Windows SDK 与 WebView2 后，在 PowerShell 中运行以下命令。

```powershell
git clone https://github.com/YIRT66/mint-music.git
Set-Location mint-music
npm ci
npm run desktop
```

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 在浏览器预览 React 界面，默认端口 15190。托盘、桌面歌词和音频进程需要桌面版 |
| `npm run build:audio` | 编译独立音频进程并放入 Tauri 资源目录 |
| `npm run build` | 构建前端静态资源 |
| `npm run package` | 构建 Windows NSIS 安装包，输出到 `src-tauri/target/release/bundle/nsis/` |

## 项目边界

此仓库包含桌面客户端、音频进程和官网前端。线上账号、曲库同步与部分平台适配依赖独立运行的服务，服务端和运维配置不在仓库中。桌面版在编译时从 [config/client.json](config/client.json) 读取公开服务地址。浏览器开发代理可用 `MINT_DEV_SERVER` 指向兼容服务。本地文件播放无需账号。

网易云本机登录在独立 WebView2 配置中完成。平台歌单导入同步曲目信息，不下载音频。平台内容的可用性取决于账号授权、地区、接口状态和播放权限。Wallpaper Engine 场景及网页项目仅使用作者提供的预览图。

## 许可与致谢

原创代码采用 [MIT](LICENSE) 许可证。构建使用 [Tauri](https://tauri.app/)、[React](https://react.dev/)、[CPAL](https://github.com/RustAudio/cpal)、[GSAP](https://gsap.com/) 和 [Lucide](https://lucide.dev/)。第三方依赖和素材适用各自许可，详见 [素材与第三方声明](NOTICE.md)。

薄荷音乐是一款独立播放器，与所支持的平台无隶属关系。
