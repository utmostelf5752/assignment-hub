#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> Installing npm dependencies"
npm install

echo "==> Building workspaces"
npm run build

echo "==> Creating workspace directories"
mkdir -p workspace packages/workspace/canvas-captures

CANVAS_MCP_DIR="$ROOT/.cursor/mcp/canvas-mcp"
if [ ! -x "$CANVAS_MCP_DIR/.venv/bin/canvas-mcp-server" ]; then
  echo "==> Installing Canvas MCP server (for agent tooling)"
  rm -rf "$CANVAS_MCP_DIR"
  git clone --depth 1 https://github.com/vishalsachdev/canvas-mcp "$CANVAS_MCP_DIR"
  python3 -m venv "$CANVAS_MCP_DIR/.venv"
  "$CANVAS_MCP_DIR/.venv/bin/pip" install --upgrade pip
  "$CANVAS_MCP_DIR/.venv/bin/pip" install -e "$CANVAS_MCP_DIR"
fi

echo "==> Environment ready"
