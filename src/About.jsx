import { useState } from "react";
import { version } from "../package.json";
import {
  ArrowUpRight,
  ChevronRight,
  Github,
  TvMinimal,
  BookOpen,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { author, desktop } from "./platform";
import { Dialog, useUI } from "./ui";
import notices from "../src-tauri/OpenSource.txt?raw";
import license from "../src-tauri/Folia-AGPL-3.0.txt?raw";

const projects = {
  mint: "https://github.com/YIRT66/mint-music",
  folia: "https://github.com/chthollyphile/folia-major/tree/v0.8.6",
};
export function About() {
  const { t } = useUI();
  const [credits, showCredits] = useState(false);
  const [error, setError] = useState("");
  async function visit(id) {
    setError("");
    try {
      if (id === "bili") await author();
      else if (desktop) await invoke("open_project", { project: id });
      else window.open(projects[id], "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(String(e));
    }
  }
  const groups = [
    [
      t("桌面与音频", "Desktop and audio"),
      "Rust · Tauri 2 · CPAL · music-metadata",
    ],
    [t("界面与交互", "Interface"), "React · Vite · Lucide React"],
    [t("界面字体", "Interface fonts"), "Inter · Noto Sans SC · SIL OFL 1.1"],
    [
      t("检索与缓存", "Search and storage"),
      "Fuse.js · pinyin-pro · idb-keyval",
    ],
    [t("音乐平台与扫码", "Services and QR codes"), "KuGouMusicApi · qrcode"],
  ];
  return (
    <section className="mint-about">
      <div className="about-person">
        <img src="/art/zhuling.jpg" alt="朱翎" />
        <div>
          <span>{t("开发者", "Developer")}</span>
          <strong>朱翎</strong>
        </div>
        <span className="mint-version">v{version}</span>
      </div>
      <p>
        {t(
          "薄荷音乐将本地曲库、在线漫游和歌词舞台放在一起。舞台内置 Folia 的 20 种歌词样式与 6 种背景。",
          "Mint Music brings your library, radio and lyric stage together, with 20 Folia lyric styles and six backgrounds.",
        )}
      </p>
      <div className="about-links">
        <button onClick={() => visit("mint")}>
          <Github size={17} />
          GitHub <ArrowUpRight size={14} />
        </button>
        <button onClick={() => visit("bili")}>
          <TvMinimal size={17} />
          {t("我的 B 站", "Bilibili")} <ArrowUpRight size={14} />
        </button>
      </div>
      <button className="about-credits" onClick={() => showCredits(true)}>
        <BookOpen size={18} />
        <span>
          {t("开源项目与许可", "Open source and licenses")}
          <small>Folia · Tauri · React · Rust</small>
        </span>
        <ChevronRight size={17} />
      </button>
      {!credits && error && <div role="alert">{error}</div>}
      {credits && (
        <Dialog
          className="mint-notices"
          title={t("开源项目与许可", "Open source and licenses")}
          onClose={() => showCredits(false)}
        >
          <div className="notice-body">
            <button className="folio-credit" onClick={() => visit("folia")}>
              <b>Folia v0.8.6</b> <ArrowUpRight size={15} />
            </button>
            <p>
              {t(
                "歌词舞台采用 chthollyphile 与贡献者开发的 Folia 渲染器，保留原版背景、分词与样式参数。",
                "The lyric stage uses the Folia renderer by chthollyphile and contributors, including its backgrounds, segmentation and style controls.",
              )}
            </p>
            {error && <div role="alert">{error}</div>}
            {groups.map(([label, items]) => (
              <div key={label}>
                <b>{label}</b>
                <p>{items}</p>
              </div>
            ))}
            <p>
              {t(
                "薄荷音乐原创代码采用 MIT 许可。集成 Folia 的组合发行版遵循 GNU AGPL v3，第三方素材保留各自署名与许可。",
                "Original Mint code is MIT licensed. The combined release with Folia is distributed under GNU AGPL v3. Third-party assets retain their own licenses.",
              )}
            </p>
            <details>
              <summary>
                {t("第三方声明与素材署名", "Notices and credits")}
              </summary>
              <pre>{notices}</pre>
            </details>
            <details>
              <summary>GNU AGPL v3</summary>
              <pre>{license}</pre>
            </details>
          </div>
        </Dialog>
      )}
    </section>
  );
}
