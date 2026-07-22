import { useEffect, useState } from "react";
import { api } from "../api";
import type { AvailableConnector, ClassRecord, SavedConnector } from "../types";
import { Badge, Button, EmptyState, ErrorBanner } from "./ui";

interface CredRow {
  key: string;
  value: string;
}

const inputClass =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-ink/40 focus:outline-none focus:ring-1 focus:ring-ink/20";

function ClassesSection({
  classes,
  hasConnectedSource,
  onChanged,
}: {
  classes: ClassRecord[];
  hasConnectedSource: boolean;
  onChanged: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncFromLms = async () => {
    if (!hasConnectedSource) return;
    setSyncing(true);
    setError(null);
    try {
      await api.classes.syncFromConnectors();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  };

  // Auto-detect courses from Canvas (and other connectors) when Settings opens.
  useEffect(() => {
    if (!hasConnectedSource) return;
    void syncFromLms();
    // Only on mount / when a source becomes connected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasConnectedSource]);

  const updateColor = async (c: ClassRecord, nextColor: string) => {
    setBusyId(c.id);
    setError(null);
    try {
      await api.classes.upsert({
        id: c.id,
        name: c.name,
        color: nextColor,
        sourceKey: c.sourceKey,
        code: c.code,
      });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await api.classes.remove(id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mt-8">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-faint">
            Classes
          </h2>
          <p className="mt-1 text-sm text-ink-faint">
            Detected from your connected LMS. Pick a color for each class — it
            becomes the border on matching assignment cards.
          </p>
        </div>
        <Button
          variant="subtle"
          onClick={() => void syncFromLms()}
          disabled={!hasConnectedSource || syncing}
        >
          {syncing ? "Syncing…" : "Sync from LMS"}
        </Button>
      </div>

      {error && (
        <div className="mb-3">
          <ErrorBanner message={error} />
        </div>
      )}

      {classes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line py-8">
          <EmptyState
            title={hasConnectedSource ? "No classes detected yet" : "No connected LMS"}
            hint={
              hasConnectedSource
                ? "Click “Sync from LMS” to pull courses from Canvas."
                : "Connect Canvas below, then sync to load your classes."
            }
          />
        </div>
      ) : (
        <ul className="space-y-2.5">
          {classes.map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-card"
              style={{ borderLeftWidth: 4, borderLeftColor: c.color }}
            >
              <label className="relative shrink-0 cursor-pointer" title="Pick color">
                <span
                  className="block h-8 w-8 rounded-lg border border-line shadow-sm"
                  style={{ backgroundColor: c.color }}
                />
                <input
                  type="color"
                  value={c.color}
                  disabled={busyId === c.id}
                  onChange={(e) => void updateColor(c, e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{c.name}</p>
                <p className="mt-0.5 truncate font-mono text-[11.5px] text-ink-faint">
                  {[c.code, c.sourceKey?.startsWith("canvas:") ? "Canvas" : null]
                    .filter(Boolean)
                    .join(" · ") || "Class"}
                </p>
              </div>
              <Button
                variant="ghost"
                onClick={() => void remove(c.id)}
                disabled={busyId === c.id}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AddConnectorForm({
  available,
  existingTypeIds,
  onAdded,
}: {
  available: AvailableConnector[];
  existingTypeIds: Set<string>;
  onAdded: () => void;
}) {
  const selectable = available.filter((a) => !existingTypeIds.has(a.typeId));
  const [typeId, setTypeId] = useState<string>(selectable[0]?.typeId ?? "");
  const [name, setName] = useState("");
  const [rows, setRows] = useState<CredRow[]>([{ key: "username", value: "" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectable.some((s) => s.typeId === typeId)) {
      setTypeId(selectable[0]?.typeId ?? "");
    }
  }, [selectable, typeId]);

  const updateRow = (i: number, patch: Partial<CredRow>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows((prev) => [...prev, { key: "", value: "" }]);
  const removeRow = (i: number) =>
    setRows((prev) => prev.filter((_, idx) => idx !== i));

  const submit = async () => {
    if (!typeId) return;
    setBusy(true);
    setError(null);
    try {
      const credentials: Record<string, unknown> = {};
      for (const r of rows) {
        if (r.key.trim()) credentials[r.key.trim()] = r.value;
      }
      await api.connectors.add({ typeId, name: name.trim() || undefined, credentials });
      setName("");
      setRows([{ key: "username", value: "" }]);
      onAdded();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (selectable.length === 0) {
    return (
      <div className="rounded-xl border border-line bg-surface p-5 text-sm text-ink-soft">
        All discovered connectors are already configured.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
      <h3 className="font-serif text-base font-semibold text-ink">Add a connector</h3>

      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} />
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block font-mono text-[11px] font-medium uppercase tracking-wider text-ink-faint">
            Connector type
          </span>
          <select
            value={typeId}
            onChange={(e) => setTypeId(e.target.value)}
            className={inputClass}
          >
            {selectable.map((a) => (
              <option key={a.typeId} value={a.typeId}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[11px] font-medium uppercase tracking-wider text-ink-faint">
            Display name (optional)
          </span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. My course account"
            className={inputClass}
          />
        </label>
      </div>

      <div className="mt-4">
        <span className="mb-1.5 block font-mono text-[11px] font-medium uppercase tracking-wider text-ink-faint">
          Credentials
        </span>
        <div className="space-y-2">
          {rows.map((row, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={row.key}
                onChange={(e) => updateRow(i, { key: e.target.value })}
                placeholder="key"
                className={`${inputClass} flex-1`}
              />
              <input
                value={row.value}
                onChange={(e) => updateRow(i, { value: e.target.value })}
                placeholder="value"
                type={/pass|secret|token|key/i.test(row.key) ? "password" : "text"}
                className={`${inputClass} flex-1`}
              />
              <button
                onClick={() => removeRow(i)}
                className="shrink-0 rounded-lg border border-line px-2.5 text-ink-faint hover:bg-raised hover:text-ink"
                title="Remove field"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          onClick={addRow}
          className="mt-2 font-mono text-[11px] font-medium text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
        >
          + Add field
        </button>
      </div>

      <div className="mt-5 flex justify-end">
        <Button onClick={submit} disabled={busy || !typeId}>
          {busy ? "Connecting…" : "Add connector"}
        </Button>
      </div>
    </div>
  );
}

export function Settings({
  connectors,
  available,
  classes,
  onChanged,
  onClassesChanged,
}: {
  connectors: SavedConnector[];
  available: AvailableConnector[];
  classes: ClassRecord[];
  onChanged: () => void;
  onClassesChanged: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [encryptionOn, setEncryptionOn] = useState<boolean | null>(null);
  const existingTypeIds = new Set(connectors.map((c) => c.typeId));

  useEffect(() => {
    void api.security
      .encryptionAvailable()
      .then(setEncryptionOn)
      .catch(() => setEncryptionOn(false));
  }, []);

  const remove = async (id: string) => {
    setBusyId(id);
    try {
      await api.connectors.remove(id);
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  const reauth = async (id: string) => {
    setBusyId(id);
    try {
      await api.connectors.reauthenticate(id);
      onChanged();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-11 pb-16 pt-6">
        <h1 className="font-serif text-[28px] font-semibold tracking-tight text-ink">Settings</h1>
        <p className="mt-1 text-sm text-ink-faint">
          Manage connectors and class colors for assignment cards.
        </p>

        <section className="mt-6 rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
          <div className="flex items-start gap-3">
            <span
              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                encryptionOn ? "bg-emerald-600" : "bg-amber-600"
              }`}
            />
            <div>
              <p className="text-sm font-semibold text-ink">Credential security</p>
              <p className="mt-0.5 text-sm text-ink-faint">
                {encryptionOn === null
                  ? "Checking OS secret store…"
                  : encryptionOn
                    ? "Connector tokens are encrypted at rest with the macOS Keychain (Electron safeStorage)."
                    : "OS encryption is unavailable in this environment. Credentials are stored locally; enable Keychain access on macOS for stronger protection."}
              </p>
            </div>
          </div>
        </section>

        <ClassesSection
          classes={classes}
          hasConnectedSource={connectors.some((c) => c.connected)}
          onChanged={onClassesChanged}
        />

        <section className="mt-8">
          <h2 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-faint">
            Configured connectors
          </h2>
          {connectors.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line py-8">
              <EmptyState
                title="No connectors configured"
                hint="Add one below to start pulling assignments."
              />
            </div>
          ) : (
            <ul className="space-y-2.5">
              {connectors.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3 shadow-card"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink">{c.name}</span>
                      {c.connected ? (
                        <Badge className="bg-raised text-ink-soft ring-line">connected</Badge>
                      ) : (
                        <Badge className="bg-ink text-ink-inverse ring-ink">disconnected</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11.5px] text-ink-faint">
                      {c.connected
                        ? c.accountName ?? "Connected"
                        : c.lastError ?? "Not connected"}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="subtle" onClick={() => reauth(c.id)} disabled={busyId === c.id}>
                      Reconnect
                    </Button>
                    <Button variant="ghost" onClick={() => remove(c.id)} disabled={busyId === c.id}>
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-8">
          <AddConnectorForm
            available={available}
            existingTypeIds={existingTypeIds}
            onAdded={onChanged}
          />
          <p className="mt-3 font-mono text-[11px] text-ink-faint">
            {available.length} connector type{available.length === 1 ? "" : "s"} discovered in the workspace.
          </p>
        </section>
      </div>
    </div>
  );
}
