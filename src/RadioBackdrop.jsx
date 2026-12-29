import { SlidingGroup } from "./SlidingGroup";
import { useEffect, useRef, useState } from "react";
import { createStore, get, set, del } from "idb-keyval";
import { Check, Images, ImagePlus, Trash2, Shuffle } from "lucide-react";
import { Dialog, useUI } from "./ui";
import "./homeDesign.css";

const store = createStore("mint-home-design", "images");
const pictures = [
  ["roam", "海浪", "Ocean"],
  ["glacier", "冰川日出", "Glacier"],
  ["valley", "山谷落日", "Valley"],
  ["mist", "雾林", "Mist"],
  ["surf", "暮色海岸", "Coast"],
  ["starscape", "银河", "Milky Way"],
  ["tokyo", "东京夜色", "Tokyo"],
];
const photo = (id) =>
  id === "roam" ? "/art/roam.webp" : "/stage-art/" + id + ".jpg";

function usePhoto(revision) {
  const [url, change] = useState("");
  useEffect(() => {
    let active = true,
      objectUrl;
    change("");
    if (!revision) return;
    get("banner", store)
      .then((file) => {
        if (active && file instanceof Blob) {
          objectUrl = URL.createObjectURL(file);
          change(objectUrl);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [revision]);
  return url;
}
function useSelected() {
  const { prefs } = useUI();
  const custom = usePhoto(prefs.homeScene === "custom" && prefs.homeRevision);
  const selected = pictures.find(([id]) => id === prefs.homeScene);
  return custom || photo(selected?.[0] || "roam");
}

export function ShellArt() {
  const { prefs } = useUI();
  const src = useSelected();
  const [scenery, setScenery] = useState("");
  useEffect(() => {
    const change = (e) => setScenery(e.detail);
    window.addEventListener("mint-scenery", change);
    return () => window.removeEventListener("mint-scenery", change);
  }, []);
  if (prefs.shellMaterial !== "acrylic") return null;
  return (
    <div className="shell-art" aria-hidden="true">
      <img alt="" src={(prefs.homeScene === "auto" && scenery) || src} />
    </div>
  );
}

export function RadioBackdrop() {
  const { prefs, reduced, t } = useUI();
  const [open, setOpen] = useState(false);
  const [frames, setFrames] = useState([photo("roam")]);
  const fixed = useSelected();
  const automatic = prefs.homeScene === "auto" && !reduced;
  const container = useRef();
  useEffect(() => {
    if (automatic)
      window.dispatchEvent(
        new CustomEvent("mint-scenery", { detail: frames.at(-1) }),
      );
  }, [frames, automatic]);
  useEffect(() => {
    let active = true,
      inView = true,
      timer,
      index = 0,
      run = 0;
    const advance = async () => {
      const epoch = ++run,
        src = photo(pictures[++index % pictures.length][0]);
      const image = new Image();
      image.src = src;
      try {
        await image.decode();
        if (!active || epoch !== run) return;
        setFrames((old) => (old.at(-1) === src ? old : [old.at(-1), src]));
      } catch {
        /* 图片不可用时保留已经显示的风景。 */
      }
      if (active && epoch === run) timer = setTimeout(advance, 12000);
    };
    function schedule() {
      run++;
      clearTimeout(timer);
      if (automatic && !open && inView && !document.hidden)
        timer = setTimeout(advance, 12000);
    }
    if (!automatic) return;
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      schedule();
    });
    observer.observe(container.current);
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      active = false;
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [automatic, open]);
  const position = prefs.homeScene === "custom" ? prefs.homeY : 50;
  return (
    <>
      <div ref={container} className="radio-backdrop" aria-hidden="true">
        {(automatic ? frames : [fixed]).map((src) => (
          <img
            key={src}
            alt=""
            className="hero-art"
            src={src}
            style={{ objectPosition: "50% " + position + "%" }}
            draggable="false"
          />
        ))}
      </div>
      <button
        className="change-scenery"
        aria-label={t("更换漫游背景", "Change radio background")}
        title={t("更换漫游背景", "Change radio background")}
        onClick={() => setOpen(true)}
      >
        <Images size={17} />
      </button>
      {open && (
        <Dialog
          className="home-design-dialog"
          title={t("漫游背景与底板", "Radio and surfaces")}
          onClose={() => setOpen(false)}
        >
          <HomeDesign />
        </Dialog>
      )}
    </>
  );
}

export function HomeDesign() {
  const { prefs, update, t } = useUI();
  const input = useRef();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const custom = usePhoto(prefs.homeRevision);
  const scene = prefs.homeScene;
  const choose = (homeScene) => {
    update({ homeScene });
    setError("");
  };
  async function upload(e) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (
        !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(
          file.type,
        ) ||
        file.size > 20 * 1024 * 1024
      )
        throw Error(
          t(
            "请使用 20 MB 以内的 JPG、PNG、WebP 或 AVIF 图片。",
            "Use a JPG, PNG, WebP or AVIF up to 20 MB.",
          ),
        );
      const bitmap = await createImageBitmap(file);
      const { width, height } = bitmap;
      bitmap.close();
      if (width * height > 48000000)
        throw Error(
          t("请使用 4800 万像素以内的图片。", "Choose an image under 48 MP."),
        );
      await set("banner", file, store);
      update({ homeRevision: Date.now(), homeScene: "custom", homeY: 50 });
    } catch (e) {
      setError(
        e.name === "Error"
          ? e.message
          : t(
              "无法读取或保存这张图片，请换一张。",
              "Could not save this picture.",
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  const acrylic = prefs.shellMaterial === "acrylic";
  const preview =
    scene === "custom" && custom
      ? custom
      : photo(pictures.find((row) => row[0] === scene)?.[0] || "roam");
  const options = [
    ["auto", "风景轮换", "Slideshow"],
    ...pictures,
    ...(custom ? [["custom", "我的图片", "My photo"]] : []),
  ];
  return (
    <section className="home-design">
      <div className="material-pick">
        <strong>{t("界面底板", "Surfaces")}</strong>
        <SlidingGroup className="material-switch">
          {[
            ["classic", "经典黑白", "Classic"],
            ["acrylic", "亚克力", "Acrylic"],
          ].map(([value, zh, en]) => (
            <button
              key={value}
              aria-pressed={prefs.shellMaterial === value}
              onClick={() => update({ shellMaterial: value })}
            >
              {t(zh, en)}
            </button>
          ))}
        </SlidingGroup>
      </div>
      <div className="material-details" data-open={acrylic} inert={!acrylic}>
        <div>
          <label className="home-range">
            {t("底板透明度", "Transparency")}
            <input
              type="range"
              min="10"
              max="55"
              value={prefs.shellAlpha}
              style={{ "--played": ((prefs.shellAlpha - 10) * 100) / 45 + "%" }}
              onChange={(e) => update({ shellAlpha: +e.target.value })}
            />
            <span>{prefs.shellAlpha}%</span>
          </label>
        </div>
      </div>
      <div className="scene-head">
        <strong>{t("私人漫游背景", "Radio background")}</strong>
        <button disabled={busy} onClick={() => input.current.click()}>
          <ImagePlus size={16} />
          {t("选择本地图片", "Choose photo")}
        </button>
        {!!prefs.homeRevision && (
          <button
            disabled={busy}
            aria-label={t("删除自选背景", "Remove photo")}
            onClick={async () => {
              try {
                await del("banner", store);
                update({
                  homeRevision: 0,
                  homeScene: scene === "custom" ? "auto" : scene,
                  homeY: 50,
                });
              } catch {
                setError(t("删除失败，请重试", "Could not remove the photo"));
              }
            }}
          >
            <Trash2 size={15} />
          </button>
        )}
        <input
          ref={input}
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          onChange={upload}
        />
      </div>
      <div className="scene-preview">
        <img
          alt=""
          src={preview}
          style={{
            objectPosition:
              "50% " + (scene === "custom" ? prefs.homeY : 50) + "%",
          }}
        />
        <b>{t("私人漫游", "Personal radio")}</b>
      </div>
      {scene === "custom" && (
        <label className="home-range">
          {t("画面位置", "Vertical position")}
          <input
            type="range"
            min="0"
            max="100"
            value={prefs.homeY}
            style={{ "--played": prefs.homeY + "%" }}
            onChange={(e) => update({ homeY: +e.target.value })}
          />
          <span>{prefs.homeY}%</span>
        </label>
      )}
      <div className="scene-choices">
        {options.map(([id, zh, en]) => (
          <button
            key={id}
            aria-pressed={scene === id}
            onClick={() => choose(id)}
          >
            {id === "auto" ? (
              <Shuffle size={16} />
            ) : (
              <img alt="" src={id === "custom" ? custom : photo(id)} />
            )}
            <span>{t(zh, en)}</span>
            {scene === id && <Check size={14} />}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
