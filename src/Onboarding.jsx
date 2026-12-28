import { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Headphones,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Check,
  Heart,
  Scan,
} from "lucide-react";
import {
  Appearance,
  Language,
  PlaybackSettings,
  Art,
  Brand,
  WindowButtons,
  useUI,
  Dialog,
} from "./ui";
import { Wave } from "./Wave";
import { originals } from "./core.mjs";
import { playOutput, detachOutput } from "./audioOutput";
import { author } from "./platform";

function Preview({ step }) {
  const { t, prefs, sourceLabel } = useUI();
  const audio = useRef(null),
    [playing, setPlaying] = useState(false),
    [progress, setProgress] = useState(0),
    [song, setSong] = useState(0);
  useEffect(() => {
    audio.current.volume = prefs.volume;
  }, [prefs.volume]);
  useEffect(() => {
    const el = audio.current;
    return () => {
      el.pause();
      detachOutput(el);
    };
  }, []);
  const change = (delta) => {
    const index = (song + delta + originals.length) % originals.length;
    setSong(index);
    setProgress(0);
    audio.current.src = originals[index].url;
    if (playing) playOutput(audio.current).catch(() => setPlaying(false));
  };
  return (
    <div className="demo-wrap">
      <div className="demo">
        <audio
          ref={audio}
          src={originals[song].url}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) =>
            setProgress(e.target.currentTime / (e.target.duration || 1))
          }
        />
        <div className="demo-title">
          <Headphones size={17} />
          {step === 3
            ? sourceLabel(prefs.source)
            : t("正在播放", "Now playing")}
        </div>
        <Art track={originals[song]} />
        <strong>{originals[song].title}</strong>
        <small>Mint Sessions</small>
        <input
          type="range"
          className="demo-progress"
          min="0"
          max="1"
          step=".001"
          aria-label={t("试听进度", "Preview position")}
          style={{ "--played": progress * 100 + "%" }}
          value={progress}
          onChange={(e) => {
            if (audio.current.duration)
              audio.current.currentTime =
                audio.current.duration * +e.target.value;
          }}
        />
        <div className="controls">
          <button
            aria-label={t("上一首", "Previous")}
            onClick={() => change(-1)}
          >
            <SkipBack />
          </button>
          <button
            className="play"
            aria-label={t("试听或暂停", "Play or pause preview")}
            onClick={() =>
              playing
                ? audio.current.pause()
                : playOutput(audio.current).catch(() => setPlaying(false))
            }
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <button aria-label={t("下一首", "Next")} onClick={() => change(1)}>
            <SkipForward />
          </button>
        </div>
        {prefs.compact && (
          <div className="sample-row">
            <Art track={originals[(song + 1) % 6]} />
            {originals[(song + 1) % 6].title}
          </div>
        )}
      </div>
    </div>
  );
}

