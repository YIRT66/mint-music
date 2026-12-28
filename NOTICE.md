# 素材与第三方声明

MIT 许可适用于本仓库的原创代码。项目名称、图标、录音、插画、界面截图和第三方标识不随代码许可证一并授权。各音乐平台、哔哩哔哩、Windows 和 Wallpaper Engine 的名称及标识归相应权利人所有，仅用于说明兼容性和识别服务。

- `public/sessions` 包含项目合成的六首器乐小样，配套封面位于 `public/art`。封面和漫游横幅使用图像生成工具制作。
- `website/assets` 包含应用图标、网页代码与三个 Mint Sessions 器乐试听片段。官网精选曲目《Time to Love》单独部署，音频不包含在仓库中。官网唱机由 CSS 和 SVG 绘制，歌词和歌单内容仅作功能演示。
- [CPAL](https://github.com/RustAudio/cpal) 的 Apache 2.0 许可文本随客户端一起分发，见 [OpenSource.txt](src-tauri/OpenSource.txt)。
- [GSAP](https://gsap.com/licensing/) 及其他第三方库按照各自的许可证提供。依赖版本由 npm 与 Cargo 锁文件记录。

构建与再分发时请核对所用依赖和素材的授权范围。

## Folia 与歌词舞台

- [Folia v0.8.6](https://github.com/chthollyphile/folia-major/tree/v0.8.6) © 2026 chthollyphile 与贡献者。固定提交为 `770fe5c925249bd1ae43b91cf067cfd819c777ed`。上游渲染器、适配层与包含它们的发行版适用 [GNU AGPL v3](integrations/folia-tools/LICENSE)。薄荷音乐原有 MIT 授权继续有效。
- [发行页](https://github.com/YIRT66/mint-music/releases/tag/v2.3.7) 提供配套渲染器源码及许可汇编。构建脚本和改动说明位于 [integrations/folia-tools](integrations/folia-tools/NOTICE.txt) 与 [docs/folia.md](docs/folia.md)。渲染器中的像素字体、笔画、分词、群唱素材和着色器等保留各自许可，构建时汇集到 `public/folia-local/licenses/`。
- 薄荷舞台使用的得意黑、马善政、龙藏体、站酷小薇和站酷快乐随附 [SIL OFL 许可文本](public/fonts)。[摄影署名](public/stage-art/credits.md) 记录原图、作者和处理方式，绘画与天文影像的来源见 [OpenSource.txt](src-tauri/OpenSource.txt)。
- 文档中的三张舞台截图来自薄荷音乐运行时，展示 Folia 渲染效果。演示歌词用于说明排版。

开发者头像由朱翎提供，仅作作者标识。漫游风景照片的作者、来源及授权见[摄影署名](public/stage-art/credits.md)。
