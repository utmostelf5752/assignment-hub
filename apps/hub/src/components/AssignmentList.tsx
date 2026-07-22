import { useMemo, useState } from "react";
import type { Assignment, ClassRecord } from "../types";
import { dueRelative, dueToneClass, formatDate } from "../lib/format";
import { EmptyState, ErrorBanner, Spinner, StatusDot, Tag } from "./ui";

/** Key that uniquely identifies an assignment across connectors. */
export function assignmentKey(a: Pick<Assignment, "connectorId" | "id">): string {
  return `${a.connectorId}:${a.id}`;
}

function DueLabel({ dueAt }: { dueAt?: string }) {
  const due = dueRelative(dueAt);
  const tone = dueToneClass(due.tone);
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${tone.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {due.label}
    </span>
  );
}

function findClass(
  classes: ClassRecord[],
  assignment: Assignment,
): ClassRecord | undefined {
  if (assignment.classId) {
    const sourceKey = `${assignment.connectorId}:${assignment.classId}`;
    const bySource = classes.find((c) => c.sourceKey === sourceKey);
    if (bySource) return bySource;
  }
  if (!assignment.className) return undefined;
  const needle = assignment.className.trim().toLowerCase();
  return classes.find(
    (c) =>
      c.name.toLowerCase() === needle ||
      c.code?.toLowerCase() === needle,
  );
}

function formatSyncLabel(lastSyncedAt?: string, fromCache?: boolean): string {
  if (fromCache && lastSyncedAt) {
    return `Offline · cached ${formatRelativeSync(lastSyncedAt)}`;
  }
  if (fromCache) return "Offline · showing cache";
  if (lastSyncedAt) return `Synced ${formatRelativeSync(lastSyncedAt)}`;
  return "Not synced yet";
}

