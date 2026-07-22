/**
 * App-level types shared between the Electron main process and the renderer.
 * Domain types (Assignment, Submission, CaptureResult, ...) come from the
 * plugin API; these describe how the hub stores and surfaces that data.
 */

import type {
  Assignment,
  AssignmentDetail,
  CaptureResult,
  Submission,
} from "@assignment-hub/plugin-api";

/** A connector type discovered on disk but not necessarily configured yet. */
export interface AvailableConnector {
  /** The connector's stable id (from `Connector.id`). */
  typeId: string;
  name: string;
  /** Absolute path the connector was loaded from (for diagnostics). */
  source: string;
}

/** A connector the user has configured and stored credentials for. */
export interface SavedConnector {
  id: string;
  typeId: string;
  name: string;
  connected: boolean;
  accountName?: string;
  lastError?: string;
  createdAt: string;
}

/** A user-defined or auto-detected class with a display color used on cards. */
export interface ClassRecord {
  id: string;
  name: string;
  color: string;
  /** Stable link to a connector course, e.g. `canvas:20760`. */
  sourceKey?: string;
  /** Short course code when available. */
  code?: string;
  createdAt: string;
}

/** Hub-owned per-assignment preferences (archive, etc.). */
export interface AssignmentMeta {
  /** `${connectorId}:${assignmentId}` */
  key: string;
  archived: boolean;
}

/** Per-connector offline cache / sync metadata. */
export interface ConnectorSyncState {
  connectorId: string;
  lastSyncedAt?: string;
  lastError?: string;
}

/** Result of refreshing assignments (live and/or offline cache). */
export interface AssignmentSyncResult {
  assignments: Assignment[];
  fromCache: boolean;
  lastSyncedAt?: string;
  errors: string[];
}

/** A stored capture, wrapping the connector's CaptureResult with an id/time. */
export interface CaptureRecord {
  id: number;
  assignmentId: string;
  connectorId: string;
  result: CaptureResult;
  capturedAt: string;
}

export type CaptureProgressPhase =
  | "starting"
  | "running"
  | "finishing"
  | "done"
  | "error";

/** Live progress pushed from main while a Codex/dummy capture runs. */
export interface CaptureProgressEvent {
  assignmentId: string;
  connectorId: string;
  status: string;
  logLine?: string;
  screenshotPath?: string;
  phase: CaptureProgressPhase;
}

export interface ActiveCaptureInfo {
  assignmentId: string;
  connectorId: string;
  startedAt: string;
}

/** Standard envelope so IPC calls can surface errors without throwing across the bridge. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** Shape exposed on `window.hub` by the preload bridge. */
export interface HubApi {
  connectors: {
    available(): Promise<Result<AvailableConnector[]>>;
    list(): Promise<Result<SavedConnector[]>>;
    add(input: {
      typeId: string;
      name?: string;
      credentials: Record<string, unknown>;
    }): Promise<Result<SavedConnector>>;
    remove(id: string): Promise<Result<void>>;
    reauthenticate(id: string): Promise<Result<SavedConnector>>;
  };
  assignments: {
    list(connectorId: string): Promise<Result<Assignment[]>>;
    get(connectorId: string, assignmentId: string): Promise<Result<AssignmentDetail>>;
    listCached(connectorId?: string): Promise<Result<Assignment[]>>;
    sync(connectorIds: string[]): Promise<Result<AssignmentSyncResult>>;
    listMeta(): Promise<Result<AssignmentMeta[]>>;
    setArchived(key: string, archived: boolean): Promise<Result<AssignmentMeta>>;
    listSyncStates(): Promise<Result<ConnectorSyncState[]>>;
  };
  classes: {
    list(): Promise<Result<ClassRecord[]>>;
    upsert(input: {
      id?: string;
      name: string;
      color: string;
      sourceKey?: string | null;
      code?: string | null;
    }): Promise<Result<ClassRecord>>;
    remove(id: string): Promise<Result<void>>;
    ensure(names: string[]): Promise<Result<ClassRecord[]>>;
    /** Pull courses from all connected connectors and upsert them. */
    syncFromConnectors(): Promise<Result<ClassRecord[]>>;
  };
  submissions: {
    list(connectorId: string, assignmentId: string): Promise<Result<Submission[]>>;
  };
  capture: {
    run(connectorId: string, assignmentId: string): Promise<Result<CaptureRecord>>;
    history(assignmentId: string): Promise<Result<CaptureRecord[]>>;
    active(): Promise<Result<ActiveCaptureInfo | null>>;
    onProgress(cb: (event: CaptureProgressEvent) => void): () => void;
    onDone(cb: (record: CaptureRecord) => void): () => void;
  };
  files: {
    dataUrl(filePath: string): Promise<Result<string>>;
    readText(filePath: string): Promise<Result<string>>;
    open(filePath: string): Promise<Result<void>>;
    reveal(filePath: string): Promise<Result<void>>;
  };
  external: {
    open(url: string): Promise<Result<void>>;
  };
  security: {
    encryptionAvailable(): Promise<Result<boolean>>;
  };
}

declare global {
  interface Window {
    hub: HubApi;
  }
}

export type {
  Assignment,
  AssignmentDetail,
  CaptureResult,
  Submission,
} from "@assignment-hub/plugin-api";
