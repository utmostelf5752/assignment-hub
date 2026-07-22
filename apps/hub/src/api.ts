/**
 * Renderer-side wrapper around the preload `window.hub` bridge. Each call
 * unwraps the `Result` envelope and throws on failure, so components can use
 * plain async/await + try/catch instead of branching on `ok`.
 */

import type { HubApi, Result } from "./types";

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const hub: HubApi = window.hub;

export const api = {
  connectors: {
    available: async () => unwrap(await hub.connectors.available()),
    list: async () => unwrap(await hub.connectors.list()),
    add: async (input: Parameters<HubApi["connectors"]["add"]>[0]) =>
      unwrap(await hub.connectors.add(input)),
    remove: async (id: string) => unwrap(await hub.connectors.remove(id)),
    reauthenticate: async (id: string) =>
      unwrap(await hub.connectors.reauthenticate(id)),
  },
  assignments: {
    list: async (connectorId: string) =>
      unwrap(await hub.assignments.list(connectorId)),
    get: async (connectorId: string, assignmentId: string) =>
      unwrap(await hub.assignments.get(connectorId, assignmentId)),
    listCached: async (connectorId?: string) =>
      unwrap(await hub.assignments.listCached(connectorId)),
    sync: async (connectorIds: string[]) =>
      unwrap(await hub.assignments.sync(connectorIds)),
    listMeta: async () => unwrap(await hub.assignments.listMeta()),
    setArchived: async (key: string, archived: boolean) =>
      unwrap(await hub.assignments.setArchived(key, archived)),
    listSyncStates: async () => unwrap(await hub.assignments.listSyncStates()),
  },
  classes: {
    list: async () => unwrap(await hub.classes.list()),
    upsert: async (input: Parameters<HubApi["classes"]["upsert"]>[0]) =>
      unwrap(await hub.classes.upsert(input)),
    remove: async (id: string) => unwrap(await hub.classes.remove(id)),
    ensure: async (names: string[]) => unwrap(await hub.classes.ensure(names)),
    syncFromConnectors: async () => unwrap(await hub.classes.syncFromConnectors()),
  },
  submissions: {
    list: async (connectorId: string, assignmentId: string) =>
      unwrap(await hub.submissions.list(connectorId, assignmentId)),
  },
  capture: {
    run: async (connectorId: string, assignmentId: string) =>
      unwrap(await hub.capture.run(connectorId, assignmentId)),
    history: async (assignmentId: string) =>
      unwrap(await hub.capture.history(assignmentId)),
    active: async () => unwrap(await hub.capture.active()),
    onProgress: (cb: Parameters<HubApi["capture"]["onProgress"]>[0]) =>
      hub.capture.onProgress(cb),
    onDone: (cb: Parameters<HubApi["capture"]["onDone"]>[0]) => hub.capture.onDone(cb),
  },
  files: {
    dataUrl: async (filePath: string) => unwrap(await hub.files.dataUrl(filePath)),
    readText: async (filePath: string) => unwrap(await hub.files.readText(filePath)),
    open: async (filePath: string) => unwrap(await hub.files.open(filePath)),
    reveal: async (filePath: string) => unwrap(await hub.files.reveal(filePath)),
  },
  external: {
    open: async (url: string) => unwrap(await hub.external.open(url)),
  },
  security: {
    encryptionAvailable: async () => unwrap(await hub.security.encryptionAvailable()),
  },
};
