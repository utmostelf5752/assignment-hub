# Canvas Connector

Canvas LMS connector for [Assignment Hub](../../README.md). Implements the shared `Connector` interface from `@assignment-hub/plugin-api`.

## Features

- Authenticate with a Canvas API token and base URL
- List assignments across enrolled courses
- Get assignment details and submissions
- Capture submission content via:
  - **Canvas API** — text entries and file uploads (`online_text_entry`, `online_upload`)
  - **Browser automation** — external tools (Google Assignments LTI) and URL submissions via `cursor-ide-browser` MCP
  - **Computer-use fallback** — Orca `orca computer` commands when browser MCP is unavailable

## Prerequisites

1. **Canvas API token** — Generate at your institution's Canvas: *Account → Settings → Approved Integrations → New Access Token*
2. **Canvas MCP server** (optional, for Cursor agents) — installed at `~/.local/share/canvas-mcp`
3. **Orca CLI** (optional, for computer-use fallback) — `orca computer` commands

## Credentials

The connector expects these credentials (stored by the hub or passed to `authenticate()`):

| Field | Required | Description |
|-------|----------|-------------|
| `canvasApiUrl` | Yes | Canvas REST API base URL, e.g. `https://canvas.instructure.com/api/v1` |
| `canvasApiToken` | Yes | Personal access token |
| `courseId` | No | Limit to a single course (otherwise all active enrollments) |

## Canvas MCP Server Setup

The Canvas MCP server is configured in `~/.cursor/mcp_config.json`:

```json
{
  "mcpServers": {
    "canvas-api": {
      "command": "/Users/jagruth/.local/share/canvas-mcp/.venv/bin/canvas-mcp-server",
      "env": {
        "CANVAS_API_URL": "${CANVAS_API_URL}",
        "CANVAS_API_TOKEN": "${CANVAS_API_TOKEN}"
      }
    }
  }
}
```

Set environment variables before starting Cursor:

```bash
export CANVAS_API_URL="https://yourschool.instructure.com/api/v1"
export CANVAS_API_TOKEN="your-token-here"
```

To reinstall the MCP server:

```bash
git clone https://github.com/vishalsachdev/canvas-mcp ~/.local/share/canvas-mcp
cd ~/.local/share/canvas-mcp
python3 -m venv .venv
.venv/bin/pip install -e .
```

## Usage

### From code

```typescript
import { createCanvasConnector } from "@assignment-hub/canvas-connector";

const connector = createCanvasConnector();

const auth = await connector.authenticate({
  canvasApiUrl: "https://canvas.instructure.com/api/v1",
  canvasApiToken: process.env.CANVAS_API_TOKEN!,
});

const assignments = await connector.listAssignments();
const result = await connector.captureSubmission(assignments[0].id);
console.log(result.path); // workspace/canvas-captures/<course>/<assignment>/
```

### Manual test script

```bash
cd packages/canvas-connector

CANVAS_API_URL="https://yourschool.instructure.com/api/v1" \
CANVAS_API_TOKEN="your-token" \
npm run test:manual
```

Optional: `CANVAS_COURSE_ID=12345` to limit to one course.

### Build

```bash
npm run build --workspace=@assignment-hub/canvas-connector
```

## Capture Output

Captures are saved to `workspace/canvas-captures/<course-id>/<assignment-id>/`:

```
workspace/canvas-captures/12345/67890/
├── metadata.json      # capture method, timestamp, extras
├── content.md         # or content.txt
├── screenshot.png     # browser/computer-use captures
└── files/             # downloaded submission files
```

Override the workspace root with `ASSIGNMENT_HUB_WORKSPACE`.

## Assignment IDs

Assignment IDs use the format `<courseId>:<assignmentId>` because Canvas assignments are scoped to courses.

## Browser Automation

Browser capture uses the `cursor-ide-browser` MCP server when running inside Cursor. Inject a `BrowserAutomationClient` or `mcpToolCaller` via `CaptureOrchestrator` options for custom integrations.

If a login/OAuth prompt is detected, capture stops and reports a blocker — it will not attempt to guess credentials.

## Computer-Use Fallback

When browser MCP fails or the submission requires a desktop app window, the connector falls back to:

```bash
orca computer get-app-state --app com.google.Chrome --restore-window --json
orca computer set-value --app com.google.Chrome --element-index <n> --value "<url>"
orca computer press-key --app com.google.Chrome --key Return
```

Requires Orca with accessibility and screen recording permissions.

## Architecture

```
src/
├── index.ts                 # CanvasConnector (implements Connector)
├── canvas-api.ts            # Direct REST client (primary)
├── capture-orchestrator.ts  # Decision tree for capture method
├── capture-browser.ts       # cursor-ide-browser MCP wrapper
├── capture-computer-use.ts  # Orca computer-use fallback
└── types.ts                 # Canvas-specific types
```

The connector uses **direct REST calls** at runtime. The Canvas MCP server is for Cursor agent tooling; both share the same Canvas API credentials.
