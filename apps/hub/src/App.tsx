import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import type {
  Assignment,
  AvailableConnector,
  ClassRecord,
  SavedConnector,
} from "./types";
import { Titlebar } from "./components/Titlebar";
import { Rail, type RailView } from "./components/Rail";
import { AssignmentList, assignmentKey } from "./components/AssignmentList";
import { AssignmentDetail } from "./components/AssignmentDetail";
import { Settings } from "./components/Settings";
import { Button, EmptyState } from "./components/ui";

/** Sort key: earliest due first; assignments without a due date sink to the end. */
function dueSortValue(a: Assignment): number {
  if (!a.dueAt) return Number.POSITIVE_INFINITY;
  const t = new Date(a.dueAt).getTime();
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

export default function App() {
  const [connectors, setConnectors] = useState<SavedConnector[]>([]);
  const [available, setAvailable] = useState<AvailableConnector[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [archivedKeys, setArchivedKeys] = useState<Set<string>>(new Set());
  const [bootstrapped, setBootstrapped] = useState(false);

  const [view, setView] = useState<RailView>("assignments");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | undefined>();

  const refreshConnectors = useCallback(async () => {
    const [saved, avail] = await Promise.all([
      api.connectors.list(),
      api.connectors.available(),
    ]);
    setConnectors(saved);
    setAvailable(avail);
    return saved;
  }, []);

  const refreshMeta = useCallback(async () => {
    const [classList, meta] = await Promise.all([
      api.classes.list(),
      api.assignments.listMeta(),
    ]);
    setClasses(classList);
    setArchivedKeys(new Set(meta.filter((m) => m.archived).map((m) => m.key)));
    return classList;
  }, []);

  const syncClasses = useCallback(async () => {
    try {
      const synced = await api.classes.syncFromConnectors();
      setClasses(synced);
      return synced;
    } catch {
      return refreshMeta();
    }
  }, [refreshMeta]);

  /** Live sync with offline SQLite fallback. */
  const loadAssignments = useCallback(async (saved: SavedConnector[]) => {
    const connected = saved.filter((c) => c.connected);
    if (connected.length === 0) {
      setAssignments([]);
      setAssignmentsError(null);
      setFromCache(false);
      setLastSyncedAt(undefined);
      return;
    }

    setAssignmentsLoading(true);
    setAssignmentsError(null);
    try {
      // Show cache immediately so the UI is useful while a live sync runs.
      try {
        const cached = await api.assignments.listCached();
        const scoped = cached
          .filter((a) => connected.some((c) => c.id === a.connectorId))
          .sort((a, b) => dueSortValue(a) - dueSortValue(b));
        if (scoped.length > 0) {
          setAssignments(scoped);
          setFromCache(true);
        }
      } catch {
        // Ignore cache warm failures.
      }

      const result = await api.assignments.sync(connected.map((c) => c.id));
      const merged = [...result.assignments].sort(
        (a, b) => dueSortValue(a) - dueSortValue(b),
      );
      setAssignments(merged);
      setFromCache(result.fromCache);
      setLastSyncedAt(result.lastSyncedAt);

      try {
        const synced = await api.classes.syncFromConnectors();
        setClasses(synced);
      } catch {
        // Classes already have an offline fallback path.
      }

      if (result.errors.length > 0) {
        const prefix = result.fromCache
          ? "Showing offline cache. Sync issues:\n"
          : "Some sources failed to sync:\n";
        setAssignmentsError(prefix + result.errors.join("\n"));
      } else {
        setAssignmentsError(null);
      }
    } catch (e) {
      try {
        const cached = await api.assignments.listCached();
        const scoped = cached
          .filter((a) => connected.some((c) => c.id === a.connectorId))
          .sort((a, b) => dueSortValue(a) - dueSortValue(b));
        setAssignments(scoped);
        setFromCache(scoped.length > 0);
        setAssignmentsError(
          scoped.length > 0
            ? `Offline — showing cached assignments.\n${e instanceof Error ? e.message : String(e)}`
            : e instanceof Error
              ? e.message
              : String(e),
        );
      } catch {
        setAssignmentsError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setAssignmentsLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const saved = await refreshConnectors();
      await refreshMeta();
      if (saved.some((c) => c.connected)) {
        await loadAssignments(saved);
      } else {
        setView("settings");
      }
      setBootstrapped(true);
    })();
  }, [refreshConnectors, refreshMeta, loadAssignments]);

  const visibleAssignments = useMemo(
    () => assignments.filter((a) => !archivedKeys.has(assignmentKey(a))),
    [assignments, archivedKeys],
  );

  const archivedAssignments = useMemo(
    () => assignments.filter((a) => archivedKeys.has(assignmentKey(a))),
    [assignments, archivedKeys],
  );

  const listForView = view === "archive" ? archivedAssignments : visibleAssignments;

  const selected = useMemo(() => {
    if (!selectedKey) return null;
    return listForView.find((a) => assignmentKey(a) === selectedKey) ?? null;
  }, [listForView, selectedKey]);

  const connectorNames = useMemo(
    () => connectors.filter((c) => c.connected).map((c) => c.name),
    [connectors],
  );

  const titleSubtitle = useMemo(() => {
    if (view === "settings") return "Settings";
    if (view === "archive") return "Archive";
    if (fromCache) return "Offline";
    return connectorNames[0];
  }, [view, fromCache, connectorNames]);

  const handleRefresh = useCallback(() => {
    void loadAssignments(connectors);
  }, [loadAssignments, connectors]);

  const handleSettingsChanged = useCallback(async () => {
    const saved = await refreshConnectors();
    await loadAssignments(saved);
    await syncClasses();
    setSelectedKey((prev) =>
      prev && saved.some((c) => c.connected && prev.startsWith(`${c.id}:`)) ? prev : null,
    );
  }, [refreshConnectors, loadAssignments, syncClasses]);

  const handleClassesChanged = useCallback(async () => {
    await refreshMeta();
  }, [refreshMeta]);

  const handleArchive = useCallback(async (a: Assignment) => {
    const key = assignmentKey(a);
    await api.assignments.setArchived(key, true);
    setArchivedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setSelectedKey((prev) => (prev === key ? null : prev));
  }, []);

  const handleUnarchive = useCallback(async (a: Assignment) => {
    const key = assignmentKey(a);
    await api.assignments.setArchived(key, false);
    setArchivedKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }, []);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-paper text-ink surface-grain">
      <Titlebar subtitle={titleSubtitle} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Rail
          view={view}
          archiveCount={archivedAssignments.length}
          onOpenAssignments={() => {
            setView("assignments");
            setSelectedKey(null);
          }}
          onOpenArchive={() => {
            setView("archive");
            setSelectedKey(null);
          }}
          onOpenSettings={() => setView("settings")}
        />

        {view === "settings" ? (
          <main className="flex-1 bg-paper surface-grain">
            <Settings
              connectors={connectors}
              available={available}
              classes={classes}
              onChanged={handleSettingsChanged}
              onClassesChanged={handleClassesChanged}
            />
          </main>
        ) : !bootstrapped ? (
          <main className="flex-1" />
        ) : connectorNames.length === 0 ? (
          <main className="flex-1">
            <EmptyState
              title="No connected sources"
              hint="Add and connect a source to start pulling in assignments."
              action={<Button onClick={() => setView("settings")}>Open settings</Button>}
            />
          </main>
        ) : (
          <>
            <AssignmentList
              title={view === "archive" ? "Archive" : "Assignments"}
              mode={view === "archive" ? "archive" : "active"}
              connectorNames={connectorNames}
              assignments={listForView}
              classes={classes}
              selectedKey={selectedKey}
              loading={assignmentsLoading}
              error={view === "assignments" ? assignmentsError : null}
              fromCache={fromCache}
              lastSyncedAt={lastSyncedAt}
              onSelect={(a) => setSelectedKey(assignmentKey(a))}
              onRefresh={view === "assignments" ? handleRefresh : undefined}
              onArchive={view === "assignments" ? handleArchive : undefined}
              onUnarchive={view === "archive" ? handleUnarchive : undefined}
            />
            <main className="flex-1 bg-paper surface-grain">
              {selected ? (
                <AssignmentDetail
                  key={selectedKey ?? undefined}
                  connectorId={selected.connectorId}
                  assignmentId={selected.id}
                  assignment={selected}
                />
              ) : (
                <EmptyState
                  title={view === "archive" ? "Select an archived assignment" : "Select an assignment"}
                  hint={
                    view === "archive"
                      ? "Choose an item to review it, or restore it back to your active list."
                      : "Choose an assignment from the list to see instructions, submissions, and captures."
                  }
                />
              )}
            </main>
          </>
        )}
      </div>
    </div>
  );
}
