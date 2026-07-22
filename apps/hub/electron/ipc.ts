/**
 * IPC handlers. This is the only place the renderer's requests meet the store
 * and the connector registry. Every handler returns a `Result<T>` envelope so
 * connector/storage failures surface as data instead of unhandled exceptions
 * crossing the bridge.
 */

import { BrowserWindow, ipcMain, shell } from "electron";
import * as fs from "node:fs/promises";
import * as path from "node:path";

import type { AuthCredentials, AssignmentDetail } from "@assignment-hub/plugin-api";
import type { AssignmentSyncResult, Result } from "../src/types";
import {
  getActiveCapture,
  runCodexCapture,
  runDummyCapture,
  type CaptureProgressEvent,
  type CaptureSeed,
} from "./codex-capture";
import { ConnectorRegistry } from "./registry";
import { credentialsEncryptionAvailable } from "./secrets";
import type { Store } from "./store";

function broadcastProgress(event: CaptureProgressEvent): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send("capture:progress", event);
  }
}

/** Track which connector instances have been authenticated this process. */
const authenticatedConnectors = new Set<string>();

const IMAGE_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

function fail(error: unknown): Result<never> {
  const message = error instanceof Error ? error.message : String(error);
  return { ok: false, error: message };
}

/** Wrap an async handler so thrown errors become `Result` failures. */
function handle<T>(
  channel: string,
  fn: (...args: unknown[]) => Promise<T>
): void {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return ok(await fn(...args));
    } catch (err) {
      return fail(err);
    }
  });
}

