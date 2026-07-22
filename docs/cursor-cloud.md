# Cursor Cloud setup

Use this checklist to run Assignment Hub cloud agents with secrets and MCP configured.

## 1. Connect the repository

1. Open [Cursor Cloud Agents](https://cursor.com/dashboard/cloud-agents).
2. Connect GitHub if not already connected.
3. Select **utmostelf5752/assignment-hub** (or your fork).

The repo ships `.cursor/environment.json`, which tells cloud agents how to boot:

- **Dockerfile** — Ubuntu 24.04, Node 20, Python 3 (for Canvas MCP)
- **install** — `bash .cursor/install.sh` (npm install, build, Canvas MCP clone)

## 2. Add secrets

Go to **Dashboard → Cloud Agents → Secrets** and add:

| Name | Type | Example |
|------|------|---------|
| `CANVAS_API_URL` | Runtime Secret | `https://yourschool.instructure.com/api/v1` |
| `CANVAS_API_TOKEN` | Runtime Secret | your Canvas personal access token |

Optional:

| Name | Type | Notes |
|------|------|-------|
| `CANVAS_COURSE_ID` | Environment Variable | Single course for connector tests |
| `ASSIGNMENT_HUB_WORKSPACE` | Environment Variable | Defaults to `<repo>/workspace` |

**Do not** commit real tokens. Use `.env.example` as a reference only.

### Getting a Canvas token

In Canvas: **Account → Settings → Approved Integrations → New Access Token**.

## 3. Register MCP servers (Cloud)

Cloud agents **do not** read `.cursor/mcp.json` from the repo. Register servers in the dashboard.

### canvas-api (stdio)

Installed automatically by `.cursor/install.sh` on each boot.

| Field | Value |
|-------|-------|
| Name | `canvas-api` |
| Command | `.cursor/mcp/canvas-mcp/.venv/bin/canvas-mcp-server` |
| Env | `CANVAS_API_URL`, `CANVAS_API_TOKEN` |

Use the same secret values from step 2.

### cursor-ide-browser

Built into Cursor. Enable it in the **MCP dropdown** when starting a cloud agent session.

## 4. Start a cloud agent

1. Go to [cursor.com/agents](https://cursor.com/agents).
2. Pick **assignment-hub** and branch `main`.
3. Enable MCP servers (`canvas-api`, `cursor-ide-browser`).
4. Send a task, e.g. “Run the Canvas connector manual test and list my assignments.”

The agent should run:

```bash
npm run build
npm run test:manual --workspace=@assignment-hub/canvas-connector
```

## 5. Save a snapshot (recommended)

After the first successful boot:

1. Open the environment in the Cloud Agents dashboard.
2. **Save snapshot** so future agents skip the Canvas MCP clone and npm cold start.
3. Copy the snapshot ID into `.cursor/environment.json`:

```json
{
  "snapshot": "snapshot-YYYYMMDD-...",
  "build": { "dockerfile": "Dockerfile", "context": ".." },
  "install": "bash .cursor/install.sh"
}
```

Commit the snapshot ID so the whole team benefits.

## Local IDE vs Cloud

| Surface | MCP config | Secrets |
|---------|-----------|---------|
| Cursor IDE (local) | `.cursor/mcp.json` | Shell env or `~/.cursor` secrets |
| Cloud agents | Dashboard → Integrations & MCP | Dashboard → Secrets |

Keep both in sync when adding new MCP servers.

## Limitations

- **Electron app** (`npm run dev`) only runs on macOS locally, not in cloud VMs.
- **Computer-use capture** (Orca) is macOS-only; cloud agents should use API or browser MCP capture paths.
- **Hub SQLite state** lives on the local Mac at `~/Library/Application Support/Assignment Hub/` — cloud agents work on connector code and API tests, not the desktop app's persisted settings.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `CANVAS_API_TOKEN` missing | Add Runtime Secret in dashboard; restart agent |
| Canvas MCP not found | Re-run install: `bash .cursor/install.sh` |
| MCP server missing in cloud | Register in dashboard, not just `.cursor/mcp.json` |
| `better-sqlite3` build error | Dockerfile includes build-essential; rebuild environment |
| Electron won't start | Expected on Linux — use build + connector tests instead |
