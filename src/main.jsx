import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Context, accentColors } from "./ui";
import { defaults, load, save, sources } from "./core.mjs";
import { savedPrefs } from "./platform";
import { Onboarding } from "./Onboarding";
import { PlayerApp } from "./PlayerApp";
import { Recovery } from "./Diagnostics.jsx";
import { startDiagnostics } from "./diagnostics";

import { DesktopLyrics } from "./DesktopLyrics";
import "./style.css";
import "./player.css";
import "./desktop.css";
import "./refine.css";
import "./studio.css";
import "./experience.css";
import "./bili.css";
import "./stage.css";
import "./guide.css";
import "./guideExtras.css";
import "./polish.css";
import "./settingsLayout.css";
import "./platformDesign.css";
import "./playerPanels.css";
import "./localAndBili.css";
import { MiniPlayer } from "./MiniPlayer";
import { normalizeDesign, designDefaults } from "./PlayerDesign";

import "./discussionPanel.css";
import "./cinema.css";
import "./typography.css";
import "./workspace.css";
import "./playbackQuality.css";
if (import.meta.env.MODE === "android") import("./android.css");
import { android } from "./androidBridge.mjs";
if (android) document.documentElement.dataset.android = "true";
import { webPlayer } from "./webMode.mjs";
if (webPlayer) document.documentElement.dataset.webPlayer = "true";

function useMatch(query) {
  const [media] = useState(() => matchMedia(query)),
    [matches, setMatches] = useState(media.matches);
  useEffect(() => {
    const handler = () => setMatches(media.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, [media]);
  return matches;
}
function Root() {
  const [prefs, setPrefs] = useState(() =>
    normalizeDesign(savedPrefs({ ...defaults, ...designDefaults, ...(android ? {phoneMedia:true,phoneSwipe:true,keepScreen:true,volume:1,settingsTab:"audio"}:{}) })),
  );
  useLayoutEffect(() => { window.dispatchEvent(new Event("mint:ready")); }, []);
  const [guide, setGuide] = useState(
    () => (!webPlayer && !load("ready", false)) || location.hash === "#guide",
  );
  const t = useCallback(
    (zh, en) => (prefs.language === "zh" ? zh : en),
    [prefs.language],
  );
  const systemDark = useMatch("(prefers-color-scheme: dark)"),
    systemReduce = useMatch("(prefers-reduced-motion: reduce)");
  const reduced =
    prefs.reduce ||
    prefs.motion === "reduced" ||
    (prefs.motion === "system" && systemReduce);
  const update = useCallback(
    (values) => setPrefs((v) => ({ ...v, ...values })),
    [],
  );
  const sourceLabel = (id) =>
    t(
      sources[id],
      {
        local: "Local music",
        bodian: "Bodian",
        qq: "QQ Music",
        netease: "NetEase",
        kugou: "KuGou",
        "kugou-concept": "KuGou Concept",
        qishui: "Qishui",
      }[id],
    );
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme =
      prefs.theme === "system" ? (systemDark ? "dark" : "light") : prefs.theme;
    root.dataset.motion = reduced ? "reduced" : "full";
    root.dataset.density = prefs.compact ? "compact" : "normal";
    root.lang = t("zh-CN", "en");
    root.dataset.accent = prefs.accent;
    root.dataset.uiFont = prefs.uiFont === "system" ? "system" : "mint";
    root.style.setProperty("--base", accentColors[prefs.accent]);
    save("preferences", prefs);
  }, [prefs, systemDark, reduced, t]);
  useEffect(() => {
    const handler = () => {
      if (location.hash === "#guide") setGuide(true);
    };
    window.addEventListener("hashchange", handler);
    return () => window.removeEventListener("hashchange", handler);
  }, []);
  return (
    <Context.Provider value={{ prefs, update, t, reduced, sourceLabel }}>
      {guide ? (
        <Onboarding
          replay={load("ready", false)}
          finish={() => {
            save("ready", true);
            history.replaceState(null, "", location.pathname);
            setGuide(false);
          }}
        />
      ) : (
        <PlayerApp replay={() => setGuide(true)} />
      )}
    </Context.Provider>
  );
}
const mini = location.hash === "#mini-player";
if (mini) document.documentElement.classList.add("mini-window");
const overlay = location.hash === "#desktop-lyrics";
if (overlay) document.documentElement.classList.add("lyrics-window");
if (!mini && !overlay) {
  const stop = startDiagnostics();
  if (import.meta.hot) import.meta.hot.dispose(stop);
}
createRoot(document.getElementById("root")).render(
  mini ? (
    <MiniPlayer />
  ) : overlay ? (
    <DesktopLyrics />
  ) : (
    <Recovery>
      <Root />
    </Recovery>
  ),
);
