# Assignment Hub

A generic macOS hub for managing assignments and submissions from external learning-system connectors.

## Structure

- `apps/hub` — Electron-based macOS hub application (generic, no connector-specific code).
- `packages/plugin-api` — Shared TypeScript contract that every connector implements.
- `packages/dummy-connector` — Sample connector for testing the hub UI.
- `packages/canvas-connector` — Canvas LMS connector with API, browser automation, and computer-use fallback.

## Agent ownership

- **macOS hub app** (`apps/hub`) — built by Claude Code CLI as a generic Electron app.
- **Canvas connector** (`packages/canvas-connector`) — built by Cursor composer/grok subagents using Canvas MCP, browser automation, and computer-use fallback.
- **Plugin API** (`packages/plugin-api`) — shared boundary, created first so both agents can reference it.

## Getting started

```bash
npm install
npm run build
npm run dev
```

The hub will discover both the demo connector and the Canvas connector automatically.

## Canvas connector setup

1. Get a Canvas API token from your Canvas account: **Account → Settings → New Access Token**.
2. Create the Canvas MCP env file:

```bash
cp ~/.local/share/canvas-mcp/.env.example ~/.local/share/canvas-mcp/.env
# Edit .env with your CANVAS_API_URL and CANVAS_API_TOKEN
```

3. Restart Cursor so the Canvas MCP server loads the new credentials.
4. In the hub app, open **Settings**, add the **Canvas LMS** connector, and enter:
   - `canvasApiUrl` — e.g. `https://yourschool.instructure.com/api/v1`
   - `canvasApiToken` — your Canvas API token
   - `courseId` (optional) — restrict to one course ID

## Manual connector test

```bash
CANVAS_API_URL="https://yourschool.instructure.com/api/v1" \
CANVAS_API_TOKEN="your-token" \
npm run test:manual --workspace=@assignment-hub/canvas-connector
```

See `packages/canvas-connector/README.md` for details on capture logic, browser automation, and computer-use fallback.