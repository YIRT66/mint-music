# 薄荷音乐插件 · API 1

从「设置 → 插件管理 → 安装本地插件」选择 [随身听.mint.json](./随身听.mint.json)，核对权限后安装，再点击「启用」。插件面板可以从侧栏移除，在插件管理页重新打开。相同 ID 的新版本需要重新确认和启用。卸载时会删除插件的本地数据。

## 文件格式

UTF-8 JSON 文件，最大 512 KB。必填字段为 `api`（数字 1）、`id`（如 `studio.example`）、`name`、`version`、`permissions` 和 `code`。可选的 `description` 用于介绍功能。将 JavaScript 源码作为字符串写入 `code`。示例使用了 `metadata`、`ui` 和 `playback` 三项权限。

```js
mint.on("change", ({ current, playing }) => {
  return mint.call("render", {
    text: current.title + " · " + current.artist,
    buttons: [playing ? "暂停" : "播放", "下一首"]
  })
})
mint.on("action", index => mint.call(index === 0 ? "toggle" : "next"))
```

## 接口

通过 `await mint.call(方法名, ...参数)` 调用，失败会拒绝 Promise。用 `mint.on(事件名, 回调)` 订阅事件，返回取消订阅函数。

| 权限 | 方法及事件 |
| --- | --- |
| metadata | `state()` 读取 current、playing、seconds。启用及切歌、播放状态变化时收到 change 事件，包含 current 和 playing。 |
| playback | `toggle()`、`previous()`、`next()`、`seek(秒数)`、`play(id)` |
| queue | `queue()`、`enqueue(id, 是否下一首)` |
| library | `find(关键词)` 检索当前曲库，`favorites()` 查看当前音源的收藏 |
| favorites | `like(id)` 切换收藏 |
| search | `search(关键词)` 检索当前音源第一页，两次请求至少间隔 800 毫秒 |
| navigation | `navigate(page)` 支持 home、radio、liked、recent、local、features、settings、library、bili |
| settings | `configure(key,value)` 支持 volume（0–1）、speed（0.5–2）和 mode（list、one、shuffle） |
| storage | `set(value)` 和 `get()` 读写插件自己的本地 JSON 数据，单次参数限制 64 KB |
| ui | `render({text,buttons})` 更新面板，最多 10 个按钮。action 事件返回从 0 开始的按钮序号。另有 `notify(文本)` |

播放、入队和收藏需使用本插件查询过的歌曲 ID，或拥有 metadata 权限时的当前曲目 ID。列表单次最多返回 200 首，保留最近 600 条查询结果。歌曲信息只含 ID、标题、歌手、专辑、时长和音源字段。音频继续由宿主的授权播放流程处理。

## 运行环境

每个插件在独立的沙箱页面和 Worker 中运行。界面通过消息绘制为文本与按钮。宿主不提供令牌、音频地址、任意文件读写、系统命令或通用 Tauri 调用。插件可以操作获准的收藏和播放设置，请仅安装可信代码。单秒超过 80 条消息、初始化超时或未处理的运行异常会中止该插件。排查异常可查看「设置 → 运行日志」。