export function registerIpc(store: Store, registry: ConnectorRegistry): void {
  // --- Connectors -----------------------------------------------------------
  handle("connectors:available", async () => {
    registry.refresh();
    return registry.available();
  });

  handle("connectors:list", async () => store.listConnectors());

  handle("connectors:add", async (rawInput) => {
    const input = rawInput as {
      typeId: string;
      name?: string;
      credentials: Record<string, unknown>;
    };
    registry.refresh();
    if (!registry.hasType(input.typeId)) {
      throw new Error(`Unknown connector type "${input.typeId}"`);
    }
    const instance = registry.instance(input.typeId, input.typeId);
    const createdAt = new Date().toISOString();

    let connected = false;
    let accountName: string | undefined;
    let lastError: string | undefined;
    try {
      const auth = await instance.authenticate(input.credentials as AuthCredentials);
      connected = auth.success;
      accountName = auth.accountName;
      if (!auth.success) lastError = auth.error ?? "Authentication failed";
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }

    const saved = {
      id: instance.id,
      typeId: input.typeId,
      name: input.name?.trim() || instance.name,
      connected,
      accountName,
      lastError,
      createdAt,
      credentials: input.credentials,
    };
    store.upsertConnector(saved);
    if (connected) authenticatedConnectors.add(saved.id);
    const { credentials: _omit, ...publicView } = saved;
    void _omit;
    return publicView;
  });

  handle("connectors:remove", async (rawId) => {
    const id = String(rawId);
    store.removeConnector(id);
    registry.dropInstance(id);
    authenticatedConnectors.delete(id);
    return undefined;
  });

  handle("connectors:reauthenticate", async (rawId) => {
    const id = String(rawId);
    const stored = store.getConnector(id);
    if (!stored) throw new Error(`No connector with id "${id}"`);
    registry.refresh();
    const instance = registry.instance(stored.id, stored.typeId);
    const auth = await instance.authenticate(stored.credentials as AuthCredentials);
    if (auth.success) authenticatedConnectors.add(id);
    else authenticatedConnectors.delete(id);
    store.updateConnectorStatus(id, {
      connected: auth.success,
      accountName: auth.accountName,
      lastError: auth.success ? undefined : auth.error ?? "Authentication failed",
    });
    const refreshed = store.listConnectors().find((c) => c.id === id);
    if (!refreshed) throw new Error("Connector vanished after update");
    return refreshed;
  });

  // --- Assignments ----------------------------------------------------------
  handle("assignments:list", async (rawConnectorId) => {
    const connectorId = String(rawConnectorId);
    try {
      const instance = await resolveAuthenticatedInstance(store, registry, connectorId);
      const assignments = await instance.listAssignments();
      store.saveAssignments(connectorId, assignments);
      return assignments;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      store.setSyncState(connectorId, { lastError: message });
      const cached = store.listCachedAssignments(connectorId);
      if (cached.length > 0) return cached;
      throw err;
    }
  });

  handle("assignments:listCached", async (rawConnectorId) => {
    if (rawConnectorId === undefined || rawConnectorId === null) {
      return store.listCachedAssignments();
    }
    return store.listCachedAssignments(String(rawConnectorId));
  });

  handle("assignments:sync", async (rawConnectorIds) => {
    const connectorIds = Array.isArray(rawConnectorIds)
      ? rawConnectorIds.map(String)
      : [];
    const errors: string[] = [];
    let anyLive = false;

    for (const connectorId of connectorIds) {
      const stored = store.getConnector(connectorId);
      if (!stored?.connected) continue;
      try {
        const instance = await resolveAuthenticatedInstance(store, registry, connectorId);
        const assignments = await instance.listAssignments();
        store.saveAssignments(connectorId, assignments);
        anyLive = true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        store.setSyncState(connectorId, { lastError: message });
        errors.push(`${stored.name}: ${message}`);
      }
    }

    const assignments = store
      .listCachedAssignments()
      .filter((a) => connectorIds.includes(a.connectorId));
    assignments.sort((a, b) => dueSortValue(a) - dueSortValue(b));

    const syncStates = store.listSyncStates().filter((s) =>
      connectorIds.includes(s.connectorId),
    );
    const lastSyncedAt = syncStates
      .map((s) => s.lastSyncedAt)
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1);

    const result: AssignmentSyncResult = {
      assignments,
      fromCache: !anyLive && assignments.length > 0,
      lastSyncedAt,
      errors,
    };
    return result;
  });

  handle("assignments:get", async (rawConnectorId, rawAssignmentId) => {
    const connectorId = String(rawConnectorId);
    const assignmentId = String(rawAssignmentId);
    try {
      const instance = await resolveAuthenticatedInstance(store, registry, connectorId);
      const detail = await instance.getAssignment(assignmentId);
      store.saveAssignmentDetail(detail);
      return detail;
    } catch (err) {
      const cached = store.getCachedAssignmentDetail(connectorId, assignmentId);
      if (cached) return cached;
      throw err;
    }
  });

  handle("assignments:listMeta", async () => store.listAssignmentMeta());

  handle("assignments:setArchived", async (rawKey, rawArchived) => {
    return store.setAssignmentArchived(String(rawKey), Boolean(rawArchived));
  });

  handle("assignments:listSyncStates", async () => store.listSyncStates());

  // --- Classes --------------------------------------------------------------
  handle("classes:list", async () => store.listClasses());

  handle("classes:upsert", async (rawInput) => {
    const input = rawInput as {
      id?: string;
      name: string;
      color: string;
      sourceKey?: string | null;
      code?: string | null;
    };
    return store.upsertClass(input);
  });

  handle("classes:remove", async (rawId) => {
    store.removeClass(String(rawId));
    return undefined;
  });

  handle("classes:ensure", async (rawNames) => {
    const names = Array.isArray(rawNames) ? rawNames.map(String) : [];
    return store.ensureClasses(names);
  });

  handle("classes:syncFromConnectors", async () => {
    const connected = store.listConnectors().filter((c) => c.connected);
    const discovered: Array<{ sourceKey: string; name: string; code?: string }> = [];

    for (const connector of connected) {
      try {
        const instance = await resolveAuthenticatedInstance(store, registry, connector.id);
        if (typeof instance.listCourses !== "function") continue;
        const courses = await instance.listCourses();
        for (const course of courses) {
          discovered.push({
            sourceKey: `${connector.typeId}:${course.id}`,
            name: course.name,
            code: course.code,
          });
        }
      } catch {
        // Keep previously synced classes when a connector is offline.
      }
    }

    return store.ensureClassesFromCourses(discovered);
  });

  // --- Submissions ----------------------------------------------------------
  handle("submissions:list", async (rawConnectorId, rawAssignmentId) => {
    const connectorId = String(rawConnectorId);
    const assignmentId = String(rawAssignmentId);
    try {
      const instance = await resolveAuthenticatedInstance(store, registry, connectorId);
      const submissions = await instance.listSubmissions(assignmentId);
      store.saveSubmissions(assignmentId, submissions);
      return submissions;
    } catch (err) {
      const cached = store.listCachedSubmissions(assignmentId);
      if (cached.length > 0) return cached;
      throw err;
    }
  });

  // --- Capture --------------------------------------------------------------
  handle("capture:run", async (rawConnectorId, rawAssignmentId) => {
    const connectorId = String(rawConnectorId);
    const assignmentId = String(rawAssignmentId);
    if (getActiveCapture()) {
      throw new Error(
        "A capture is already running. Wait for it to finish before starting another.",
      );
    }

    const instance = await resolveAuthenticatedInstance(store, registry, connectorId);
    const detail = await instance.getAssignment(assignmentId);
    store.saveAssignmentDetail(detail);

    const seed = await buildCaptureSeed(instance, detail);
    const emit = (event: CaptureProgressEvent) => broadcastProgress(event);

    // Codex (or the demo simulator) is the only scan path from the hub UI.
    const result =
      connectorId === "dummy" || instance.id === "dummy"
        ? await runDummyCapture({ connectorId, seed, emit })
        : await runCodexCapture({ connectorId, seed, emit });

    const record = store.addCapture(assignmentId, connectorId, result);
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send("capture:done", record);
    }
    return record;
  });

  handle("capture:history", async (rawAssignmentId) => {
    return store.listCaptures(String(rawAssignmentId));
  });

  handle("capture:active", async () => getActiveCapture());

  // --- Files ----------------------------------------------------------------
  handle("files:dataUrl", async (rawPath) => {
    const filePath = String(rawPath);
    const ext = path.extname(filePath).toLowerCase();
    const mime = IMAGE_MIME[ext];
    if (!mime) throw new Error(`Unsupported preview type: ${ext || "(none)"}`);
    const buffer = await fs.readFile(filePath);
    return `data:${mime};base64,${buffer.toString("base64")}`;
  });

  handle("files:readText", async (rawPath) => {
    const filePath = path.resolve(String(rawPath));
    const base = path.basename(filePath);
    const allowedNames = new Set([
      "report.md",
      "last-message.md",
      "metadata.json",
      "prompt.md",
      "content.md",
      "content.txt",
      "transcript.txt",
    ]);
    if (!allowedNames.has(base)) {
      throw new Error(`Reading "${base}" is not allowed`);
    }
    return fs.readFile(filePath, "utf8");
  });

  handle("files:open", async (rawPath) => {
    const filePath = path.resolve(String(rawPath));
    // Only open local filesystem paths — never remote URLs via shell.openPath.
    if (/^[a-z][a-z0-9+.-]*:/i.test(String(rawPath)) && !filePath.startsWith("/")) {
      throw new Error("Remote URLs must be opened with external.open");
    }
    const errMsg = await shell.openPath(filePath);
    if (errMsg) throw new Error(errMsg);
    return undefined;
  });

  handle("files:reveal", async (rawPath) => {
    shell.showItemInFolder(String(rawPath));
    return undefined;
  });

  handle("external:open", async (rawUrl) => {
    const url = new URL(String(rawUrl));
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("Only HTTP(S) URLs can be opened in the browser");
    }
    await shell.openExternal(url.toString());
    return undefined;
  });

  handle("security:encryptionAvailable", async () =>
    credentialsEncryptionAvailable(),
  );
}

