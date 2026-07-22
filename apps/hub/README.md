# Assignment Hub (macOS app)

A generic Electron + React + TypeScript desktop app for browsing assignments and
submissions from any connector that implements the shared
[`@assignment-hub/plugin-api`](../../packages/plugin-api) contract.

The app contains **no connector-specific code**. Connectors are discovered at
runtime from `packages/*-connector` and loaded through the plugin API only.

## Design notes

The hub UI borrows quiet-tool patterns from [T3 Code](https://github.com/pingdotgg/t3code):

- DM Sans + JetBrains/SF Mono (self-hosted for CSP)
- Semantic tokens, alpha borders, surface grain
- Soft elevation via 1px edge highlights (not heavy shadows)
- Dense mono labels, status dots with duty-cycled pulse
- Primary blue for actions/focus; light-first chrome

## Features

- Dedicated macOS titlebar strip so traffic lights never overlap interactive UI.
- Sidebar with Assignments, Archive (restore/undo), and Settings.
- Assignment list with due dates, class colors, search, and offline sync status.
- Assignment detail with instructions, submissions, and Codex capture reports.
- Capture flow uses Codex (or the demo simulator) to scan an assignment.
- Settings for connectors, class colors, and credential encryption status.
- Local SQLite cache with live sync + offline fallback.
- Credentials encrypted at rest via Electron `safeStorage` (macOS Keychain).

## Architecture

```
apps/hub
├── electron/            # Main process (Node)
│   ├── main.ts          # Window + app lifecycle
│   ├── preload.ts       # contextBridge -> window.hub
│   ├── ipc.ts           # IPC handlers (store + registry glue)
│   ├── registry.ts      # Discovers/loads packages/*-connector
│   ├── secrets.ts       # safeStorage credential encryption
│   ├── store.ts         # Store interface + SQLite implementation
│   └── codex-capture.ts # Codex / demo capture runners
└── src/                 # Renderer (React)
    ├── api.ts           # Typed wrapper over window.hub
    ├── components/      # UI
    └── types.ts         # IPC + app types
```

The renderer never imports Node modules, connectors, or the database. It only
calls `window.hub.*`, which the preload bridge forwards over IPC to the main
process. The main process owns the store and the connector registry. Connector
credentials are never exposed back to the renderer.

## Requirements

- macOS
- Node 18+ and npm 9+ (workspaces)

`better-sqlite3` is a native module, but v13 ships N-API prebuilt binaries that
work under both system Node and Electron with no compilation step, so
`npm install` needs no build toolchain. If you ever hit a native ABI mismatch,
run `npm run rebuild` inside `apps/hub`.

## Setup

From the **repository root**:

```bash
npm install        # installs workspaces, builds connectors, rebuilds native deps
npm run dev        # starts the hub (delegates to apps/hub)
```

Or from `apps/hub` directly:

```bash
npm run dev        # Vite + Electron with HMR
npm run build      # type-check + build renderer and main bundles
npm run package    # build a macOS .dmg via electron-builder (output in release/)
```

## Using the app

1. On first launch the app opens **Settings** (no connectors configured yet).
2. The bundled **Demo Connector** (`packages/dummy-connector`) is auto-discovered.
   Add it — any credentials are accepted — and it appears in the sidebar with two
   sample assignments and one sample submission.
3. Open an assignment, then click **Capture** to generate a real capture result
   (screenshots + files written to a temp folder) and view it inline.

## Adding your own connector

Create `packages/<name>-connector` that:

- has a `package.json` with a `main` pointing to compiled JS, and
- exports a `ConnectorFactory` (as `factory`, the default export, or a module
  with a `create()` method) whose `create()` returns a `Connector`.

Restart the app (or reopen Settings) and it will be discovered automatically. No
changes to `apps/hub` are required.

## Data location

State is stored in a SQLite database at Electron's `userData` path:

```
~/Library/Application Support/Assignment Hub/assignment-hub.db
```

Delete that file to reset all connectors, cached assignments, and captures.
