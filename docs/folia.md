# Folia 歌词舞台

薄荷音乐 2.3.11 集成了 [Folia v0.8.6](https://github.com/chthollyphile/folia-major/tree/770fe5c925249bd1ae43b91cf067cfd819c777ed) 的歌词可视化模块。歌曲仍由薄荷音乐播放，切换画面时不需要重新打开音源。Folia 的独立播放器、账号服务与音源插件不包含在这个模块中。

## 找到想要的画面

| 样式 |  |  |  |
| --- | --- | --- | --- |
| 商籁 Sonnet | 凝彩 Tempera | 绘光 Lumière | 花火 Hanabi |
| 时计 Pendolo | 雾笺 Nebbia | 町景 Machi | 隐喻 Metaphor |
| 镜台 Diorama | 米偌 Miro | 莫奈 Monet | 云阶 Partita |
| 流光 Luminous | 心象 Mindscape | 群唱 Cappella | 回环 Claddagh |
| 倾诉 Tilt | 浮名 Fume | 调谐 Tune | 静止 Still |

在「舞台设置」切换样式后，打开「样式参数」调整该样式。静止样式没有额外参数。「背景」提供隐现、空、莫奈、漫游、通用和嵌入六个面板。嵌入只接受 HTTPS 地址，会连接对应网站，网站也可能禁止嵌入。部分图形效果依赖 WebView2 的硬件加速和显卡能力。

## 构建同一版本

1. 从 [v2.3.11 发行页](https://github.com/YIRT66/mint-music/releases/tag/v2.3.11) 下载本仓库源码以及 `Folia-v0.8.6-renderer-source.tar.gz`。将后者保留为压缩包，放在根目录的 `package.json` 旁。压缩包包含固定版本的渲染源码，以及雾笺依赖的 AnimCJK 笔顺数据与许可。若省略压缩包，脚本会用 Git 获取上游标签并核对提交，还需从 GitHub 下载笔顺数据。
2. 在源码根目录运行 `npm ci` 和 `npm run build:folia`。需要 Git、tar 和 npm 依赖源。脚本会验证随附压缩包的 SHA-256，将上游文件和依赖隔离在 `output/renderer/`，生成 `public/folia-local/`。仓库不保存生成的脚本和依赖目录。
3. 运行 `npm run desktop` 启动桌面版，或用 `npm run package` 生成 Windows 安装包。重新生成渲染器后请重启开发服务。跳过渲染器构建时，前端仅启用薄荷引擎。

## 接入范围

- [foliaBridge.mjs](../src/foliaBridge.mjs) 转换歌词、逐字时间和间奏边界。[FoliaStage.jsx](../src/FoliaStage.jsx) 传递播放时间、封面、频谱和设置，在离开舞台时释放渲染器。
- [driver.tsx](../integrations/folia-tools/driver.tsx) 将上游渲染器、分词、群唱识别、背景和参数面板挂载在独立的 React 根节点。样式和弹层通过 Shadow DOM 隔离。
- [build.mjs](../integrations/folia-tools/build.mjs) 生成样式图标、笔画数据和许可文件，调整弹层位置及网页背景协议，移除远程字体规则。资源随桌面应用分发。默认使用本地渲染，薄荷引擎的在线分镜功能由另一条路径处理。

上游版权属于 chthollyphile 与 Folia 贡献者。相关代码与组合发行版按 [GNU AGPL v3](../integrations/folia-tools/LICENSE) 提供。改动说明见 [NOTICE.txt](../integrations/folia-tools/NOTICE.txt)，素材和依赖说明见 [NOTICE.md](../NOTICE.md)。

## 在线分镜的数据范围

使用 Folia 时，舞台不会调用薄荷的云端分镜接口。切到薄荷引擎并选择云端自动分镜后，客户端会发送各段的情绪分布、速度、重复度、位置和间隔等数值。自行配置模型并手动生成分镜时，请求会把歌名、风格提示和抽取的歌词发送到所选接口。

## 2.3.7 适配

浮名模式按当前歌词的实际边界取景，暂停跳转时刷新画面。渲染器在独立 Shadow DOM 中补齐居中样式。原文和翻译共用播放时间轴，开场引导复用浮名的背景绘制模块。
