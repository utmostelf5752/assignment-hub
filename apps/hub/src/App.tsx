import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import type {
  Assignment,
  AvailableConnector,
  ClassRecord,
  SavedConnector,
} from "./types";
import { Rail } from "./components/Rail";
import { AssignmentList, assignmentKey } from "./components/AssignmentList";
import { AssignmentDetail } from "./components/AssignmentDetail";
import { Settings } from "./components/Settings";
import { Button, EmptyState } from "./components/ui";

type View = "assignments" | "settings";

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

  const [view, setView] = useState<View>("assignments");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);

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
      // Fall back to whatever is already stored if sync fails (e.g. offline).
      return refreshMeta();
    }
  }, [refreshMeta]);

  /** Load and merge assignments from every connected connector. */
  const loadAssignments = useCallback(async (saved: SavedConnector[]) => {
    const connected = saved.filter((c) => c.connected);
    if (connected.length === 0) {
      setAssignments([]);
      setAssignmentsError(null);
      return;
    }
    setAssignmentsLoading(true);
    setAssignmentsError(null);
    try {
      const results = await Promise.allSettled(
        connected.map((c) => api.assignments.list(c.id)),
      );
      const merged: Assignment[] = [];
      const errors: string[] = [];
      results.forEach((r, i) => {
        if (r.status === "fulfilled") {
          merged.push(...r.value);
        } else {
          const name = connected[i].name;
          errors.push(`${name}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`);
        }
      });
      merged.sort((a, b) => dueSortValue(a) - dueSortValue(b));
      setAssignments(merged);

      // Pull courses from Canvas (and other connectors) so Settings/colors stay current.
      try {
        const synced = await api.classes.syncFromConnectors();
        setClasses(synced);
      } catch {
        // Ignore sync failures here; assignment list still succeeded.
      }

      // Only surface an error if nothing loaded at all; partial failures stay quiet.
      setAssignmentsError(merged.length === 0 && errors.length > 0 ? errors.join("\n") : null);
    } finally {
      setAssignmentsLoading(false);
    }
  }, []);

  // Initial bootstrap.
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

  const selected = useMemo(() => {
    if (!selectedKey) return null;
    return visibleAssignments.find((a) => assignmentKey(a) === selectedKey) ?? null;
  }, [visibleAssignments, selectedKey]);

  const connectorNames = useMemo(
    () => connectors.filter((c) => c.connected).map((c) => c.name),
    [connectors],
  );

  const handleRefresh = useCallback(() => {
    void loadAssignments(connectors);
  }, [loadAssignments, connectors]);

  const handleSettingsChanged = useCallback(async () => {
    const saved = await refreshConnectors();
    await loadAssignments(saved);
    await syncClasses();
    // Drop the selection if its assignment's connector is gone.
    setSelectedKey((prev) =>
      prev && saved.some((c) => c.connected && prev.startsWith(`${c.id}:`)) ? prev : null,
    );
  }, [refreshConnectors, loadAssignments, syncClasses]);

  const handleClassesChanged = useCallback(async () => {
    await refreshMeta();
  }, [refreshMeta]);

  const handleArchive = useCallback(
    async (a: Assignment) => {
      const key = assignmentKey(a);
      await api.assignments.setArchived(key, true);
      setArchivedKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      setSelectedKey((prev) => (prev === key ? null : prev));
    },
    [],
  );

  return (
    <div className="flex h-full w-full overflow-hidden bg-paper text-ink">
      <Rail
        view={view}
        onOpenAssignments={() => setView("assignments")}
        onOpenSettings={() => setView("settings")}
      />

      {view === "settings" ? (
        <main className="flex-1 bg-paper">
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
            connectorNames={connectorNames}
            assignments={visibleAssignments}
            classes={classes}
            selectedKey={selectedKey}
            loading={assignmentsLoading}
            error={assignmentsError}
            onSelect={(a) => setSelectedKey(assignmentKey(a))}
            onRefresh={handleRefresh}
            onArchive={handleArchive}
          />
          <main className="flex-1 bg-paper">
            {selected ? (
              <AssignmentDetail
                key={selectedKey ?? undefined}
                connectorId={selected.connectorId}
                assignmentId={selected.id}
                assignment={selected}
              />
            ) : (
              <EmptyState
                title="Select an assignment"
                hint="Choose an assignment from the list to see instructions, submissions, and captures."
              />
            )}
          </main>
        </>
      )}
    </div>
  );
}
