import { defineConfig } from "vite";
import { existsSync } from "node:fs";
import react from "@vitejs/plugin-react";
import client from "./config/client.json" with { type: "json" };
function desktopIntro() {
  let enabled = false;
  return {
    name: "mint-desktop-startup",
    configResolved(config) { enabled = !["android", "web"].includes(config.mode); },
    transformIndexHtml() {
      if (enabled) return [{ tag: "script", attrs: { src: "/startup/boot.js" }, injectTo: "body-prepend" }];
    },
  };
}
export default defineConfig({
  define: {
    __FOLIA_AVAILABLE__: JSON.stringify(
      existsSync(new URL("./public/folia-local/engine.mjs", import.meta.url)),
    ),
  },
  plugins: [react(), desktopIntro()],
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 15190,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**", "**/output/**", "**/.codegraph/**"] },
    proxy: {
      "/v1": {
        target: process.env.MINT_DEV_SERVER || client.serverUrl,
        changeOrigin: true,
      },
    },
  },
  build: {
    target: "es2022",
    rollupOptions: {
      output: {
        manualChunks: {
          "search-runtime": ["pinyin-pro", "fuse.js"],
          "react-runtime": ["react", "react-dom"],
        },
      },
    },
  },
});
