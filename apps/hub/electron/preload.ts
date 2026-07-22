import { contextBridge, ipcRenderer } from "electron";
import type {
  ActiveCaptureInfo,
  CaptureProgressEvent,
  CaptureRecord,
  HubApi,
  Result,
} from "../src/types";

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>;

const api: HubApi = {
  connectors: {
    available: () => invoke("connectors:available"),
    list: () => invoke("connectors:list"),
    add: (input) => invoke("connectors:add", input),
    remove: (id) => invoke("connectors:remove", id),
    reauthenticate: (id) => invoke("connectors:reauthenticate", id),
  },
  assignments: {
    list: (connectorId) => invoke("assignments:list", connectorId),
    get: (connectorId, assignmentId) =>
      invoke("assignments:get", connectorId, assignmentId),
    listCached: (connectorId) => invoke("assignments:listCached", connectorId),
    sync: (connectorIds) => invoke("assignments:sync", connectorIds),
    listMeta: () => invoke("assignments:listMeta"),
    setArchived: (key, archived) =>
      invoke("assignments:setArchived", key, archived),
    listSyncStates: () => invoke("assignments:listSyncStates"),
  },
  classes: {
    list: () => invoke("classes:list"),
    upsert: (input) => invoke("classes:upsert", input),
    remove: (id) => invoke("classes:remove", id),
    ensure: (names) => invoke("classes:ensure", names),
    syncFromConnectors: () => invoke("classes:syncFromConnectors"),
  },
  submissions: {
    list: (connectorId, assignmentId) =>
      invoke("submissions:list", connectorId, assignmentId),
  },
  capture: {
    run: (connectorId, assignmentId) =>
      invoke("capture:run", connectorId, assignmentId),
    history: (assignmentId) => invoke("capture:history", assignmentId),
    active: () => invoke<Result<ActiveCaptureInfo | null>>("capture:active"),
    onProgress: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, data: CaptureProgressEvent) => {
        cb(data);
      };
      ipcRenderer.on("capture:progress", listener);
      return () => {
        ipcRenderer.removeListener("capture:progress", listener);
      };
    },
    onDone: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, data: CaptureRecord) => {
        cb(data);
      };
      ipcRenderer.on("capture:done", listener);
      return () => {
        ipcRenderer.removeListener("capture:done", listener);
      };
    },
  },
  files: {
    dataUrl: (filePath) => invoke("files:dataUrl", filePath),
    readText: (filePath) => invoke("files:readText", filePath),
    open: (filePath) => invoke("files:open", filePath),
    reveal: (filePath) => invoke("files:reveal", filePath),
  },
  external: {
    open: (url) => invoke("external:open", url),
  },
  security: {
    encryptionAvailable: () => invoke("security:encryptionAvailable"),
  },
};

contextBridge.exposeInMainWorld("hub", api);
