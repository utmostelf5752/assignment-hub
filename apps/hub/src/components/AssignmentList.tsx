import { useMemo, useState } from "react";
import type { Assignment, ClassRecord } from "../types";
import { dueRelative, dueToneClass, formatDate } from "../lib/format";
import { EmptyState, ErrorBanner, Spinner, Tag } from "./ui";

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
    <section className="flex h-full w-[384px] shrink-0 flex-col border-r border-line bg-paper">
      <header className="px-5 pb-3 pt-4">
        <div className="flex items-center justify-between gap-3">
          {connectorNames.length > 0 ? (
            <span className="inline-flex max-w-[220px] items-center gap-2 truncate rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-ink-soft shadow-card">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${fromCache ? "bg-amber-600" : "bg-ink"}`}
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
              className="rounded-lg p-1.5 text-ink-faint transition-colors hover:bg-raised hover:text-ink disabled:opacity-50"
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

        <div className="mt-3 flex items-end justify-between">
          <h1 className="font-serif text-[22px] font-semibold tracking-tight text-ink">
            {title}
          </h1>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-ink-faint shadow-card transition-shadow focus-within:border-ink/25 focus-within:shadow-pop">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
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
              className={`font-mono text-[10.5px] ${fromCache ? "text-amber-700" : "text-ink-faint"}`}
              title={lastSyncedAt}
            >
              {formatSyncLabel(lastSyncedAt, fromCache)}
            </p>
          )}
        </div>
      </header>

      <div className="scroll-slim flex-1 overflow-y-auto px-3 pb-4">
        {error && (
          <div className="p-2">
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

        <ul className="space-y-1.5">
          {filtered.map((a) => {
            const active = assignmentKey(a) === selectedKey;
            const classRecord = findClass(classes, a);
            const borderColor = classRecord?.color;
            const classLabel = a.className || classRecord?.code || classRecord?.name;
            return (
              <li key={assignmentKey(a)}>
                <div
                  style={
                    borderColor
                      ? { borderColor, borderWidth: 1.5 }
                      : undefined
                  }
                  className={`group relative rounded-xl border transition-all duration-150 ${
                    active
                      ? "bg-surface shadow-card"
                      : borderColor
                        ? "bg-transparent hover:bg-surface/80"
                        : "border-transparent hover:border-line hover:bg-surface/80"
                  } ${active && !borderColor ? "border-ink/20" : ""}`}
                >
                  {active && !borderColor && (
                    <span className="absolute inset-y-3 left-0 w-[3px] rounded-full bg-ink" />
                  )}
                  <button
                    onClick={() => onSelect(a)}
                    className="w-full px-4 py-3 pr-10 text-left"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-serif text-[15px] font-semibold leading-snug text-ink">
                        {a.title}
                      </h2>
                      {a.requiresExternalCapture && (
                        <span className="mt-0.5 shrink-0 text-ink" title="Requires external capture">
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M13 3 4 14h6l-1 7 9-11h-6l1-7Z" />
                          </svg>
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <DueLabel dueAt={a.dueAt} />
                      <span className="font-mono text-[11px] text-ink-faint">{formatDate(a.dueAt)}</span>
                    </div>
                    {(classLabel || a.submissionTypes.length > 0) && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {classLabel && (
                          <Tag
                            style={
                              borderColor
                                ? {
                                    borderColor,
                                    color: borderColor,
                                    backgroundColor: `${borderColor}14`,
                                  }
                                : undefined
                            }
                          >
                            {classLabel}
                          </Tag>
                        )}
                        {a.submissionTypes.map((t) => (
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
                      className="absolute right-2 top-2 rounded-md p-1.5 text-ink-faint opacity-0 transition-opacity hover:bg-raised hover:text-ink group-hover:opacity-100 focus:opacity-100"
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
                      className="absolute right-2 top-2 rounded-md p-1.5 text-ink-faint opacity-0 transition-opacity hover:bg-raised hover:text-ink group-hover:opacity-100 focus:opacity-100"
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
