import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import client from "./config/client.json" with { type: "json" };
export default defineConfig({
  plugins: [react()],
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
          "motion-runtime": ["gsap", "@gsap/react"],
        },
      },
    },
  },
});
