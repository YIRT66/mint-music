import { anySignal } from "./abortSignals.mjs";
import {
  alternatives,
  localRecordingIndex,
  preferred,
} from "./entitlements.mjs";
import { report } from "./diagnostics";
import { searchPage } from "./cache";
import { sources } from "./core.mjs";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  playable,
  storeAudio,
  warmTrack,
  focusPlayback,
  invalidateStream,
  playbackSource,
  cachedAudioUrl,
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

function qualityKey(track, prefs) {
  return prefs.globalQuality && prefs.globalQuality !== "auto"
    ? prefs.globalQuality
    : "auto:" + (prefs.musicQuality?.[sourceOf(track)] || "");
}

// 暂停中换流也要确认新地址能读取元数据，且不能短暂发声。
function waitForMetadata(audio, signal) {
  return new Promise((resolve, reject) => {
    const done = (e) => {
      clearTimeout(timer);
      audio.removeEventListener("loadedmetadata", done);
      audio.removeEventListener("error", done);
      signal.removeEventListener("abort", done);
      if (e?.type === "loadedmetadata") resolve();
      else
        reject(signal.reason || audio.error || new Error("Metadata timeout"));
    };
    const timer = setTimeout(done, 10000);
    audio.addEventListener("loadedmetadata", done);
    audio.addEventListener("error", done);
    signal.addEventListener("abort", done);
  });
}

