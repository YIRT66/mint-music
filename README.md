<p align="center"><img src="public/mint.png" width="76" alt="薄荷音乐图标"></p>

<h1 align="center">薄荷音乐 · Mint Music</h1>

<p align="center">为 Windows 设计的音乐播放器。浏览封面墙，听本地收藏，让歌词随音乐登上屏幕。</p>

<p align="center">
  <a href="https://github.com/YIRT66/mint-music/releases/tag/v2.3.11">下载 2.3.11</a> · <a href="https://music.tyxowo.top/">官网</a> ·
  <a href="https://github.com/YIRT66/mint-music/releases">版本记录</a> ·
  <a href="docs/architecture.md">架构与数据流</a>
</p>

<p align="center">
  <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-18241f?style=flat-square">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-08755a?style=flat-square">
  <img alt="2.3.11" src="https://img.shields.io/badge/Windows-2.3.11-18241f?style=flat-square">
</p>

薄荷音乐把本地文件、平台收藏和私人漫游放进同一个播放队列。关掉主窗口后，可以从系统托盘切歌，让桌面歌词留在屏幕上。直播或录制时，可以单独捕获 `MintAudio.exe`，保留通话和系统提示音原有的输出设备。

[网页版](https://music.tyxowo.top/player) 可直接使用浏览器打开。游客可导入本地音频，登录后可访问在线曲库。

## 2.3.11

[下载安装版](https://github.com/YIRT66/mint-music/releases/download/v2.3.11/MintMusic-Setup-2.3.11-x64.exe) · [下载免安装版](https://github.com/YIRT66/mint-music/releases/download/v2.3.11/MintMusic-Portable-2.3.11-x64.zip) · [SHA-256 校验值](https://github.com/YIRT66/mint-music/releases/download/v2.3.11/SHA256SUMS.txt)

切歌时，封面、歌名和歌词一起切换。此版本修复了上一首封面留在播放页、歌词被挤出屏幕的问题。大屏下的封面和歌词会随窗口调整，打开评论或播放队列时也会留出相应的空间。

本地曲库支持拖入文件夹、按格式筛选和按列排序。长歌单只渲染可见区域及相邻的曲目。播放队列中可以搜索、定位当前歌曲，移除歌曲后也可以撤销。

在「设置 → 外观与动效」可以预览纯英文启动动画，或切换到系统字体。在设置页按 `Ctrl + F` 可查找常用选项。

在「设置 → 账号与音源」查看各平台的连接状态和会员标记，切换音源、导入喜欢的歌曲或打开平台歌单。平台返回多档音质时，可以从歌曲菜单选择。会员优先播放只匹配歌名、歌手和时长相符的版本，播放权限由平台确认。

侧栏可以调整入口、顺序和折叠图标。设置、播放器与歌词舞台的分段按钮使用滑动选中效果，关闭动效后立即切换。封面墙会提前准备拖动方向上的图片。

「设置 → 插件管理」支持安装本地插件。插件默认关闭，启用前可查看申请的权限。参阅[插件接口与随身听示例](plugins/README.md)。

[查看本版改进与修复](src/changes.md) · 在「设置 → 关于」检查更新，自行决定是否下载和安装。

## 歌词舞台

从侧栏进入「歌词舞台」，在封面墙里选歌。点开单曲可以查看封面和歌词，再点封面返回原来的位置。切换到 PV，当前播放进度会接着走。

| 町景 · Machi | 花火 · Hanabi | 调谐 · Tune |
| :---: | :---: | :---: |
| ![霓虹街景中的歌词](docs/machi.jpg) | ![拼贴排版的歌词](docs/hanabi.jpg) | ![像素画与歌词](docs/tune.jpg) |

**歌词舞台默认使用 [Folia v0.8.6](https://github.com/chthollyphile/folia-major/tree/v0.8.6) 的渲染器**。自动模式为有歌词的歌曲选择「商籁」，为纯音乐选择「绘光」。从舞台右上角展开设置，可在 20 种样式间切换，调整当前样式的参数，或从「背景」更换图像、颜色与动态效果。不同样式有各自的可调项目。

在「设置 → 播放器 → PV 引擎」选择「薄荷」，即可使用薄荷的自动分镜、连续运镜和字体效果。原有播放器布局依然保留。详见[舞台实现与构建说明](docs/folia.md)。

## 从一首歌开始

| 想做什么 | 在哪里操作 |
| --- | --- |
| 调整播放速度 | 按 `=` 加速、`-` 减速、`0` 恢复原速。可在快捷键设置中改绑 |
| 离线听歌 | 打开「本地音乐」，选择音频文件或整个文件夹 |
| 带回喜欢的歌 | 进入「账号与音源」，连接平台，选择「导入喜欢」。重复导入会跳过已有收藏 |
| 只听视频里的音乐 | 从哔哩哔哩页面切换到听歌模式，展开队列或全屏播放 |
| 把歌词放在桌面 | 开启桌面歌词，调整字体、透明度和时间偏移，再锁定位置 |
| 更换播放器背景 | 点播放器的调色板，选择照片、静音循环视频或已安装的 Wallpaper Engine 视频壁纸 |
| 分开音乐与通话 | 在 Windows 音量合成器或虚拟声卡中选择「薄荷音乐 · 音频输出」 |

## 安装

面向 **Windows 10 / 11 x64**，需要 WebView2 Runtime。前往 [发行页面](https://github.com/YIRT66/mint-music/releases/latest) 下载 Windows 安装程序，或将免安装 ZIP 完整解压到同一目录。当前发布的 Windows 文件未做 Authenticode 签名。可将下列命令输出与发行页提供的 SHA-256 比对。

```powershell
Get-FileHash .\MintMusic-Setup-2.3.11-x64.exe -Algorithm SHA256
```

## 从源码构建

使用 Node.js 22.12 或更高版本、npm、Rust stable 和 Visual Studio C++ Build Tools。安装 Windows SDK 与 WebView2 后，在 PowerShell 中运行以下命令。

```powershell
git clone https://github.com/YIRT66/mint-music.git
Set-Location mint-music
git switch --detach v2.3.11
npm ci
npm run build:folia
npm run desktop
```

| 命令 | 用途 |
| --- | --- |
| `npm run build:folia` | 从固定版本的 Folia 源码构建渲染器和背景资源，首次构建或更新适配层后执行 |
| `npm run dev` | 在浏览器预览 React 界面，默认端口 15190。托盘、桌面歌词和音频进程需要桌面版 |
| `npm run build:audio` | 编译独立音频进程并放入 Tauri 资源目录 |
| `npm run build:web` | 构建网页版和官网，输出至 `output/player-web/website/` |
| `npm run build` | 构建前端静态资源 |
| `npm run package` | 构建 Windows NSIS 安装包，输出到 `src-tauri/target/release/bundle/nsis/` |

## 界面资源

启动字标由 [After Effects 脚本](design/startup/MintMusic.jsx) 绘制。深浅两套动画已随源码提供，日常构建无需安装 After Effects。界面默认使用 Inter 和 Noto Sans SC，字体按拉丁字符、常用中文与扩展字符分包。源码内含已生成的 WOFF2 文件，按需重新分包可使用 [字体处理脚本](tools/subset-ui-fonts.py)。

## 项目边界

此仓库包含桌面客户端、音频进程和官网前端。线上账号、曲库同步与部分平台适配依赖独立运行的服务，服务端和运维配置不在仓库中。桌面版在编译时从 [config/client.json](config/client.json) 读取公开服务地址。浏览器开发代理可用 `MINT_DEV_SERVER` 指向兼容服务。本地文件播放无需账号。

网易云本机登录在独立 WebView2 配置中完成。平台歌单导入同步曲目信息，不下载音频。平台内容的可用性取决于账号授权、地区、接口状态和播放权限。Wallpaper Engine 场景及网页项目仅使用作者提供的预览图。

## 许可与致谢

薄荷音乐原创部分保留 [MIT](LICENSE) 许可。感谢 [chthollyphile 和 Folia 贡献者](https://github.com/chthollyphile/folia-major) 提供歌词渲染器。Folia 和本项目的渲染器适配层采用 [GNU AGPL v3](integrations/folia-tools/LICENSE)，包含它们的 2.3.11 组合发行版按该许可提供。构建使用 [Tauri](https://tauri.app/)、[React](https://react.dev/)、[CPAL](https://github.com/RustAudio/cpal)、[GSAP](https://gsap.com/) 和 [Lucide](https://lucide.dev/)。第三方依赖和素材适用各自许可，详见 [素材与第三方声明](NOTICE.md)。

薄荷音乐是一款独立播放器，与所支持的平台无隶属关系。
