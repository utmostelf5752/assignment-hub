/**
 * Storage abstraction for the hub. The UI never touches this directly — it goes
 * through IPC — and the IPC layer only depends on the `Store` interface, so the
 * SQLite backend below can be swapped for any other implementation.
 */

import Database from "better-sqlite3";
import * as fs from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";

import type {
  Assignment,
  AssignmentDetail,
  CaptureResult,
  Submission,
} from "@assignment-hub/plugin-api";
import type {
  AssignmentMeta,
  CaptureRecord,
  ClassRecord,
  ConnectorSyncState,
  SavedConnector,
} from "../src/types";
import {
  decryptCredentials,
  encryptCredentials,
  isEncryptedCredentials,
} from "./secrets";

export interface StoredConnector extends SavedConnector {
  credentials: Record<string, unknown>;
}

const DEFAULT_CLASS_COLORS = [
  "#2563eb",
  "#dc2626",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#4f46e5",
];

export interface Store {
  listConnectors(): SavedConnector[];
  getConnector(id: string): StoredConnector | undefined;
  upsertConnector(connector: StoredConnector): void;
  updateConnectorStatus(
    id: string,
    patch: Partial<Pick<SavedConnector, "connected" | "accountName" | "lastError">>
  ): void;
  removeConnector(id: string): void;

  saveAssignments(connectorId: string, assignments: Assignment[]): void;
  listCachedAssignments(connectorId?: string): Assignment[];
  saveAssignmentDetail(detail: AssignmentDetail): void;
  saveSubmissions(assignmentId: string, submissions: Submission[]): void;
  listCachedSubmissions(assignmentId: string): Submission[];
  getCachedAssignmentDetail(
    connectorId: string,
    assignmentId: string,
  ): AssignmentDetail | undefined;

  addCapture(assignmentId: string, connectorId: string, result: CaptureResult): CaptureRecord;
  listCaptures(assignmentId: string): CaptureRecord[];

  listClasses(): ClassRecord[];
  upsertClass(input: {
    id?: string;
    name: string;
    color: string;
    sourceKey?: string | null;
    code?: string | null;
  }): ClassRecord;
  removeClass(id: string): void;
  /** Ensure a class exists for each discovered course; returns the full list. */
  ensureClassesFromCourses(
    courses: Array<{ sourceKey: string; name: string; code?: string }>
  ): ClassRecord[];
  /** @deprecated Prefer ensureClassesFromCourses. */
  ensureClasses(names: string[]): ClassRecord[];

  listAssignmentMeta(): AssignmentMeta[];
  setAssignmentArchived(key: string, archived: boolean): AssignmentMeta;

  getSyncState(connectorId: string): ConnectorSyncState | undefined;
  listSyncStates(): ConnectorSyncState[];
  setSyncState(
    connectorId: string,
    patch: { lastSyncedAt?: string | null; lastError?: string | null },
  ): ConnectorSyncState;

  close(): void;
}

export class SqliteStore implements Store {
  private db: Database.Database;