function formatRelativeSync(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "earlier";
  const diff = Date.now() - t;
  const mins = Math.round(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function AssignmentList({
  title = "Assignments",
  mode = "active",
  connectorNames,
  assignments,
  classes,
  selectedKey,
  loading,
  error,
  fromCache,
  lastSyncedAt,
  onSelect,
  onRefresh,
  onArchive,
  onUnarchive,
}: {
  title?: string;
  mode?: "active" | "archive";
  connectorNames: string[];
  assignments: Assignment[];
  classes: ClassRecord[];
  selectedKey: string | null;
  loading: boolean;
  error: string | null;
  fromCache?: boolean;
  lastSyncedAt?: string;
  onSelect: (a: Assignment) => void;
  onRefresh?: () => void;
  onArchive?: (a: Assignment) => void;
  onUnarchive?: (a: Assignment) => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return assignments;
    return assignments.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (a.className?.toLowerCase().includes(q) ?? false),
    );
  }, [assignments, query]);

  const overdue = assignments.filter((a) => dueRelative(a.dueAt).overdue).length;
  const dueSoon = assignments.filter((a) => dueRelative(a.dueAt).tone === "soon").length;

  return (
    <section className="surface-grain flex h-full w-[360px] shrink-0 flex-col border-r border-line bg-card">
      <header className="px-4 pb-3 pt-4">
        <div className="flex items-center justify-between gap-3">
          {connectorNames.length > 0 ? (
            <span className="inline-flex max-w-[220px] items-center gap-2 truncate rounded-lg border border-line/80 bg-background/70 px-2 py-1 text-[11px] text-ink-soft">
              <StatusDot
                tone={fromCache ? "warning" : "success"}
                pulse={Boolean(fromCache) || loading}
                title={fromCache ? "Offline cache" : "Live"}
              />
              <span className="truncate">{connectorNames.join(" · ")}</span>
            </span>
          ) : (
            <span />
          )}
          {mode === "active" && onRefresh && (
            <button
              onClick={onRefresh}
              disabled={loading}
              className="rounded-lg p-1.5 text-ink-faint transition-colors duration-150 hover:bg-accent hover:text-ink disabled:opacity-[0.64]"
              title="Sync now"
            >
              {loading ? (
                <Spinner className="h-4 w-4" />
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M20 9a8 8 0 0 0-14.9-2M4 15a8 8 0 0 0 14.9 2" />
                </svg>
              )}
            </button>
          )}
        </div>

        <h1 className="mt-3 text-[22px] font-semibold tracking-tight text-ink">
          {title}
        </h1>

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-input bg-background px-3 py-2 text-ink-faint shadow-xs transition-shadow duration-150 focus-within:border-ring/50 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ring)_18%,transparent)]">
          <svg className="h-4 w-4 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mode === "archive" ? "Search archive" : "Search assignments"}
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-faint focus:outline-none"
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <p className="font-mono text-[11px] text-ink-faint">
            {assignments.length} total
            {mode === "active" && overdue > 0 && ` · ${overdue} overdue`}
            {mode === "active" && dueSoon > 0 && ` · ${dueSoon} due soon`}
          </p>
          {mode === "active" && (
            <p
              className={`font-mono text-[10.5px] ${fromCache ? "text-warning-foreground" : "text-ink-faint"}`}
              title={lastSyncedAt}
            >
              {formatSyncLabel(lastSyncedAt, fromCache)}
            </p>
          )}
        </div>
      </header>

      <div className="scroll-slim flex-1 overflow-y-auto px-2.5 pb-4">
        {error && (
          <div className="p-1.5">
            <ErrorBanner message={error} />
          </div>
        )}

        {!error && assignments.length === 0 && !loading && (
          <EmptyState
            title={mode === "archive" ? "Archive is empty" : "No assignments"}
            hint={
              mode === "archive"
                ? "Archived assignments appear here. Restore them anytime."
                : "Connected sources returned no assignments yet."
            }
          />
        )}

        {!error && assignments.length > 0 && filtered.length === 0 && (
          <p className="px-2 py-6 text-center text-sm text-ink-faint">
            No assignments match “{query}”.
          </p>
        )}

        <ul className="space-y-1">
          {filtered.map((a, index) => {
            const active = assignmentKey(a) === selectedKey;
            const classRecord = findClass(classes, a);
            const borderColor = classRecord?.color;
            const classLabel = a.className || classRecord?.code || classRecord?.name;
            return (
              <li
                key={assignmentKey(a)}
                className="anim-fade-in"
                style={{ animationDelay: `${Math.min(index, 12) * 18}ms` }}
              >
                <div
                  style={
                    borderColor
                      ? {
                          boxShadow: active
                            ? `inset 3px 0 0 ${borderColor}`
                            : `inset 2px 0 0 ${borderColor}`,
                        }
                      : undefined
                  }
                  className={`group relative rounded-xl border transition-all duration-150 ease-soft ${
                    active
                      ? "border-primary/20 bg-primary/8 shadow-xs"
                      : "border-transparent hover:border-line hover:bg-accent/70"
                  }`}
                >
                  <button
                    onClick={() => onSelect(a)}
                    className="w-full px-3.5 py-2.5 pr-10 text-left"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-[14px] font-semibold leading-snug tracking-tight text-ink">
                        {a.title}
                      </h2>
                      {a.requiresExternalCapture && (
                        <span className="mt-0.5 shrink-0 text-primary" title="Requires external capture">
                          <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M13 3 4 14h6l-1 7 9-11h-6l1-7Z" />
                          </svg>
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <DueLabel dueAt={a.dueAt} />
                      <span className="font-mono text-[11px] text-ink-faint">{formatDate(a.dueAt)}</span>
                    </div>
                    {(classLabel || a.submissionTypes.length > 0) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {classLabel && (
                          <Tag
                            style={
                              borderColor
                                ? {
                                    borderColor: `${borderColor}55`,
                                    color: borderColor,
                                    backgroundColor: `${borderColor}12`,
                                  }
                                : undefined
                            }
                          >
                            {classLabel}
                          </Tag>
                        )}
                        {a.submissionTypes.slice(0, 2).map((t) => (
                          <Tag key={t}>{t}</Tag>
                        ))}
                      </div>
                    )}
                  </button>
                  {mode === "active" && onArchive && (
                    <button
                      type="button"
                      title="Archive"
                      onClick={() => onArchive(a)}
                      className="absolute right-1.5 top-1.5 rounded-md p-1.5 text-ink-faint opacity-0 transition-all duration-150 hover:bg-background hover:text-ink group-hover:opacity-100 focus:opacity-100"
                    >
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h18M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
                      </svg>
                    </button>
                  )}
                  {mode === "archive" && onUnarchive && (
                    <button
                      type="button"
                      title="Restore from archive"
                      onClick={() => onUnarchive(a)}
                      className="absolute right-1.5 top-1.5 rounded-md p-1.5 text-ink-faint opacity-0 transition-all duration-150 hover:bg-background hover:text-ink group-hover:opacity-100 focus:opacity-100"
                    >
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" />
                      </svg>
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
