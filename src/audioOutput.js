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
