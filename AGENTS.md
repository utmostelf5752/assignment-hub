# Assignment Hub

macOS Electron hub for managing assignments from pluggable LMS connectors.

## Repository layout

- `apps/hub` — Electron + React desktop app (generic, no connector-specific code)
- `packages/plugin-api` — shared `Connector` interface
- `packages/dummy-connector` — sample connector for UI testing
- `packages/canvas-connector` — Canvas LMS connector (API + browser capture)

## Common commands

```bash
npm install          # install all workspaces
npm run build        # compile all packages
npm run dev          # start Electron hub (macOS only)
```

Test the Canvas connector against a live Canvas instance:

```bash
npm run test:manual --workspace=@assignment-hub/canvas-connector
```

Requires `CANVAS_API_URL` and `CANVAS_API_TOKEN` environment variables.

## Cursor Cloud specific instructions

Cloud agents run on **Ubuntu Linux VMs**, not macOS. Use this section when working in [Cursor Cloud Agents](https://cursor.com/agents).

### What works in Cloud

- `npm install` and `npm run build` (all TypeScript workspaces compile)
- Canvas connector manual test (`npm run test:manual --workspace=@assignment-hub/canvas-connector`)
- Connector development, API calls, and browser-based capture via `cursor-ide-browser` MCP
- Canvas MCP server (installed by `.cursor/install.sh` into `.cursor/mcp/canvas-mcp/`)

### What does not work in Cloud

- `npm run dev` / Electron GUI (requires macOS + display)
- `npm run package` / `.dmg` builds (macOS electron-builder targets)
- Orca `computer-use` capture fallback (macOS desktop automation only)

### Required secrets

Add these in **[Cursor Dashboard → Cloud Agents → Secrets](https://cursor.com/dashboard/cloud-agents)** as **Runtime Secrets** (not committed to git):

| Secret | Required | Description |
|--------|----------|-------------|
| `CANVAS_API_URL` | Yes | Canvas REST base URL, e.g. `https://yourschool.instructure.com/api/v1` |
| `CANVAS_API_TOKEN` | Yes | Canvas personal access token |

Optional:

| Secret | Description |
|--------|-------------|
| `CANVAS_COURSE_ID` | Limit connector tests to one course |
| `ASSIGNMENT_HUB_WORKSPACE` | Capture output directory (default: `<repo>/workspace`) |

### MCP servers in Cloud

Repo `.cursor/mcp.json` configures the **local IDE**. Cloud agents read MCP from the **dashboard**, not the repo file.

After the environment boots (`.cursor/install.sh` installs the Canvas MCP venv), register this server under **Dashboard → Integrations & MCP**:

- **Name:** `canvas-api`
- **Type:** stdio command
- **Command:** `.cursor/mcp/canvas-mcp/.venv/bin/canvas-mcp-server`
- **Env:** `CANVAS_API_URL`, `CANVAS_API_TOKEN` (same Runtime Secrets above)

Enable **cursor-ide-browser** from the MCP dropdown when starting a cloud agent (built-in).

Full checklist: [docs/cursor-cloud.md](docs/cursor-cloud.md)

### Verify the environment

```bash
npm run build
npm run test:manual --workspace=@assignment-hub/canvas-connector
```

If both succeed, the cloud environment is correctly configured.

### Snapshot workflow

1. Start a cloud agent on this repo — it uses `.cursor/environment.json`.
2. Confirm `install` completes and tests pass.
3. Save a snapshot from the Cloud Agents dashboard.
4. Optionally add the snapshot ID to `.cursor/environment.json` for faster cold starts.

## Architecture notes

- Connectors are discovered at runtime from `packages/*-connector`.
- Assignment IDs for Canvas use `<courseId>:<assignmentId>`.
- Captures write to `workspace/canvas-captures/<course>/<assignment>/`.
- Hub credentials are stored in SQLite at Electron `userData` (local macOS app only).
