import { Button } from "./ui";

export function CaptureConfirmDialog({
  open,
  assignmentTitle,
  isDemo,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  assignmentTitle: string;
  isDemo?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="capture-confirm-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-card">
        <h2
          id="capture-confirm-title"
          className="font-serif text-xl font-semibold tracking-tight text-ink"
        >
          {isDemo ? "Run demo capture?" : "Run Codex capture?"}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          {isDemo ? (
            <>
              Demo capture simulates learning{" "}
              <span className="font-medium text-ink">{assignmentTitle}</span>{" "}
              with live progress and a sample report — no Codex tokens.
            </>
          ) : (
            <>
              Capture uses Codex computer use (
              <span className="font-mono text-[12px]">gpt-5.6-terra</span>, light
              thinking) to open{" "}
              <span className="font-medium text-ink">{assignmentTitle}</span>, learn
              what it requires, and return a rundown with links and screenshots.
            </>
          )}
        </p>
        {!isDemo && (
          <p className="mt-3 rounded-lg border border-ink/15 bg-raised px-3 py-2.5 text-sm text-ink">
            This is <span className="font-semibold">token-expensive</span>. Only one
            capture can run at a time. Codex stays read-only — it will not submit or
            edit anything.
          </p>
        )}
        {isDemo && (
          <p className="mt-3 rounded-lg border border-ink/15 bg-raised px-3 py-2.5 text-sm text-ink-soft">
            Only one capture can run at a time.
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" onClick={onConfirm}>
            Run capture
          </Button>
        </div>
      </div>
    </div>
  );
}
