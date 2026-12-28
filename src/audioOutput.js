import { invoke } from "@tauri-apps/api/core";
import { desktop } from "./platform";
import { load } from "./core.mjs";

// 一个音频图只连接一次。WebView2 负责解码和变速，独立进程独占实际输出路径。
const nodes = new WeakMap(),
  active = new Set();
let context, worklet, boot, selected, recovering, stopTimer;
export const outputControl = (action, device) =>
  invoke("output_control", {
    action,
    device,
    capture: load("preferences", {}).captureWindow !== false,
  });
const setting = () => load("preferences", {}).nativeDevice || "";
const warn = (error) =>
  window.dispatchEvent(
    new CustomEvent("mint-output-error", {
      detail: String(error?.message || error),
    }),
  );
async function start() {
  const device = setting();
  try {
    await outputControl("start", device);
    selected = device;
  } catch (e) {
    if (!device) throw e;
    await outputControl("start", "");
    selected = "";
    warn("所选声卡已离线，当前正在使用系统默认输出");
  }
}
function recover() {
  if (recovering) return;
  recovering = outputControl("restart", selected ?? setting())
    .catch((e) => {
      for (const a of active) a.pause();
      warn(e);
    })
    .finally(() => {
      recovering = null;
    });
}
async function build() {
  const ctx = new AudioContext({
    sinkId: { type: "none" },
    sampleRate: 48000,
    latencyHint: "interactive",
  });
  try {
    await ctx.audioWorklet.addModule("/mint-output.js");
    worklet = new AudioWorkletNode(ctx, "mint-sink", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: "explicit",
    });
    worklet.port.onmessage = ({ data }) => {
      if (!recovering) invoke("audio_packet", data).catch(recover);
    };
    worklet.connect(ctx.destination);
    context = ctx;
  } catch (e) {
    await ctx.close();
    throw e;
  }
}
function running(audio, yes) {
  if (yes) active.add(audio);
  else active.delete(audio);
  if (!worklet) return;
  clearTimeout(stopTimer);
  if (active.size) {
    worklet.port.postMessage(true);
    if (context.state === "suspended") context.resume().catch(warn);
  } else {
    stopTimer = setTimeout(() => {
      worklet.port.postMessage(false);
      context.suspend().catch(() => {});
    }, 95);
  }
}
export async function attachOutput(audio) {
  if (!desktop) return;
  if (!boot)
    boot = build().catch((e) => {
      boot = null;
      throw e;
    });
  await boot;
  await start();
  if (!nodes.has(audio)) {
    const node = context.createMediaElementSource(audio);
    node.connect(worklet);
    const begin = () => running(audio, true),
      end = () => running(audio, false);
    audio.addEventListener("play", begin);
    audio.addEventListener("pause", end);
    audio.addEventListener("ended", end);
    audio.addEventListener("emptied", end);
    nodes.set(audio, { node, begin, end });
  }
  if (!audio.paused) running(audio, true);
}
// 旁路监听已解码的信号。分析节点没有输出连接，不改变独立进程的路由。
export function readStageEnergy(audio, now) {
  const entry = nodes.get(audio);
  if (!entry || audio.paused) return 0;
  if (!entry.analyser) {
    const analyser = entry.node.context.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.58;
    entry.node.connect(analyser);
    Object.assign(entry, {
      analyser,
      bins: new Uint8Array(analyser.frequencyBinCount),
      level: 0,
      at: -1,
    });
  }
  const dt = now - entry.at;
  if (dt >= 0 && dt < 0.024) return entry.level;
  entry.at = now;
  entry.analyser.getByteFrequencyData(entry.bins);
  let sum = 0;
  for (let i = 1; i <= 16; i++) sum += entry.bins[i];
  const target = Math.min(1, Math.max(0, (sum / 16 - 62) / 160));
  entry.level =
    dt < 0 || dt > 0.4
      ? target
      : entry.level +
        (target - entry.level) *
          (1 - Math.exp(-dt / (target > entry.level ? 0.085 : 0.37)));
  return entry.level;
}
// 从同一次 FFT 采样读取 Folia 使用的五个频段，不创建第二条音频输出。
export function readStageBands(audio, time) {
  const entry = nodes.get(audio);
  if (!entry || audio.paused) return null;
  const power = readStageEnergy(audio, time) * 255;
  const { bins, analyser } = entry;
  const step = analyser.context.sampleRate / analyser.fftSize;
  function mean(lo, hi) {
    const start = Math.max(1, Math.round(lo / step)),
      end = Math.min(bins.length, Math.round(hi / step));
    let total = 0;
    for (let i = start; i < end; i++) total += bins[i];
    return total / Math.max(1, end - start);
  }
  return {
    power,
    bass: mean(20, 150),
    lowMid: mean(150, 400),
    mid: mean(400, 1200),
    vocal: mean(1000, 3500),
    treble: mean(3500, 16000),
    spectrum: bins,
  };
}
export async function playOutput(audio) {
  await attachOutput(audio);
  return audio.play();
}
export function detachOutput(audio) {
  const entry = nodes.get(audio);
  if (!entry) return;
  running(audio, false);
  entry.node.disconnect();
  audio.removeEventListener("play", entry.begin);
  for (const event of ["pause", "ended", "emptied"])
    audio.removeEventListener(event, entry.end);
  nodes.delete(audio);
}
export async function chooseOutput(device) {
  const info = await outputControl("restart", device);
  selected = device;
  return info;
}
