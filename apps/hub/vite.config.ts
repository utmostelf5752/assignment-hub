import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import electron from "vite-plugin-electron/simple";
import renderer from "vite-plugin-electron-renderer";
import path from "node:path";

// Native/node-only modules that must never be bundled into the Electron main
// process — they are required at runtime from node_modules instead.
const mainExternals = ["better-sqlite3", "electron"];

export default defineConfig({
  resolve: {
    alias: {
      "@": path.join(__dirname, "src"),
      "@assignment-hub/plugin-api": path.join(
        __dirname,
        "../../packages/plugin-api/src/index.ts"
      ),
    },
  },
  plugins: [
    react(),
    electron({
      main: {
        entry: "electron/main.ts",
        vite: {
          build: {
            rollupOptions: { external: mainExternals },
          },
        },
      },
      preload: {
        input: "electron/preload.ts",
        vite: {
          build: {
            rollupOptions: { external: mainExternals },
          },
        },
      },
      // The renderer stays a pure browser bundle; it talks to the main process
      // only through the preload-exposed `window.hub` bridge.
      renderer: {},
    }),
    renderer(),
  ],
});