  constructor(filePath: string) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new Database(filePath);
    this.db.pragma("journal_mode = WAL");
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS connectors (
        id           TEXT PRIMARY KEY,
        type_id      TEXT NOT NULL,
        name         TEXT NOT NULL,
        credentials  TEXT NOT NULL,
        connected    INTEGER NOT NULL DEFAULT 0,
        account_name TEXT,
        last_error   TEXT,
        created_at   TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS assignments (
        id         TEXT PRIMARY KEY,
        connector_id TEXT NOT NULL,
        data       TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS submissions (
        id            TEXT PRIMARY KEY,
        assignment_id TEXT NOT NULL,
        connector_id  TEXT NOT NULL,
        data          TEXT NOT NULL,
        updated_at    TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS captures (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        assignment_id TEXT NOT NULL,
        connector_id  TEXT NOT NULL,
        result        TEXT NOT NULL,
        captured_at   TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS classes (
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        color      TEXT NOT NULL,
        source_key TEXT UNIQUE,
        code       TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS assignment_meta (
        key      TEXT PRIMARY KEY,
        archived INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS sync_state (
        connector_id   TEXT PRIMARY KEY,
        last_synced_at TEXT,
        last_error     TEXT
      );
    `);

    // Additive migrations for DBs created before source_key/code existed.
    const classCols = this.db
      .prepare("PRAGMA table_info(classes)")
      .all() as Array<{ name: string }>;
    const colNames = new Set(classCols.map((c) => c.name));
    if (!colNames.has("source_key")) {
      this.db.exec("ALTER TABLE classes ADD COLUMN source_key TEXT");
      this.db.exec(
        "CREATE UNIQUE INDEX IF NOT EXISTS classes_source_key_unique ON classes(source_key) WHERE source_key IS NOT NULL"
      );
    }
    if (!colNames.has("code")) {
      this.db.exec("ALTER TABLE classes ADD COLUMN code TEXT");
    }

    // Re-encrypt any legacy plaintext credential rows using the OS secret store.
    this.migrateCredentialsEncryption();
  }

  private migrateCredentialsEncryption(): void {
    const rows = this.db
      .prepare("SELECT id, credentials FROM connectors")
      .all() as Array<{ id: string; credentials: string }>;
    const update = this.db.prepare(
      "UPDATE connectors SET credentials = ? WHERE id = ?",
    );
    for (const row of rows) {
      if (isEncryptedCredentials(row.credentials)) continue;
      try {
        const parsed = decryptCredentials(row.credentials);
        update.run(encryptCredentials(parsed), row.id);
      } catch {
        // Leave the row alone if it cannot be parsed/encrypted yet.
      }
    }
  }

  listConnectors(): SavedConnector[] {
    const rows = this.db
      .prepare("SELECT * FROM connectors ORDER BY created_at ASC")
      .all() as ConnectorRow[];
    return rows.map(rowToSavedConnector);
  }

  getConnector(id: string): StoredConnector | undefined {
    const row = this.db
      .prepare("SELECT * FROM connectors WHERE id = ?")
      .get(id) as ConnectorRow | undefined;
    if (!row) return undefined;
    return {
      ...rowToSavedConnector(row),
      credentials: decryptCredentials(row.credentials),
    };
  }

  upsertConnector(connector: StoredConnector): void {
    this.db
      .prepare(
        `INSERT INTO connectors (id, type_id, name, credentials, connected, account_name, last_error, created_at)
         VALUES (@id, @type_id, @name, @credentials, @connected, @account_name, @last_error, @created_at)
         ON CONFLICT(id) DO UPDATE SET
           type_id = excluded.type_id,
           name = excluded.name,
           credentials = excluded.credentials,
           connected = excluded.connected,
           account_name = excluded.account_name,
           last_error = excluded.last_error`
      )
      .run({
        id: connector.id,
        type_id: connector.typeId,
        name: connector.name,
        credentials: encryptCredentials(connector.credentials ?? {}),
        connected: connector.connected ? 1 : 0,
        account_name: connector.accountName ?? null,
        last_error: connector.lastError ?? null,
        created_at: connector.createdAt,
      });
  }

  updateConnectorStatus(
    id: string,
    patch: Partial<Pick<SavedConnector, "connected" | "accountName" | "lastError">>
  ): void {
    const current = this.getConnector(id);
    if (!current) return;
    this.db
      .prepare(
        "UPDATE connectors SET connected = ?, account_name = ?, last_error = ? WHERE id = ?"
      )
      .run(
        (patch.connected ?? current.connected) ? 1 : 0,
        patch.accountName ?? current.accountName ?? null,
        patch.lastError !== undefined ? patch.lastError : current.lastError ?? null,
        id
      );
  }

  removeConnector(id: string): void {
    const tx = this.db.transaction((connectorId: string) => {
      this.db.prepare("DELETE FROM connectors WHERE id = ?").run(connectorId);
      this.db.prepare("DELETE FROM assignments WHERE connector_id = ?").run(connectorId);
      this.db.prepare("DELETE FROM submissions WHERE connector_id = ?").run(connectorId);
      this.db.prepare("DELETE FROM captures WHERE connector_id = ?").run(connectorId);
      this.db.prepare("DELETE FROM sync_state WHERE connector_id = ?").run(connectorId);
      this.db
        .prepare("DELETE FROM assignment_meta WHERE key LIKE ?")
        .run(`${connectorId}:%`);
    });
    tx(id);
  }

  saveAssignments(connectorId: string, assignments: Assignment[]): void {
    const now = new Date().toISOString();
    const upsert = this.db.prepare(
      `INSERT INTO assignments (id, connector_id, data, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    );
    const clearStale = this.db.prepare(
      `DELETE FROM assignments WHERE connector_id = ? AND id NOT IN (${assignments
        .map(() => "?")
        .join(",") || "NULL"})`,
    );
    const tx = this.db.transaction((items: Assignment[]) => {
      for (const a of items) upsert.run(a.id, connectorId, JSON.stringify(a), now);
      if (items.length === 0) {
        this.db
          .prepare("DELETE FROM assignments WHERE connector_id = ?")
          .run(connectorId);
      } else {
        clearStale.run(connectorId, ...items.map((a) => a.id));
      }
    });
    tx(assignments);
    this.setSyncState(connectorId, { lastSyncedAt: now, lastError: null });
  }

  listCachedAssignments(connectorId?: string): Assignment[] {
    const rows = (
      connectorId
        ? (this.db
            .prepare(
              "SELECT data FROM assignments WHERE connector_id = ? ORDER BY updated_at DESC",
            )
            .all(connectorId) as Array<{ data: string }>)
        : (this.db
            .prepare("SELECT data FROM assignments ORDER BY updated_at DESC")
            .all() as Array<{ data: string }>)
    );
    return rows
      .map((row) => safeParse<Assignment | null>(row.data, null))
      .filter((a): a is Assignment => Boolean(a?.id && a.connectorId));
  }

  saveAssignmentDetail(detail: AssignmentDetail): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO assignments (id, connector_id, data, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      )
      .run(detail.id, detail.connectorId, JSON.stringify(detail), now);
  }

  getCachedAssignmentDetail(
    connectorId: string,
    assignmentId: string,
  ): AssignmentDetail | undefined {
    const row = this.db
      .prepare("SELECT data FROM assignments WHERE id = ? AND connector_id = ?")
      .get(assignmentId, connectorId) as { data: string } | undefined;
    if (!row) return undefined;
    const parsed = safeParse<AssignmentDetail | null>(row.data, null);
    return parsed ?? undefined;
  }

  saveSubmissions(assignmentId: string, submissions: Submission[]): void {
    const now = new Date().toISOString();
    const upsert = this.db.prepare(
      `INSERT INTO submissions (id, assignment_id, connector_id, data, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    );
    const clearStale = this.db.prepare(
      `DELETE FROM submissions WHERE assignment_id = ? AND id NOT IN (${submissions
        .map(() => "?")
        .join(",") || "NULL"})`,
    );
    const tx = this.db.transaction((items: Submission[]) => {
      for (const s of items)
        upsert.run(s.id, assignmentId, s.connectorId, JSON.stringify(s), now);
      if (items.length === 0) {
        this.db
          .prepare("DELETE FROM submissions WHERE assignment_id = ?")
          .run(assignmentId);
      } else {
        clearStale.run(assignmentId, ...items.map((s) => s.id));
      }
    });
    tx(submissions);
  }

  listCachedSubmissions(assignmentId: string): Submission[] {
    const rows = this.db
      .prepare(
        "SELECT data FROM submissions WHERE assignment_id = ? ORDER BY updated_at DESC",
      )
      .all(assignmentId) as Array<{ data: string }>;
    return rows
      .map((row) => safeParse<Submission | null>(row.data, null))
      .filter((s): s is Submission => Boolean(s?.id && s.assignmentId));
  }

  addCapture(
    assignmentId: string,
    connectorId: string,
    result: CaptureResult
  ): CaptureRecord {
    const capturedAt = result.metadata.capturedAt ?? new Date().toISOString();
    const info = this.db
      .prepare(
        `INSERT INTO captures (assignment_id, connector_id, result, captured_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(assignmentId, connectorId, JSON.stringify(result), capturedAt);
    return {
      id: Number(info.lastInsertRowid),
      assignmentId,
      connectorId,
      result,
      capturedAt,
    };
  }

  listCaptures(assignmentId: string): CaptureRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM captures WHERE assignment_id = ? ORDER BY id DESC")
      .all(assignmentId) as CaptureRow[];
    return rows.map((row) => ({
      id: row.id,
      assignmentId: row.assignment_id,
      connectorId: row.connector_id,
      result: safeParse<CaptureResult>(row.result, emptyCapture(assignmentId, row.connector_id)),
      capturedAt: row.captured_at,
    }));
  }

  listClasses(): ClassRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM classes ORDER BY name COLLATE NOCASE ASC")
      .all() as ClassRow[];
    return rows.map(rowToClass);
  }

  upsertClass(input: {
    id?: string;
    name: string;
    color: string;
    sourceKey?: string | null;
    code?: string | null;
  }): ClassRecord {
    const name = input.name.trim();
    if (!name) throw new Error("Class name is required");
    const color = normalizeColor(input.color);
    const sourceKey =
      input.sourceKey === undefined
        ? undefined
        : input.sourceKey?.trim() || null;
    const code =
      input.code === undefined ? undefined : input.code?.trim() || null;

    const existingById = input.id
      ? (this.db.prepare("SELECT * FROM classes WHERE id = ?").get(input.id) as
          | ClassRow
          | undefined)
      : undefined;
    const existingBySource =
      sourceKey !== undefined && sourceKey !== null
        ? (this.db
            .prepare("SELECT * FROM classes WHERE source_key = ?")
            .get(sourceKey) as ClassRow | undefined)
        : undefined;

    const existing = existingById ?? existingBySource;
    if (existing) {
      const nextSource =
        sourceKey === undefined ? existing.source_key : sourceKey;
      const nextCode = code === undefined ? existing.code : code;
      this.db
        .prepare(
          "UPDATE classes SET name = ?, color = ?, source_key = ?, code = ? WHERE id = ?"
        )
        .run(name, color, nextSource, nextCode, existing.id);
      return {
        id: existing.id,
        name,
        color,
        sourceKey: nextSource ?? undefined,
        code: nextCode ?? undefined,
        createdAt: existing.created_at,
      };
    }

    const id = input.id ?? randomUUID();
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        "INSERT INTO classes (id, name, color, source_key, code, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(id, name, color, sourceKey ?? null, code ?? null, createdAt);
    return {
      id,
      name,
      color,
      sourceKey: sourceKey ?? undefined,
      code: code ?? undefined,
      createdAt,
    };
  }

  removeClass(id: string): void {
    this.db.prepare("DELETE FROM classes WHERE id = ?").run(id);
  }

  ensureClassesFromCourses(
    courses: Array<{ sourceKey: string; name: string; code?: string }>
  ): ClassRecord[] {
    const existing = this.listClasses();
    const bySource = new Map(
      existing.filter((c) => c.sourceKey).map((c) => [c.sourceKey!, c])
    );
    let colorIndex = existing.length;
    const insert = this.db.prepare(
      "INSERT INTO classes (id, name, color, source_key, code, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    );
    const update = this.db.prepare(
      "UPDATE classes SET name = ?, code = ? WHERE id = ?"
    );

    const tx = this.db.transaction(
      (items: Array<{ sourceKey: string; name: string; code?: string }>) => {
        for (const course of items) {
          const sourceKey = course.sourceKey.trim();
          const name = course.name.trim();
          if (!sourceKey || !name) continue;
          const code = course.code?.trim() || null;
          const found = bySource.get(sourceKey);
          if (found) {
            update.run(name, code, found.id);
            continue;
          }
          const color = DEFAULT_CLASS_COLORS[colorIndex % DEFAULT_CLASS_COLORS.length];
          colorIndex += 1;
          const createdAt = new Date().toISOString();
          const id = randomUUID();
          insert.run(id, name, color, sourceKey, code, createdAt);
          bySource.set(sourceKey, {
            id,
            name,
            color,
            sourceKey,
            code: code ?? undefined,
            createdAt,
          });
        }
      }
    );
    tx(courses);
    return this.listClasses();
  }

  ensureClasses(names: string[]): ClassRecord[] {
    return this.ensureClassesFromCourses(
      names
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => ({ sourceKey: `name:${name.toLowerCase()}`, name }))
    );
  }

  listAssignmentMeta(): AssignmentMeta[] {
    const rows = this.db
      .prepare("SELECT * FROM assignment_meta")
      .all() as MetaRow[];
    return rows.map((row) => ({
      key: row.key,
      archived: row.archived === 1,
    }));
  }

  setAssignmentArchived(key: string, archived: boolean): AssignmentMeta {
    this.db
      .prepare(
        `INSERT INTO assignment_meta (key, archived)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET archived = excluded.archived`
      )
      .run(key, archived ? 1 : 0);
    return { key, archived };
  }

  getSyncState(connectorId: string): ConnectorSyncState | undefined {
    const row = this.db
      .prepare("SELECT * FROM sync_state WHERE connector_id = ?")
      .get(connectorId) as SyncStateRow | undefined;
    if (!row) return undefined;
    return rowToSyncState(row);
  }

  listSyncStates(): ConnectorSyncState[] {
    const rows = this.db
      .prepare("SELECT * FROM sync_state")
      .all() as SyncStateRow[];
    return rows.map(rowToSyncState);
  }

  setSyncState(
    connectorId: string,
    patch: { lastSyncedAt?: string | null; lastError?: string | null },
  ): ConnectorSyncState {
    const current = this.getSyncState(connectorId);
    const lastSyncedAt =
      patch.lastSyncedAt !== undefined
        ? patch.lastSyncedAt
        : current?.lastSyncedAt ?? null;
    const lastError =
      patch.lastError !== undefined ? patch.lastError : current?.lastError ?? null;
    this.db
      .prepare(
        `INSERT INTO sync_state (connector_id, last_synced_at, last_error)
         VALUES (?, ?, ?)
         ON CONFLICT(connector_id) DO UPDATE SET
           last_synced_at = excluded.last_synced_at,
           last_error = excluded.last_error`,
      )
      .run(connectorId, lastSyncedAt, lastError);
    return {
      connectorId,
      lastSyncedAt: lastSyncedAt ?? undefined,
      lastError: lastError ?? undefined,
    };
  }

  close(): void {
    this.db.close();
  }
}

interface ConnectorRow {
  id: string;
  type_id: string;
  name: string;
  credentials: string;
  connected: number;
  account_name: string | null;
  last_error: string | null;
  created_at: string;
}

interface CaptureRow {
  id: number;
  assignment_id: string;
  connector_id: string;
  result: string;
  captured_at: string;
}

interface ClassRow {
  id: string;
  name: string;
  color: string;
  source_key: string | null;
  code: string | null;
  created_at: string;
}

interface MetaRow {
  key: string;
  archived: number;
}

interface SyncStateRow {
  connector_id: string;
  last_synced_at: string | null;
  last_error: string | null;
}

function rowToSavedConnector(row: ConnectorRow): SavedConnector {
  return {
    id: row.id,
    typeId: row.type_id,
    name: row.name,
    connected: row.connected === 1,
    accountName: row.account_name ?? undefined,
    lastError: row.last_error ?? undefined,
    createdAt: row.created_at,
  };
}

function rowToClass(row: ClassRow): ClassRecord {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    sourceKey: row.source_key ?? undefined,
    code: row.code ?? undefined,
    createdAt: row.created_at,
  };
}

function rowToSyncState(row: SyncStateRow): ConnectorSyncState {
  return {
    connectorId: row.connector_id,
    lastSyncedAt: row.last_synced_at ?? undefined,
    lastError: row.last_error ?? undefined,
  };
}

function normalizeColor(raw: string): string {
  const value = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const [, r, g, b] = value;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  throw new Error(`Invalid color "${raw}". Use a hex value like #2563eb.`);
}

function safeParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function emptyCapture(assignmentId: string, connectorId: string): CaptureResult {
  return {
    path: "",
    metadata: {
      assignmentId,
      connectorId,
      capturedAt: new Date(0).toISOString(),
      method: "manual",
    },
    files: [],
    screenshots: [],
    summary: "(unreadable capture record)",
  };
}
