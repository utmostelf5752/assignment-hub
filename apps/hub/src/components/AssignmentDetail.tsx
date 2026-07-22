import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import type {
  ActiveCaptureInfo,
  Assignment,
  AssignmentDetail as Detail,
  CaptureProgressEvent,
  CaptureRecord,
  Submission,
} from "../types";
import { dueRelative, dueToneClass, formatDate } from "../lib/format";
import { Button, EmptyState, ErrorBanner, Spinner, Tag } from "./ui";
import { SubmissionDetail } from "./SubmissionDetail";
import { CaptureResultViewer } from "./CaptureResultViewer";
import { CaptureConfirmDialog } from "./CaptureConfirmDialog";
import { CaptureLivePanel } from "./CaptureLivePanel";
import { CaptureReportView } from "./CaptureReportView";

export function AssignmentDetail({
  connectorId,
  assignmentId,
  assignment,
}: {
  connectorId: string;
  assignmentId: string;
  assignment?: Assignment;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [captures, setCaptures] = useState<CaptureRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submissionsError, setSubmissionsError] = useState<string | null>(null);
  const [capturesError, setCapturesError] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [globalActive, setGlobalActive] = useState<ActiveCaptureInfo | null>(null);

  const [liveStatus, setLiveStatus] = useState("");
  const [liveLog, setLiveLog] = useState<string[]>([]);
  const [liveShots, setLiveShots] = useState<string[]>([]);
  const [livePhase, setLivePhase] = useState<CaptureProgressEvent["phase"] | "idle">(
    "idle",
  );

  const [openRecord, setOpenRecord] = useState<CaptureRecord | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSubmissionsError(null);
    setCapturesError(null);
    try {
      const [detailResult, submissionsResult, capturesResult] =
        await Promise.allSettled([
          api.assignments.get(connectorId, assignmentId),
          api.submissions.list(connectorId, assignmentId),
          api.capture.history(assignmentId),
        ]);

      if (detailResult.status === "fulfilled") {
        setDetail(detailResult.value);
      } else {
        setError(
          detailResult.reason instanceof Error
            ? detailResult.reason.message
            : String(detailResult.reason),
        );
      }

      if (submissionsResult.status === "fulfilled") {
        setSubmissions(submissionsResult.value);
      } else {
        setSubmissionsError(
          submissionsResult.reason instanceof Error
            ? submissionsResult.reason.message
            : String(submissionsResult.reason),
        );
      }

      if (capturesResult.status === "fulfilled") {
        setCaptures(capturesResult.value);
      } else {
        setCapturesError(
          capturesResult.reason instanceof Error
            ? capturesResult.reason.message
            : String(capturesResult.reason),
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [connectorId, assignmentId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void api.capture.active().then(setGlobalActive).catch(() => setGlobalActive(null));
  }, [assignmentId, capturing]);

  useEffect(() => {
    const offProgress = api.capture.onProgress((event) => {
      setGlobalActive({
        assignmentId: event.assignmentId,
        connectorId: event.connectorId,
        startedAt: new Date().toISOString(),
      });
      if (event.assignmentId !== assignmentId) return;

      setCapturing(true);
      setLivePhase(event.phase);
      setLiveStatus(event.status);
      if (event.logLine) {
        setLiveLog((prev) => [...prev, event.logLine!].slice(-200));
      }
      if (event.screenshotPath) {
        setLiveShots((prev) =>
          prev.includes(event.screenshotPath!)
            ? prev
            : [...prev, event.screenshotPath!],
        );
      }
      if (event.phase === "done" || event.phase === "error") {
        setCapturing(false);
        setGlobalActive(null);
      }
    });

    const offDone = api.capture.onDone((record) => {
      setGlobalActive(null);
      if (record.assignmentId !== assignmentId) return;
      setCapturing(false);
      setLivePhase("done");
      setCaptures((prev) => [record, ...prev.filter((c) => c.id !== record.id)]);
    });

    return () => {
      offProgress();
      offDone();
    };
  }, [assignmentId]);

  const requestCapture = useCallback(() => {
    setCaptureError(null);
    setConfirmOpen(true);
  }, []);

  const runCapture = useCallback(async () => {
    setConfirmOpen(false);
    setCapturing(true);
    setCaptureError(null);
    setLiveStatus("Starting…");
    setLiveLog([]);
    setLiveShots([]);
    setLivePhase("starting");
    try {
      const record = await api.capture.run(connectorId, assignmentId);
      setCaptures((prev) => [record, ...prev.filter((c) => c.id !== record.id)]);
      setLivePhase("done");
    } catch (e) {
      setCaptureError(e instanceof Error ? e.message : String(e));
      setLivePhase("error");
    } finally {
      setCapturing(false);
      setGlobalActive(null);
    }
  }, [connectorId, assignmentId]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-ink-faint">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const effectiveDetail: Detail | null =
    detail ??
    (assignment
      ? { ...assignment, instructions: assignment.description }
      : null);

  if (error && !effectiveDetail) {
    return (
      <div className="p-6">
        <ErrorBanner message={error} />
      </div>
    );
  }

  if (!effectiveDetail) return null;

  if (openRecord) {
    return (
      <div className="relative h-full">
        <CaptureReportView record={openRecord} onClose={() => setOpenRecord(null)} />
      </div>
    );
  }

  const due = dueRelative(effectiveDetail.dueAt);
  const tone = dueToneClass(due.tone);
  const captureBusyElsewhere =
    Boolean(globalActive) && globalActive!.assignmentId !== assignmentId;
  const showLive =
    capturing &&
    (livePhase === "starting" ||
      livePhase === "running" ||
      livePhase === "finishing");

  return (
    <div className="scroll-slim h-full overflow-y-auto">
      <CaptureConfirmDialog
        open={confirmOpen}
        assignmentTitle={effectiveDetail.title}
        isDemo={connectorId === "dummy"}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void runCapture()}
      />

      <div className="mx-auto max-w-[640px] px-11 pb-16 pt-7 anim-fade-in">
        <header className="border-b border-line/70 pb-6">
          <div className="flex items-start justify-between gap-5">
            <h1 className="anim-rise-in text-[28px] font-semibold leading-[1.12] tracking-tight text-ink">
              {effectiveDetail.title}
            </h1>
            <Button
              onClick={requestCapture}
              disabled={capturing || captureBusyElsewhere}
              title={
                captureBusyElsewhere
                  ? "A capture is already running on another assignment"
                  : undefined
              }
            >
              {capturing ? (
                <>
                  <Spinner className="h-4 w-4" />
                  Capturing…
                </>
              ) : (
                <>
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  Capture
                </>
              )}
            </Button>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[12px]">
            <span className={`inline-flex items-center gap-1.5 ${tone.text}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
              {due.label}
            </span>
            <span className="text-ink-faint">{formatDate(effectiveDetail.dueAt)}</span>
            {effectiveDetail.pointsPossible !== undefined && (
              <span className="text-ink-faint">{effectiveDetail.pointsPossible} pts</span>
            )}
            {effectiveDetail.sourceUrl && (
              <button
                onClick={() => void api.external.open(effectiveDetail.sourceUrl!)}
                className="font-semibold text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
              >
                Source ↗
              </button>
            )}
          </div>

          {(effectiveDetail.submissionTypes.length > 0 || effectiveDetail.requiresExternalCapture) && (
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {effectiveDetail.submissionTypes.map((t) => (
                <Tag key={t}>{t}</Tag>
              ))}
              {effectiveDetail.requiresExternalCapture && <Tag>external capture</Tag>}
            </div>
          )}
        </header>

        {captureError && (
          <div className="mt-5">
            <ErrorBanner message={captureError} />
          </div>
        )}
        {captureBusyElsewhere && (
          <div className="mt-5 rounded-xl border border-line bg-muted px-4 py-3 text-sm text-ink-soft">
            A capture is running on another assignment. Only one at a time.
          </div>
        )}

        {(effectiveDetail.instructions || effectiveDetail.description) && (
          <section className="mt-7">
            <h2 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
              Instructions
            </h2>
            <p className="whitespace-pre-wrap text-[14px] leading-[1.7] text-ink-soft">
              {effectiveDetail.instructions ?? effectiveDetail.description}
            </p>
            {effectiveDetail.allowedExtensions && effectiveDetail.allowedExtensions.length > 0 && (
              <p className="mt-3 font-mono text-[11.5px] text-ink-faint">
                Allowed file types: {effectiveDetail.allowedExtensions.join(", ")}
              </p>
            )}
          </section>
        )}

        <section className="mt-8">
          <h2 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-faint">
            Submissions · {submissions.length}
          </h2>
          {submissionsError && (
            <div className="mb-3">
              <ErrorBanner message={submissionsError} />
            </div>
          )}
          {submissions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line/80 py-8">
              <EmptyState title="No submissions" hint="Nothing has been submitted yet." />
            </div>
          ) : (
            <div className="space-y-3">
              {submissions.map((s) => (
                <SubmissionDetail key={s.id} submission={s} />
              ))}
            </div>
          )}
        </section>

        <section className="mt-8">
          <h2 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-faint">
            Captures · {captures.length}
          </h2>
          {capturesError && (
            <div className="mb-3">
              <ErrorBanner message={capturesError} />
            </div>
          )}
          {showLive ? (
            <CaptureLivePanel
              status={liveStatus}
              log={liveLog}
              screenshots={liveShots}
              phase={livePhase}
            />
          ) : captures.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line/80 py-8">
              <EmptyState
                title="No captures yet"
                hint="Capture opens the assignment with Codex (read-only) and returns what you need to do."
              />
            </div>
          ) : (
            <div className="space-y-3">
              {captures.map((c) => (
                <CaptureResultViewer
                  key={c.id}
                  record={c}
                  onOpen={() => setOpenRecord(c)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
