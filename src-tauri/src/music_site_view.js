(() => {
  const netease = location.hostname === "music.163.com";
  if (
    location.protocol !== "https:" ||
    (!netease && location.hostname !== "y.qq.com")
  )
    return null;
  const visible = (el) =>
    el &&
    el.getClientRects().length &&
    getComputedStyle(el).visibility !== "hidden";
  const has = (root, selector) =>
    Array.from(root.querySelectorAll(selector)).some(visible);
  let page = document;
  if (netease) {
    try {
      page = document.querySelector("#g_iframe")?.contentDocument || document;
    } catch {}
  }
  const ownPage = netease
    ? /^#\/my(?:\/|$)/.test(location.hash)
    : /\/(?:profile|myMusic|user\/mine)/i.test(location.pathname);
  const signed = netease
    ? has(
        document,
        ".m-tophead .head img, #g_user .head img, #g_user a[href*='/user/home']",
      ) ||
      (ownPage && has(page, "#user-playlist, .n-minelst, .n-minelst-1"))
    : has(
        document,
        ".top_login__link img, .top_login__user img, .top_login__cover, .mod_top_login .top_login__avatar, .header__user img, .header_login__avatar",
      ) ||
      (ownPage &&
        has(
          page,
          ".data__cover, .profile__cover, .mod_profile .profile__avatar",
        ));
  const logged_out =
    !signed &&
    has(
      document,
      netease
        ? ".m-tophead .link, #g_user .link"
        : ".top_login__link, .header__login",
    ) &&
    Array.from(
      document.querySelectorAll(
        netease
          ? ".m-tophead .link, #g_user .link"
          : ".top_login__link, .header__login",
      ),
    ).some((el) => visible(el) && /登录|log in/i.test(el.textContent));
  const items = new Map();
  if (signed && ownPage) {
    const selector = netease
      ? ".n-minelst li[data-res-id], #user-playlist li[data-res-id], a[href*='/playlist?id=']"
      : "a[href*='/playlist/'], a[href*='/playsquare/'], a[href*='taoge.html?id=']";
    for (const row of page.querySelectorAll(selector)) {
      const id =
        row.getAttribute("data-res-id") ||
        row
          .getAttribute("href")
          ?.match(/(?:playlist\/|playsquare\/|[?&]id=)(\d+)/)?.[1];
      const title = (
        row.querySelector(".name, .tit, .playlist__title_txt")?.textContent ||
        row.getAttribute("title") ||
        row.textContent ||
        row.querySelector("img")?.alt ||
        ""
      )
        .trim()
        .slice(0, 96);
      if (id && /^\d{1,20}$/.test(id) && title && items.size < 300)
        items.set(id, title);
    }
  }
  return { signed: !!signed, logged_out: !!logged_out, items: [...items] };
})();
