import { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Headphones,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Check,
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
import { GuideScene } from "./GuideScene";
import { sessionMedia } from "./sessionMedia.mjs";
import { Picker } from "./Picker";
import { Toggle } from "./ui";
import { originals } from "./core.mjs";
import { playOutput, detachOutput } from "./audioOutput";
import { About } from "./About";
import { GuideAccounts } from "./GuideAccounts";
import { desktop } from "./platform";

function Preview({ step }) {
  const { t, prefs, sourceLabel } = useUI();
  const audio = useRef(null),
    [playing, setPlaying] = useState(false),
    [progress, setProgress] = useState(0),
    [song, setSong] = useState(0);
  const playingRef = useRef(false);
  useEffect(() => {
    audio.current.volume = prefs.volume;
    audio.current.playbackRate = prefs.speed;
    audio.current.defaultPlaybackRate = prefs.speed;
  }, [prefs.volume, prefs.speed]);
  useEffect(() => {
    const el = audio.current;
    let active = true;
    sessionMedia(originals[song].url).then((url) => {
      if (!active) return;
      el.src = url;
      if (playingRef.current)
        playOutput(el).catch(() => {
          playingRef.current = false;
          setPlaying(false);
        });
    });
    return () => {
      active = false;
    };
  }, [song]);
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
    playingRef.current = playing;
  };
  return (
    <div
      className="demo-wrap"
      data-layout={prefs.playerStyle}
      data-playing={playing}
    >
      <div className="demo">
        <audio
          ref={audio}
          onEnded={() => {
            playingRef.current = false;
            setPlaying(false);
          }}
          onPlay={() => {
            playingRef.current = true;
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) =>
            setProgress(e.target.currentTime / (e.target.duration || 1))
          }
        />
        <div className="demo-title">
          <Headphones size={17} />
          {step === 3 ? sourceLabel(prefs.source) : t("试听", "Preview")}
        </div>
        <div className="guide-sleeve" key={song}>
          <div className="guide-disc">
            <Art track={originals[song]} />
          </div>
          <Art track={originals[song]} className="guide-jacket" />
          {prefs.playerStyle === "stage" && (
            <div className="guide-stage">
              <span>{originals[song].title}</span>
              <i>Mint Sessions</i>
            </div>
          )}
        </div>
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
                ? ((playingRef.current = false), audio.current.pause())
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
export function Onboarding({ finish, replay }) {
  const { t, reduced, prefs, update, sourceLabel } = useUI();
  const [account, setAccount] = useState(null);
  const [step, setStep] = useState(0),
    [zoom, setZoom] = useState(false);
  const scope = useRef(null),
    ending = useRef(false);
  const direction = useRef(1);
  function visit(index) {
    if (ending.current || index === step) return;
    direction.current = index >= step ? 1 : -1;
    if (index === 4) setAccount(null);
    setStep(index);
  }
  const layouts = [
    ["cover", "封面", "Cover"],
    ["vinyl", "黑胶", "Vinyl"],
    ["focus", "纯歌词", "Lyrics"],
    ["stage", "舞台模式", "Stage"],
  ];
  const titles = [
    null,
    t("选择语言", "Choose a language"),
    t("选择外观", "Appearance"),
    t("播放偏好", "Playback"),
    account
      ? t("关联音乐平台", "Connect music services")
      : t("登录薄荷音乐", "Sign in to Mint Music"),
    t("关于我们", "About us"),
  ];
  useLayoutEffect(() => {
    if (step > 0 && step < 6)
      scope.current
        .querySelector(".step-content h1")
        ?.focus({ preventScroll: true });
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
      animate(".hello span", intro, 1130, 140, 135);
      animate(
        ".hello",
        [
          { opacity: 1, translate: "0 0" },
          { opacity: 0, translate: "0 -20px", visibility: "hidden" },
        ],
        580,
        2290,
        0,
        "ease-in-out",
      );
      animate(".welcome > *", enter(22), 830, 2620, 100);
    } else if (step === 6) animate(".finishing > *", enter(18), 600, 0, 90);
    else {
      animate(
        ".guide-fields > *",
        [
          { opacity: 0, translate: direction.current * 24 + "px 10px" },
          { opacity: 1, translate: "0 0" },
        ],
        450,
        0,
        42,
      );
      animate(
        ".release",
        [
          { opacity: 0, transform: "translateY(15px) scale(.95)" },
          { opacity: 1, transform: "none" },
        ],
        650,
        40,
      );
    }
    return () => animations.forEach((animation) => animation.cancel());
  }, [step, reduced]);
  async function complete() {
    if (ending.current) return;
    ending.current = true;
    setStep(6);
    await new Promise((resolve) => setTimeout(resolve, reduced ? 1600 : 3000));
    finish();
  }
  return (
    <main
      className={
        "setup guide step-" + (step === 5 ? "about" : step === 6 ? 5 : step)
      }
      ref={scope}
    >
      <GuideScene step={step} />
      <div className="setup-top" data-tauri-drag-region="">
        {step !== 6 && <Brand />}
        {step > 0 && step < 4 && (
          <button
            className="guide-skip"
            onClick={replay ? finish : () => visit(4)}
          >
            {t("跳过", "Skip")}
          </button>
        )}
        <WindowButtons />
      </div>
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
            <h1>
              {t("欢迎使用", "Welcome to ")}
              <em>{t("薄荷音乐", "Mint Music")}</em>
            </h1>
            <p>
              {t(
                "一起设置你的播放器，也可以跳过偏好设置。",
                "Personalize your player or skip ahead to sign in.",
              )}
            </p>
            <div className="intro-actions">
              <button
                className="plain"
                onClick={replay ? finish : () => visit(4)}
              >
                {t("跳过", "Skip")}
              </button>
              <button className="primary" onClick={() => visit(1)}>
                {t("继续", "Continue")}
                <ArrowRight size={19} />
              </button>
            </div>
          </div>
        </div>
      ) : step === 6 ? (
        <div className="finishing" role="status">
          <div className="progress-ring" aria-hidden="true">
            <div className="spinner" />
          </div>
          <h1>{t("正在完成程序配置", "Finishing setup")}</h1>
          <p>{t("马上就好", "Just a moment")}</p>
        </div>
      ) : (
        <div className="wizard">
          <div className="step-body">
            <div className="step-content">
              <nav
                className="guide-steps"
                aria-label={t("设置步骤", "Setup progress")}
              >
                {titles.slice(1).map((title, index) => (
                  <button
                    key={index}
                    aria-label={title}
                    aria-current={step === index + 1 ? "step" : undefined}
                    disabled={index + 1 > step}
                    onClick={() => visit(index + 1)}
                    className={index + 1 <= step ? "done" : ""}
                  />
                ))}
              </nav>
              <div key={step} className="guide-fields">
                <h1 tabIndex={-1}>{titles[step]}</h1>
                {step === 1 ? (
                  <Language />
                ) : step === 2 ? (
                  <>
                    <Appearance />
                    <div className="setting-line">
                      {t("播放器样式", "Player style")}
                      <Picker
                        label={t("播放器样式", "Player style")}
                        value={prefs.playerStyle}
                        options={layouts.map(([value, zh, en]) => ({
                          value,
                          label: t(zh, en),
                        }))}
                        onChange={(playerStyle) =>
                          update({
                            playerStyle,
                            ...(playerStyle === "stage" &&
                            prefs.playerStyle !== "stage"
                              ? { stageReturn: prefs.playerStyle }
                              : {}),
                          })
                        }
                      />
                    </div>
                  </>
                ) : step === 3 ? (
                  <>
                    <PlaybackSettings />
                    <Toggle
                      field="preloadAudio"
                      label={t("预加载下一首", "Preload next track")}
                    />
                    <Toggle
                      field="translation"
                      label={t("显示歌词翻译", "Show lyric translations")}
                    />
                    {desktop && (
                      <Toggle
                        field="closeToTray"
                        label={t("关闭窗口后留在托盘", "Keep running in tray")}
                      />
                    )}
                  </>
                ) : step === 4 ? (
                  <p className="guide-account-copy">
                    {account
                      ? t(
                          "连接常用的音乐平台，同步喜欢的歌曲和歌单。也可以稍后在设置中关联。",
                          "Connect your music services to sync your likes and playlists, or link them later in Settings.",
                        )
                      : t(
                          "使用薄荷账号同步收藏与歌单。登录后，就能直接关联常用的音乐平台。",
                          "Sign in to sync your favorites and playlists. Then you can link your music services.",
                        )}
                  </p>
                ) : (
                  <>
                    <About />
                    <div className="guide-summary">
                      <button onClick={() => visit(1)}>
                        {prefs.language === "zh" ? "简体中文" : "English"}
                      </button>
                      <button onClick={() => visit(2)}>
                        {
                          layouts.find(([id]) => id === prefs.playerStyle)?.[
                            prefs.language === "zh" ? 1 : 2
                          ]
                        }
                      </button>
                      <button onClick={() => visit(3)}>
                        {sourceLabel(prefs.source)}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
            {step === 4 ? (
              <GuideAccounts onVerified={setAccount} />
            ) : step === 5 ? (
              <Release zoom={() => setZoom(true)} />
            ) : (
              <Preview step={step} />
            )}
          </div>
          <footer className="step-actions">
            <button className="plain" onClick={() => visit(step - 1)}>
              <ArrowLeft size={17} />
              {t("上一步", "Back")}
            </button>
            {step === 4 && account && (
              <button className="plain skip-linking" onClick={() => visit(5)}>
                {t("跳过关联", "Skip linking")}
              </button>
            )}
            {(step !== 4 || account) && (
              <button
                className="primary"
                onClick={() => (step === 5 ? complete() : visit(step + 1))}
              >
                {step === 5 ? (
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
            )}
          </footer>
        </div>
      )}
      {zoom && (
        <Dialog
          title={t("版本截图", "Screenshot")}
          className="zoom"
          onClose={() => setZoom(false)}
        >
          <img src="/art/desktop.webp" alt="Mint Music 2.3.8" />
        </Dialog>
      )}
    </main>
  );
}