export function Release({ zoom }) {
  const { t } = useUI();
  return (
    <div className="release">
      <button
        className="screen"
        onClick={zoom}
        aria-label={t("放大版本截图", "Enlarge screenshot")}
      >
        <img
          src="/art/desktop.webp"
          alt={t("薄荷音乐 2.3 主界面截图", "Mint Music 2.3 screenshot")}
        />
        <Scan />
      </button>
    </div>
  );
}
export function ReleaseNotes() {
  const { t } = useUI();
  return (
    <div className="notes">
      <strong>{t("薄荷音乐", "Mint Music")} 2.3.6</strong>
      <p>
        {t(
          "歌词舞台新增 Folia 的 20 种歌词样式和 6 种背景，可随时切回薄荷。",
          "Explore 20 Folia lyric styles and six backgrounds, or switch back to Mint.",
        )}
      </p>
      <button className="link" onClick={author}>
        {t("开发者", "Developer")} · Mint Music <ArrowUpRight size={16} />
      </button>
    </div>
  );
}
export function Onboarding({ finish, replay }) {
  const { t, reduced, prefs } = useUI();
  const [step, setStep] = useState(0),
    [zoom, setZoom] = useState(false);
  const scope = useRef(null),
    ending = useRef(false);
  const titles = [
    null,
    t("选择语言", "Choose a language"),
    t("选择外观", "Appearance"),
    t("播放偏好", "Playback"),
    t("准备好了", "All set"),
  ];
  useLayoutEffect(() => {
    if (reduced) return;
    const animations = [];
    function animate(
      selector,
      frames,
      duration,
      delay = 0,
      stagger = 0,
      easing = "cubic-bezier(.17,.84,.25,1)",
    ) {
      scope.current.querySelectorAll(selector).forEach((el, i) => {
        animations.push(
          el.animate(frames, {
            duration,
            delay: delay + i * stagger,
            fill: "both",
            easing,
          }),
        );
      });
    }
    const enter = (y) => [
      { opacity: 0, visibility: "hidden", translate: "0 " + y + "px" },
      { opacity: 1, visibility: "visible", translate: "0 0" },
    ];
    if (step === 0) {
      const intro = enter(25);
      intro[0].filter = "blur(9px)";
      intro[1].filter = "blur(0)";
      animate(".hello span", intro, 1360, 150, 230);
      animate(
        ".hello",
        [
          { opacity: 1, translate: "0 0" },
          { opacity: 0, translate: "0 -20px", visibility: "hidden" },
        ],
        580,
        2900,
        0,
        "ease-in-out",
      );
      animate(".welcome > *", enter(22), 900, 3250, 115);
    } else
      animate(
        ".step-body > *, .step-actions, .finishing > *",
        enter(18),
        550,
        0,
        65,
      );
    return () => animations.forEach((animation) => animation.cancel());
  }, [step, reduced]);
  async function complete() {
    if (ending.current) return;
    ending.current = true;
    setStep(5);
    await new Promise((resolve) => setTimeout(resolve, reduced ? 1600 : 3000));
    finish();
  }
  return (
    <main className={"setup step-" + step} ref={scope}>
      <div className="setup-top" data-tauri-drag-region="">
        {step !== 5 && <Brand />}
        <WindowButtons />
      </div>
      {(step === 0 || step === 5) && <Wave still={reduced || step === 5} />}
      {step === 0 ? (
        <div className="intro">
          {!reduced && (
            <h1 className="hello" aria-hidden="true">
              <span>Hi</span>
              <span>，</span>
              <span>你好</span>
            </h1>
          )}
          <div className="welcome">
            <h1>{t("欢迎使用薄荷音乐", "Welcome to Mint Music")}</h1>
            <p>
              {t(
                "这是首次使用引导。您可以继续设置，也可以先跳过。",
                "Set up the player now, or skip this guide and make changes later.",
              )}
            </p>
            <div className="intro-actions">
              <button className="plain" onClick={replay ? finish : complete}>
                {t("跳过", "Skip")}
              </button>
              <button className="primary" onClick={() => setStep(1)}>
                {t("继续", "Continue")}
                <ArrowRight size={19} />
              </button>
            </div>
          </div>
        </div>
      ) : step === 5 ? (
        <div className="finishing" role="status">
          <div className="progress-ring" aria-hidden="true">
            <div className="spinner" />
          </div>
          <h1>{t("正在完成程序配置", "Finishing setup")}</h1>
          <p>{t("马上就好", "Just a moment")}</p>
        </div>
      ) : (
        <div className="wizard">
          <div className="step-body" key={step}>
            <div className="step-content">
              <div className="steps" aria-label={step + " / 4"}>
                {[1, 2, 3, 4].map((i) => (
                  <i key={i} className={i <= step ? "filled" : ""} />
                ))}
              </div>
              <h1>{titles[step]}</h1>
              {step === 1 ? (
                <Language />
              ) : step === 2 ? (
                <Appearance />
              ) : step === 3 ? (
                <PlaybackSettings />
              ) : (
                <ReleaseNotes />
              )}
            </div>
            {step === 4 ? (
              <Release zoom={() => setZoom(true)} />
            ) : (
              <Preview step={step} />
            )}
          </div>
          <footer className="step-actions">
            <button className="plain" onClick={() => setStep(step - 1)}>
              <ArrowLeft size={17} />
              {t("上一步", "Back")}
            </button>
            <button
              className="primary"
              onClick={() => (step === 4 ? complete() : setStep(step + 1))}
            >
              {step === 4 ? (
                <>
                  {t("完成", "Finish")}
                  <Check size={19} />
                </>
              ) : (
                <>
                  {t("继续", "Continue")}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </footer>
        </div>
      )}
      {zoom && (
        <Dialog
          title={t("版本截图", "Screenshot")}
          className="zoom"
          onClose={() => setZoom(false)}
        >
          <img src="/art/desktop.webp" alt="Mint Music 2.0" />
        </Dialog>
      )}
    </main>
  );
}
