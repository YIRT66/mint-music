import { spawnSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve("audio-engine/target");
const run = spawnSync(
  "cargo",
  [
    "build",
    "--release",
    "--locked",
    "--manifest-path",
    "audio-engine/Cargo.toml",
    "--target-dir",
    dir,
  ],
  { stdio: "inherit", windowsHide: true },
);
if (run.status !== 0) process.exit(run.status || 1);
copyFileSync(resolve(dir, "release/mint-audio.exe"), "src-tauri/MintAudio.exe");
