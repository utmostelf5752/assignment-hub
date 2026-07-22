# Assignment Hub (macOS app)

A generic Electron + React + TypeScript desktop app for browsing assignments and
submissions from any connector that implements the shared
[`@assignment-hub/plugin-api`](../../packages/plugin-api) contract.

The app contains **no connector-specific code**. Connectors are discovered at
runtime from `packages/*-connector` and loaded through the plugin API only.

## Features

- Sidebar listing configured connectors with live connection status.
- Assignment list (title, due date, submission types, capture flag).
- Assignment detail with instructions, due date, and a submission list.
- Submission detail showing text, URL, files, and score.
- Capture flow: a **Capture** button calls `connector.captureSubmission()` and
  renders the returned files, screenshots, and summary.
- Settings screen to add/remove connectors with a generic key/value credential
  form. Credentials are stored per connector and passed to `authenticate()`.
- Local persistence in SQLite (`better-sqlite3`) behind a swappable store
  abstraction.

## Architecture

```
apps/hub
├── electron/            # Main process (Node)
│   ├── main.ts          # Window + app lifecycle
│   ├── preload.ts       # contextBridge -> window.hub
│   ├── ipc.ts           # IPC handlers (store + registry glue)
│   ├── registry.ts      # Discovers/loads packages/*-connector
│   └── store.ts         # Store interface + SQLite implementation
└── src/                 # Renderer (React)
    ├── api.ts           # Typed wrapper over window.hub
    ├── components/      # UI
    └── types.ts         # IPC + app types
```

The renderer never imports Node modules, connectors, or the database. It only
calls `window.hub.*`, which the preload bridge forwards over IPC to the main
process. The main process owns the store and the connector registry.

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
