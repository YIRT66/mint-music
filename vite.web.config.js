import { defineConfig, mergeConfig } from "vite";
import desktop from "./vite.config.js";
export default defineConfig(mergeConfig(desktop, {
  base: "/assets/player/",
  publicDir: false,
  define: { __FOLIA_AVAILABLE__: "false" },
  build: {
    outDir: "output/player-web/website/assets/player",
    emptyOutDir: true,
    assetsDir: "chunks",
  },
}));