function dueSortValue(a: { dueAt?: string }): number {
  if (!a.dueAt) return Number.POSITIVE_INFINITY;
  const t = new Date(a.dueAt).getTime();
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

async function resolveAuthenticatedInstance(
  store: Store,
  registry: ConnectorRegistry,
  connectorId: string
) {
  const stored = store.getConnector(connectorId);
  if (!stored) throw new Error(`No connector with id "${connectorId}"`);
  registry.refresh();
  const instance = registry.instance(stored.id, stored.typeId);
  if (!authenticatedConnectors.has(connectorId)) {
    const auth = await instance.authenticate(stored.credentials as AuthCredentials);
    if (!auth.success) {
      throw new Error(auth.error ?? `Failed to authenticate connector "${stored.name}"`);
    }
    authenticatedConnectors.add(connectorId);
  }
  return instance;
}

async function buildCaptureSeed(
  instance: { listSubmissions: (id: string) => Promise<{ url?: string }[]> },
  detail: AssignmentDetail,
): Promise<CaptureSeed> {
  let submissionUrl: string | undefined;
  try {
    const submissions = await instance.listSubmissions(detail.id);
    submissionUrl = submissions.find((s) => s.url)?.url;
  } catch {
    // Student roles may 403 listing submissions — seed without it.
  }

  const extra = detail.extra ?? {};
  const externalToolUrl =
    (typeof extra.externalToolUrl === "string" && extra.externalToolUrl) ||
    (typeof extra.external_tool_url === "string" && extra.external_tool_url) ||
    undefined;

  return {
    assignment: detail,
    submissionUrl,
    externalToolUrl,
    submissionTypes: detail.submissionTypes ?? [],
  };
}