export function usePlayer({
  statuses = [],
  localTracks,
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
    shufflePlan = useRef(null),
    qualityBase = useRef(null),
    qualityIntent = useRef(null);
  const [qualityChanging, setQualityChanging] = useState(false);
  const localCopy = useMemo(
    () =>
      localRecordingIndex(
        prefs.preferLocalAudio && prefs.globalQuality === "auto"
          ? localTracks || []
          : [],
      ),
    [localTracks, prefs.preferLocalAudio, prefs.globalQuality],
  );
  const lastHint = useRef(0);
  function prepare(track, intentOnly = false) {
    if (
      !track?.id ||
      !prefs.preload ||
      prefs.guestMode ||
      navigator.connection?.saveData ||
      navigator.onLine === false ||
      starting.current ||
      document.hidden
    )
      return;
    const selected = preferred(track, prefs);
    if (localCopy(selected)) return;
    if (intentOnly) {
      const now = Date.now();
      if (now - lastHint.current < 1100 || !prefs.preloadAudio) return;
      lastHint.current = now;
    }
    return warmTrack(selected, prefs.preloadAudio, intentOnly);
  }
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
      if (
        !i &&
        prefs.preloadAudio &&
        !audibleTrack?.localPlayback &&
        !audibleTrack?.localResolved &&
        !audibleTrack?.cacheHit
      )
        storeAudio(streamTrack.current || preferred(current, prefs));
      if (i >= count) return;
      const next =
        queue[
          shuffled ? shufflePlan.current?.next : (index + i + 1) % queue.length
        ];
      i++;
      if (next) {
        const requested = preferred(next, prefs);
        await warmTrack(requested, prefs.preloadAudio && !localCopy(requested));
      }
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
    prefs.globalQuality,
    localCopy,
    audibleTrack,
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

  // 首次播放与音质切换共用取消信号。切档不走 play()，不重写队列、历史或漫游状态。
  useEffect(() => {
    const base = qualityBase.current;
    if (
      !base ||
      busy ||
      qualityChanging ||
      starting.current ||
      problem ||
      !audio.getAttribute("src") ||
      audio.ended
    )
      return;
    const intent = qualityKey(base, prefs);
    if (qualityIntent.current === intent) return;
    qualityIntent.current = intent;
    const selected = preferred(base, prefs);
    if (selected.quality === streamTrack.current?.quality) return;

    const version = seq.current;
    const controller = new AbortController();
    const { signal } = controller;
    starting.current = controller;
    const release = focusPlayback(selected);
    setQualityChanging(true);
    async function change() {
      const oldSrc = audio.getAttribute("src");
      let swapped = false,
        position,
        paused;
      async function load(url) {
        audio.src = url;
        audio.currentTime = position;
        if (paused) await waitForMetadata(audio, signal);
        else await startStream(audio, signal, 10000, t);
      }
      try {
        // 解析期间原曲继续播放。以真正换流时的位置和暂停状态为准。
        const file = localCopy(selected);
        const url = file?.url || (await playable(selected, false, signal));
        if (
          signal.aborted ||
          audio.ended ||
          audio.getAttribute("src") !== oldSrc
        )
          return;
        if (!url) throw Error("No stream");
        const audible = file
          ? { ...base, localPlayback: true }
          : playbackSource(selected, url);
        if (sourceOf(audible) !== sourceOf(base) || audible.id !== base.id)
          throw Error("Different recording");
        if (url !== oldSrc) {
          position = audio.currentTime;
          paused = audio.paused;
          swapped = true;
          setBusy(true);
          try {
            await load(url);
          } catch (error) {
            if (signal.aborted || !cachedAudioUrl(url)) throw error;
            const fresh = await playable(selected, true, signal);
            if (signal.aborted) return;
            await load(fresh);
            if (signal.aborted) return;
            streamTrack.current = selected;
            setAudibleTrack(playbackSource(selected, fresh));
            return;
          }
        }
        if (signal.aborted) return;
        streamTrack.current = selected;
        setAudibleTrack(audible);
      } catch {
        if (signal.aborted) return;
        invalidateStream(selected);
        if (swapped) {
          try {
            await load(oldSrc);
          } catch {
            if (!signal.aborted)
              setProblem(
                t("无法恢复播放，请重试", "Unable to resume. Please retry."),
              );
            return;
          }
        }
        if (!signal.aborted)
          notify(
            t(
              "本曲切换失败，已保留原音质",
              "Quality change failed. Kept the previous stream.",
            ),
          );
      } finally {
        release();
        if (version === seq.current) {
          starting.current = null;
          setQualityChanging(false);
          setBusy(false);
        }
      }
    }
    void change();
  }, [
    prefs.globalQuality,
    prefs.musicQuality,
    busy,
    qualityChanging,
    problem,
    audibleTrack,
  ]);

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
    setQualityChanging(false);
    qualityBase.current = null;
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
      let original = selected;
      let retryDefault = false;
      const file = localCopy(original);
      // 声卡、原音源和会员匹配并行，任一请求被切歌取消后都不会接管新歌曲。
      const primary = (
        file
          ? Promise.resolve(file.url)
          : bili
            ? biliRequest("play", track.bvid, track.part || 1)
            : playable(original, false, controller.signal)
      ).then(
        (value) => ({ value }),
        (error) => ({ error }),
      );
      const lookup = new AbortController();
      const signal = anySignal([controller.signal, lookup.signal]);
      const matches = file
        ? Promise.resolve([])
        : alternatives(track, statuses, prefs, searchPage, signal);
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
        let receivedStream = false,
          cached = false;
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
          } else
            url = await playable(
              selected,
              n > 0 && !file && !retryDefault,
              controller.signal,
            );
          if (version !== seq.current) return;
          if (!url) throw Error(t("没有可用的播放地址", "No playable stream"));
          audio.src = url;
          cached = cachedAudioUrl(url);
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
            file && !n
              ? { ...track, localPlayback: true }
              : local || bili
                ? selected
                : playbackSource(selected, url);
          if (!local && !bili) {
            const base =
              sourceOf(audible) === sourceOf(selected)
                ? candidate
                  ? choices[attempt]
                  : track
                : audible;
            qualityBase.current = base;
            qualityIntent.current = qualityKey(base, prefs);
            if (base === audible && sourceOf(audible) !== sourceOf(selected))
              streamTrack.current = base;
          }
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
          if (!local && !(file && !n)) invalidateStream(selected);
          if (candidate) continue;
          // 自选档位取不到资源时，只再尝试一次平台默认档位。
          if (
            !n &&
            !cached &&
            !local &&
            !bili &&
            selected.quality &&
            e.status !== 401 &&
            e.status !== 429 &&
            !e.retryable
          ) {
            retryDefault = true;
            original = track;
            continue;
          }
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
      if (!local && !bili) warmTrack(preferred(track, prefs), false);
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
    setQualityChanging(false);
    qualityBase.current = null;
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
    qualityChanging,
    prepare,
    requestedQuality: streamTrack.current?.quality,
    enqueue,
    changeQueue,
    stop,
    queueRef,
  };
}
