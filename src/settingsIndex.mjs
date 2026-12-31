const keywords = {
  audio: "音质 会员 VIP 优先 平台同步 播放顺序 列表循环 单曲循环 随机播放 设备 输出 音量 播放速度 倍速 定时停止 预加载 登录状态 音频 缓冲 quality subscription output device volume speed preload order shuffle loop sleep sync",
  player: "歌词样式 字号 歌词大小 翻译 逐字高亮 卡拉OK 行间距 字重 对齐 封面 黑胶 唱片 旋转 舞台 PV Folia 渲染器 全屏 隐藏控件 lyric translation display size artwork vinyl disc stage fullscreen controls alignment",
  background: "壁纸 图片 视频 动态 本地 纯色 渐变 模糊 亮度 背景浓度 位置 缩放 封面 Wallpaper Engine 文字与控件 photo video solid gradient blur zoom",
  appearance: "字体 字体设置 界面字体 系统默认 薄荷 Inter Noto Sans SC 动画 启动动画 开机动画 片头 过渡 滑动 平滑滚动 底板 透明度 亚克力 主题色 深色 浅色 夜间 黑白 紧凑 私人漫游背景 font typeface typography color theme accent motion intro startup animation dark light acrylic scroll density banner",
  sidebar: "侧边栏 导航 隐藏 添加 排序 图标 折叠 最小化 menu navigation items icons order",
  desktop: "多开 单实例 关闭 最小化 托盘 开机启动 任务栏 窗口捕捉 小窗 音乐条 置顶 透明 手势 后台 single instance window taskbar capture gesture mini",
  lyrics: "桌面歌词 悬浮 字体 颜色 高亮 逐字 锁定 透明度 穿透 行数 对齐 翻译 位置 大小 字号 desktop lyrics overlay size font align opacity color",
  account: "密码 重置 找回 账号管理 登入 登录 登出 退出 关联 音源 网易云 音乐平台 QQ 酷狗 概念版 汽水 波点 扫码 导入喜欢 收藏 歌单 account sign in logout password reset connect service qr netease kugou qishui bodian",
  cache: "空间 占用 上限 清理 清除 缓存 预加载 预取 歌曲 图片 封面墙 内存 本地优先 同版本 自动音质 storage space clear memory prefetch local files",
  keys: "按键 键盘 全局 自定义 绑定 组合键 媒体键 加速 减速 快进 音量 倍速 热键 hotkeys keyboard bind volume speed",
  language: "简体中文 英语 英文 中英文 中文 English Chinese locale",
  plugins: "扩展 安装 卸载 禁用 权限 目录 extension install permissions",
  diagnostics: "崩溃 错误 导出 清除 排查 闪退 日志 诊断 log export crash error",
  about: "检查更新 自动更新 版本 最新版 开源 许可 作者 开发者 朱翎 GitHub B站 重新播放 引导 update release developer version license guide setup",
};
const normalize = value => value.normalize("NFKC").toLowerCase().replace(/[\s\p{P}]/gu,"");
export function searchSettings(groups, text) {
  const terms = text.trim().split(/\s+/).map(normalize).filter(Boolean);
  if (!terms.length) return groups;
  return groups.map(group=>{
    const [key,,zh,en] = group;
    const title=normalize(zh+en), all=title+normalize(keywords[key]||"");
    const score=terms.reduce((n,term)=> n + (title.includes(term) ? 3 : all.includes(term) ? 1 : 0),0);
    return {group,score,match:terms.every(term=>all.includes(term))};
  }).filter(x=>x.match).sort((a,b)=>b.score-a.score).map(x=>x.group);
}

export function locateSetting(pane, query) {
  if (!pane) return;
  const term = normalize(query);
  const choices = [...pane.querySelectorAll(".setting-line,.toggle-line,.design-range,.type-choice,.provider-row,.color-line,.intro-preference,.prefs-block,h3,h4")];
  const hit = term && choices.filter(el=>normalize(el.textContent).includes(term))
    .sort((a,b)=>a.textContent.length-b.textContent.length)[0];
  pane.scrollTop = hit ? Math.max(0, pane.scrollTop + hit.getBoundingClientRect().top -
    pane.getBoundingClientRect().top - (pane.clientHeight-hit.offsetHeight)*0.38) : 0;
  if (hit && document.documentElement.dataset.motion !== "reduced")
    hit.animate?.([{backgroundColor:"transparent"},{backgroundColor:"var(--soft)",offset:0.24},{backgroundColor:"transparent"}],{duration:930,easing:"ease"});
}
