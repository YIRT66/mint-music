(key, { id }) => {
  if (location.origin !== "https://y.qq.com" || !document.body) return false;
  if (Object.hasOwn(window, key)) return true;
  window[key] = null;
  // 始终由官网自己的 WebView 发送登录态，主窗口只接收本机播放句柄。
  const resolve = async () => {
    const res = await fetch("https://u.y.qq.com/cgi-bin/musicu.fcg", {
      method: "POST",
      credentials: "include",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(4800),
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({
        comm: { ct: 24, cv: 4747474, platform: "yqq.json", format: "json", needNewCode: 1 },
        req_1: {
          module: "vkey.GetVkeyServer",
          method: "CgiGetVkey",
          param: {
            guid: String(Math.floor(Math.random() * 9e9)),
            songmid: [id],
            songtype: [0],
            loginflag: 1,
            platform: "20",
          },
        },
      }),
    });
    if (!res.ok) throw Error();
    const json = await res.json();
    const data = json.req_1?.data;
    const item = data?.midurlinfo?.[0];
    if (json.code !== 0 || json.req_1?.code !== 0 || !item?.purl ||
        (item.songmid && item.songmid !== id) || Number(item.result || 0) ||
        item.freeTrialInfo || item.isTrial || item.preview || /^(?:RS|Try)/i.test(item.purl))
      return { error: "rights" };
    const url = new URL(item.purl, data.sip?.[0] || "https://isure.stream.qqmusic.qq.com/");
    if (url.protocol === "http:") url.protocol = "https:";
    return { result: { url: url.href } };
  };
  resolve().then(
    value => { window[key] = value; },
    () => { window[key] = { error: "unavailable" }; },
  );
  return true;
};
