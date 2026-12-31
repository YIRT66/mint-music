import { anySignal } from "./abortSignals.mjs";
import { alternatives, preferred } from "./entitlements.mjs";
import { report } from "./diagnostics";
import { searchPage } from "./cache";
import { sources } from "./core.mjs";
import { useEffect, useRef, useState } from "react";
import {
  playable,
  storeAudio,
  warmTrack,
  focusPlayback,
  invalidateStream,
  playbackSource,
} from "./cache";
import { attachOutput, detachOutput } from "./audioOutput";
import { desktop } from "./platform";
import { biliRequest } from "./bili.mjs";
import { sourceOf, nextIndex, load, save, emptyTrack } from "./core.mjs";

// WebView2 的 play() 在音频节点迟迟没有返回首包时可能一直挂起。
async function startStream(audio, signal, timeout, t) {
  let timer;
  const timeoutError = new Error(
    t("音频加载超时，请重试", "Audio stream timed out. Retry."),
  );
  let cancel;
  try {
    await Promise.race([
      audio.play(),
      new Promise((_, reject) => {
        cancel = () => reject(signal.reason);
        signal.addEventListener("abort", cancel, { once: true });
        timer = setTimeout(() => reject(timeoutError), timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

export function usePlayer({
  statuses = [],
  prefs,
  notify,
  t,
  onListen,
  onSkip,
  scope,
  available,
  extend,
}) {
  const [audio] = useState(() => {
    const el = new Audio();
    if (desktop) el.crossOrigin = "anonymous";
    return el;
  });
  const [visual, setVisual] = useState(null);
  const [current, setCurrent] = useState(emptyTrack),
    [queue, setQueue] = useState([]),
    [busy, setBusy] = useState(false),
    [playing, setPlaying] = useState(false),
    [problem, setProblem] = useState(""),
    [radio, setRadio] = useState(false),
    [audibleTrack, setAudibleTrack] = useState(null);
  const [radioOrder, updateOrder] = useState("list");
  const orderRef = useRef("list");
  function setRadioOrder(order) {
    orderRef.current = order;
    updateOrder(order);
  }
  const mode = radio ? radioOrder : prefs.mode;
  const seq = useRef(0),
    starting = useRef(null),
    recorded = useRef(false),
    saved = useRef(null),
    back = useRef([]),
    restored = useRef("");
  const queueRef = useRef(queue),
    streamTrack = useRef(null),
    shufflePlan = useRef(null);
  useEffect(() => {
    if (!playing) return;
    const index = queue.findIndex((t) => t.id === current.id);
    const shuffled = !radio && mode === "shuffle";
    if (shuffled && queue.length > 1 && index >= 0) {
      const plan = shufflePlan.current;
      if (plan?.queue !== queue || plan.current !== current.id) {
        shufflePlan.current = {
          queue,
          current: current.id,
          next: nextIndex("shuffle", queue.length, index, 1),
        };
      }
    } else shufflePlan.current = null;
    let timer,
      stopped = false,
      i = 0;
    const count =
      prefs.preload && mode !== "one"
        ? Math.min(queue.length - 1, prefs.preloadCount || 3, 5)
        : 0;
    async function fill() {
      if (
        stopped ||
        audio.paused ||
        index < 0 ||
        navigator.connection?.saveData
      )
        return;
      if (audio.readyState < 3 || starting.current) {
        timer = setTimeout(fill, 300);
        return;
      }
      if (!i && prefs.preloadAudio)
        storeAudio(streamTrack.current || preferred(current, prefs));
      if (i >= count) return;
      const next =
        queue[
          shuffled ? shufflePlan.current?.next : (index + i + 1) % queue.length
        ];
      i++;
      if (next) await warmTrack(preferred(next, prefs), prefs.preloadAudio);
      if (!stopped && !shuffled && i < count) timer = setTimeout(fill, 450);
    }
    timer = setTimeout(fill, 300);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [
    playing,
    queue,
    current,
    mode,
    radio,
    prefs.preload,
    prefs.preloadAudio,
    prefs.preloadCount,
    prefs.musicQuality,
  ]);
  function changeQueue(items) {
    queueRef.current = items;
    setQueue(items);
  }
  useEffect(() => {
    audio.defaultPlaybackRate = prefs.speed;
    audio.playbackRate = prefs.speed;
  }, [audio, prefs.speed]);
  useEffect(() => {
    if (
      !desktop &&
      prefs.output &&
      audio.setSinkId &&
      audio.sinkId !== prefs.output
    )
      audio
        .setSinkId(prefs.output)
        .catch(() =>
          notify(
            t(
              "所选输出设备不可用，已使用系统默认设备",
              "Audio device unavailable. Using system output.",
            ),
          ),
        );
  }, [audio, prefs.output, notify, t]);
  useEffect(() => {
    if (!navigator.mediaSession) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artist,
      album: current.album || "",
      artwork: current.cover ? [{ src: current.cover }] : [],
    });
    return () => {
      navigator.mediaSession.metadata = null;
    };
  }, [current]);
  useEffect(() => {
    const media = navigator.mediaSession;
    if (!media) return;
    const actions = {
      pause: () => audio.pause(),
      play: () => {
        if (audio.paused) toggle();
      },
      previoustrack: () => skip(-1),
      nexttrack: () => skip(1),
      seekto: ({ seekTime }) => {
        if (Number.isFinite(audio.duration))
          audio.currentTime = Math.min(audio.duration, seekTime);
      },
    };
    for (const [key, fn] of Object.entries(actions)) {
      try {
        media.setActionHandler(key, fn);
      } catch {}
    }
    return () => {
      for (const key of Object.keys(actions)) {
        try {
          media.setActionHandler(key, null);
        } catch {}
      }
    };
  });
  useEffect(() => {
    audio.volume = prefs.volume;
  }, [prefs.volume]);
  useEffect(() => {
    if (!available || restored.current === scope) return;
    restored.current = scope;
    if (!prefs.resume) return;
    const prev = load("position." + scope, null);
    const track = available.find((t) => t.id === prev?.id);
    if (track && !audio.getAttribute("src")) {
      saved.current = prev;
      setCurrent(track);
      changeQueue([
        track,
        ...available.filter(
          (t) => t.id !== track.id && sourceOf(t) === sourceOf(track),
        ),
      ]);
    }
  }, [available, prefs.resume, scope]);
  useEffect(() => {
    let waiting,
      stalled = false;
    const wait = () => {
      clearTimeout(waiting);
      waiting = setTimeout(() => {
        if (!audio.paused && !starting.current && audio.readyState < 3) {
          stalled = true;
          report("stall");
        }
      }, 300);
    };
    const update = () => {
      clearTimeout(waiting);
      if (stalled && !audio.paused) report("resume");
      stalled = false;
      setPlaying(!audio.paused);
    };
    audio.addEventListener("waiting", wait);
    audio.addEventListener("stalled", wait);
    const error = () => {
      if (!starting.current && audio.error && audio.getAttribute("src")) {
        invalidateStream(streamTrack.current || current);
        report("audio");
        setPlaying(false);
        setBusy(false);
        setProblem(
          t(
            "音频无法播放，请重试或切换歌曲",
            "Cannot play audio. Retry or choose another track.",
          ),
        );
      }
    };
    audio.addEventListener("playing", update);
    audio.addEventListener("pause", update);
    audio.addEventListener("error", error);
    return () => {
      clearTimeout(waiting);
      audio.removeEventListener("waiting", wait);
      audio.removeEventListener("stalled", wait);
      audio.removeEventListener("playing", update);
      audio.removeEventListener("pause", update);
      audio.removeEventListener("error", error);
    };
  }, [audio, current, t]);
  useEffect(
    () => () => {
      seq.current++;
      starting.current?.abort();
      focusPlayback(null);
      audio.pause();
      detachOutput(audio);
      audio.removeAttribute("src");
      audio.load();
    },
    [audio],
  );
  useEffect(() => {
    const persist = () => {
      if (
        prefs.resume &&
        sourceOf(current) !== "bilibili" &&
        audio.currentTime > 0 &&
        Number.isFinite(audio.duration) &&
        audio.currentTime < audio.duration - 0.5
      )
        save("position." + scope, {
          id: current.id,
          position: audio.currentTime,
        });
    };
    const timer = setInterval(persist, 3000);
    window.addEventListener("pagehide", persist);
    audio.addEventListener("pause", persist);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", persist);
      audio.removeEventListener("pause", persist);
    };
  }, [audio, current, scope, prefs.resume]);

  async function play(track, list, isRadio = false, fromHistory = false) {
    if (!track?.id) return;
    if (prefs.guestMode && sourceOf(track) !== "local") {
      notify(t("请先登录薄荷音乐", "Sign in to play online music"));
      return;
    }
    if (prefs.guestMode && list)
      list = list.filter((row) => sourceOf(row) === "local");
    const version = ++seq.current;
    starting.current?.abort();
    const controller = new AbortController();
    starting.current = controller;
    let selected = preferred(track, prefs);
    let release = focusPlayback(selected);
    streamTrack.current = selected;
    if (
      current?.id !== track.id &&
      recorded.current &&
      !audio.ended &&
      audio.currentTime > 1 &&
      audio.currentTime < Math.min(30, audio.duration * 0.3)
    )
      onSkip(current);
    if (!fromHistory && current?.id !== track.id) {
      back.current.push(current.id);
      if (back.current.length > 500) back.current.shift();
    }
    const startAt = saved.current?.id === track.id ? saved.current.position : 0;
    saved.current = null;
    recorded.current = false;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    setCurrent(track);
    setAudibleTrack(null);
    setVisual(null);
    setPlaying(false);
    setProblem("");
    setBusy(true);
    setRadio(isRadio);
    if (!isRadio) setRadioOrder("list");
    const nextQueue = list || queueRef.current;
    changeQueue(
      nextQueue.some((x) => x.id === track.id)
        ? nextQueue
        : [track, ...nextQueue],
    );
    try {
      const local = sourceOf(track) === "local",
        bili = sourceOf(track) === "bilibili";
      const original = selected;
      // 声卡、原音源和会员匹配并行，任一请求被切歌取消后都不会接管新歌曲。
      const primary = (
        bili
          ? biliRequest("play", track.bvid, track.part || 1)
          : playable(original, false, controller.signal)
      ).then(
        (value) => ({ value }),
        (error) => ({ error }),
      );
      const lookup = new AbortController();
      const signal = anySignal([controller.signal, lookup.signal]);
      const matches = alternatives(track, statuses, prefs, searchPage, signal);
      // 已有有效地址时只给会员搜索一个短暂的优先窗口。原音源失败仍等完整搜索。
      const ready = primary.then(async (result) => {
        if (result.error) return matches;
        if (!signal.aborted)
          await new Promise((resolve) => {
            const done = () => {
              clearTimeout(timer);
              resolve();
            };
            const timer = setTimeout(done, 180);
            signal.addEventListener("abort", done, { once: true });
          });
        return [];
      });
      const [, choices] = await Promise.all([
        attachOutput(audio),
        Promise.race([matches, ready]).finally(() => lookup.abort()),
      ]);
      if (version !== seq.current) return;
      let stream = null;
      if (bili) {
        const result = await primary;
        if (version !== seq.current) return;
        if (result.error) throw result.error;
        stream = result.value;
        setVisual({ ...stream, id: track.id });
      }
      for (let attempt = 0; attempt < choices.length + 2; attempt++) {
        const n = Math.max(0, attempt - choices.length);
        const candidate = attempt < choices.length;
        selected = candidate ? preferred(choices[attempt], prefs) : original;
        if (selected !== streamTrack.current) {
          release();
          release = focusPlayback(selected);
          streamTrack.current = selected;
        }
        let receivedStream = false;
        try {
          let url;
          if (stream) url = stream.audios?.[n] || stream.audio;
          else if (!candidate && !n) {
            const result = await primary;
            if (
              result.error &&
              !(choices.length && result.error.name === "AbortError")
            )
              throw result.error;
            url =
              result.value ||
              (await playable(selected, false, controller.signal));
          } else url = await playable(selected, n > 0, controller.signal);
          if (version !== seq.current) return;
          if (!url) throw Error(t("没有可用的播放地址", "No playable stream"));
          audio.src = url;
          receivedStream = true;
          audio.currentTime =
            startAt ||
            (bili && track.startAt < track.duration ? track.startAt : 0) ||
            0;
          if (local) await audio.play();
          else
            await startStream(audio, controller.signal, n ? 15000 : 10000, t);
          if (version !== seq.current) return;
          setProblem("");
          const audible =
            local || bili ? selected : playbackSource(selected, url);
          setAudibleTrack(audible);
          if (sourceOf(audible) !== sourceOf(selected)) {
            notify(
              t("正在播放同版本 · ", "Playing matching version · ") +
                sources[sourceOf(audible)],
            );
          } else if (candidate)
            notify(
              t("正在使用会员音源 · ", "Using membership · ") +
                sources[sourceOf(selected)],
            );
          break;
        } catch (e) {
          if (
            version !== seq.current ||
            e.name === "AbortError" ||
            e.name === "NotAllowedError"
          )
            throw e;
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
          if (!local) invalidateStream(selected);
          if (candidate) continue;
          // 解析接口已负责瞬时故障重试。仅在拿到流之后播放失败时刷新地址。
          if (!bili && (!receivedStream || (e.status >= 400 && e.status < 500)))
            throw e;
          if (local || n || (bili && !stream.audios?.[1]))
            throw e instanceof DOMException
              ? Error(
                  t(
                    "音频无法播放，请重试或切换歌曲",
                    "Cannot play audio. Retry or choose another track.",
                  ),
                )
              : e;
        }
      }
      if (version !== seq.current) return;
      if (!local && !bili) warmTrack(track, false);
      if (!recorded.current) {
        recorded.current = true;
        onListen(track);
      }
      if (
        isRadio &&
        nextQueue.findIndex((x) => x.id === track.id) >= nextQueue.length - 4
      )
        extend(nextQueue);
    } catch (e) {
      if (version === seq.current && e.name !== "AbortError") {
        report("source");
        setProblem(e.message || String(e));
      }
    } finally {
      release();
      if (version === seq.current) {
        starting.current = null;
        setBusy(false);
      }
    }
  }
  function toggle() {
    if (!current.id) {
      if (available?.length) play(available[0], available);
      return;
    }
    if (playing) {
      audio.pause();
      return;
    }
    if (busy) return;
    if (!audio.getAttribute("src") || problem) play(current, queue, radio);
    else audio.play().catch((e) => setProblem(e.message));
  }
  async function skip(delta, ended = false) {
    const list = queueRef.current;
    if (!list.length) return;
    if (ended && mode === "one") {
      audio.currentTime = 0;
      audio.play().catch((e) => setProblem(e.message));
      return;
    }
    const i = list.findIndex((x) => x.id === current.id);
    if (delta < 0 && !radio && mode === "shuffle") {
      const prior = list.find((x) => x.id === back.current.at(-1));
      if (prior) {
        back.current.pop();
        play(prior, list, radio, true);
        return;
      }
    }
    if (
      radio &&
      delta > 0 &&
      i === list.length - 1 &&
      sourceOf(current) !== "local"
    ) {
      const id = seq.current;
      const more = await extend(list);
      if (id !== seq.current) return;
      if (more?.length) {
        play(more[0], queueRef.current, true);
        return;
      }
      notify(t("暂时没有新的漫游歌曲", "No new radio tracks right now"));
      return;
    }
    play(
      list[
        !radio &&
        prefs.mode === "shuffle" &&
        delta > 0 &&
        shufflePlan.current?.queue === list &&
        shufflePlan.current.current === current.id
          ? shufflePlan.current.next
          : nextIndex(radio ? "list" : prefs.mode, list.length, i, delta)
      ],
      list,
      radio,
    );
  }
  useEffect(() => {
    const ended = () => skip(1, true);
    audio.addEventListener("ended", ended);
    return () => audio.removeEventListener("ended", ended);
  });
  function enqueue(track, next) {
    if (track.id === current.id) return;
    const list = queueRef.current.filter((t) => t.id !== track.id);
    list.splice(
      next ? list.findIndex((t) => t.id === current.id) + 1 : list.length,
      0,
      track,
    );
    changeQueue(list);
  }
  function stop() {
    ++seq.current;
    starting.current?.abort();
    starting.current = null;
    focusPlayback(null);
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    setBusy(false);
    setProblem("");
    setPlaying(false);
    setRadio(false);
    setRadioOrder("list");
    setVisual(null);
    setCurrent(emptyTrack);
    setAudibleTrack(null);
    changeQueue([]);
    back.current = [];
    saved.current = null;
  }
  return {
    audio,
    visual,
    playing,
    queue,
    current,
    busy,
    problem,
    radio,
    audibleTrack,
    radioOrder,
    orderRef,
    setRadioOrder,
    play,
    skip,
    toggle,
    enqueue,
    changeQueue,
    stop,
    queueRef,
  };
}
