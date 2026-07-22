import { app, BrowserWindow, session } from "electron";
import * as fs from "node:fs";
import * as path from "node:path";

import { registerIpc } from "./ipc";
import { ConnectorRegistry } from "./registry";
import { SqliteStore } from "./store";

// Set by vite-plugin-electron. __dirname is dist-electron; APP_ROOT is apps/hub.
process.env.APP_ROOT = path.join(__dirname, "..");
const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const RENDERER_DIST = path.join(process.env.APP_ROOT, "dist");

let win: BrowserWindow | null = null;
let store: SqliteStore | null = null;

/** Walk up from a starting dir until a folder containing `packages/` is found. */
function findPackagesDir(start: string): string | null {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    const candidate = path.join(dir, "packages");
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * Apply a Content-Security-Policy via response headers. Production locks the
 * renderer down to its own bundled assets (plus data: images for capture
 * thumbnails); dev additionally permits the inline script / eval / websocket
 * that Vite's HMR and React Fast Refresh require.
 */
function applyCsp(): void {
  const prod =
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
    "font-src 'self' data:; img-src 'self' data:; connect-src 'self'";
  const dev =
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
    "style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; " +
    "connect-src 'self' ws: http: https:";
  const policy = VITE_DEV_SERVER_URL ? dev : prod;

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [policy],
      },
    });
  });
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 940,
    minHeight: 600,
    titleBarStyle: "hiddenInset",
    // Keep traffic lights centered in the dedicated titlebar strip.
    trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: "#f7f7f8",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once("ready-to-show", () => win?.show());

  if (VITE_DEV_SERVER_URL) {
    void win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    void win.loadFile(path.join(RENDERER_DIST, "index.html"));
  }
}

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath("userData"), "assignment-hub.db");
  store = new SqliteStore(dbPath);

  const packagesDir = findPackagesDir(process.env.APP_ROOT!);
  const registry = new ConnectorRegistry(packagesDir);
  registry.refresh();

  applyCsp();
  registerIpc(store, registry);
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    store?.close();
    app.quit();
  }
});

app.on("before-quit", () => {
  store?.close();
});
