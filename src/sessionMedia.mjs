// WebView2 内嵌资源协议不支持分段读取。仅为随程序提供的六首示例曲保留可定位的 Blob URL。
const media = new Map();
export function sessionMedia(url) {
  if (!/^\/sessions\/[0-5]\.mp3$/.test(url)) return Promise.resolve(url);
  if (!media.has(url)) {
    const request = fetch(url)
      .then(async (response) => {
        if (!response.ok) throw Error("示例曲加载失败");
        const bytes = await response.blob();
        return URL.createObjectURL(bytes.slice(0, bytes.size, "audio/mpeg"));
      })
      .catch(() => {
        media.delete(url);
        return url;
      });
    media.set(url, request);
  }
  return media.get(url);
}
