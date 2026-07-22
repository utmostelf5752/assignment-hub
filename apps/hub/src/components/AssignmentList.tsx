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

export function AssignmentList({
  connectorNames,
  assignments,
  classes,
  selectedKey,
  loading,
  error,
  onSelect,
  onRefresh,
  onArchive,
}: {
  connectorNames: string[];
  assignments: Assignment[];
  classes: ClassRecord[];
  selectedKey: string | null;
  loading: boolean;
  error: string | null;
  onSelect: (a: Assignment) => void;
  onRefresh: () => void;
  onArchive: (a: Assignment) => void;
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
      <header className="app-drag px-5 pb-3 pt-3">
        {/* Top row leaves space for the traffic lights on the left. */}
        <div className="flex h-8 items-center justify-end">
          {connectorNames.length > 0 && (
            <span className="app-no-drag inline-flex items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-ink-soft">
              <span className="h-1.5 w-1.5 rounded-full bg-ink" />
              {connectorNames.join(" · ")}
            </span>
          )}
        </div>

        <div className="mt-1 flex items-end justify-between">
          <h1 className="font-serif text-[22px] font-semibold tracking-tight text-ink">
            Assignments
          </h1>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="app-no-drag -mb-0.5 rounded-md p-1.5 text-ink-faint hover:bg-raised hover:text-ink disabled:opacity-50"
            title="Refresh"
          >
            {loading ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M20 9a8 8 0 0 0-14.9-2M4 15a8 8 0 0 0 14.9 2" />
              </svg>
            )}
          </button>
        </div>

        <div className="app-no-drag mt-3 flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-ink-faint focus-within:border-ink/30">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search assignments"
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-faint focus:outline-none"
          />
        </div>

        <p className="mt-2.5 font-mono text-[11px] text-ink-faint">
          {assignments.length} total
          {overdue > 0 && ` · ${overdue} overdue`}
          {dueSoon > 0 && ` · ${dueSoon} due soon`}
        </p>
      </header>

      <div className="scroll-slim flex-1 overflow-y-auto px-3 pb-4">
        {error && (
          <div className="p-2">
            <ErrorBanner message={error} />
          </div>
        )}

        {!error && assignments.length === 0 && !loading && (
          <EmptyState title="No assignments" hint="Connected sources returned no assignments yet." />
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
                  className={`group relative rounded-xl border transition-colors ${
                    active
                      ? "bg-surface"
                      : borderColor
                        ? "bg-transparent hover:bg-surface"
                        : "border-transparent hover:border-line hover:bg-surface"
                  } ${active && !borderColor ? "border-ink/25" : ""}`}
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
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
