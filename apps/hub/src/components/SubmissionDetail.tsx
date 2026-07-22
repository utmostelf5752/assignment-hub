import type { Submission } from "../types";
import { api } from "../api";
import { formatBytes, formatDateTime, statusStyle } from "../lib/format";

export function SubmissionDetail({ submission }: { submission: Submission }) {
  const s = submission;
  return (
    <div className="rounded-xl border border-line bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex h-5 items-center rounded-md border px-2 text-[11px] font-medium tracking-wide ${statusStyle(s.status)}`}
          >
            {s.status}
          </span>
          <span className="font-mono text-[11.5px] text-ink-faint">
            {s.submittedAt ? `Submitted ${formatDateTime(s.submittedAt)}` : "Not submitted"}
          </span>
        </div>
        {s.score !== undefined && (
          <span className="font-mono text-sm font-semibold text-ink">{s.score}</span>
        )}
      </div>

      {s.text && (
        <div className="mt-3">
          <p className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
            Text
          </p>
          <p className="whitespace-pre-wrap rounded-lg border border-line/70 bg-muted px-3 py-2 text-sm text-ink-soft">
            {s.text}
          </p>
        </div>
      )}

      {s.url && (
        <div className="mt-3">
          <p className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
            URL
          </p>
          <button
            onClick={() => void api.external.open(s.url!)}
            className="truncate text-sm text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary"
            title={s.url}
          >
            {s.url}
          </button>
        </div>
      )}

      {s.files.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
            Files
          </p>
          <ul className="space-y-1.5">
            {s.files.map((f) => (
              <li
                key={f.url}
                className="flex items-center justify-between gap-3 rounded-lg border border-line bg-muted/80 px-3 py-2"
              >
                <span className="min-w-0 truncate text-sm text-ink">{f.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-ink-faint">
                  {[f.mimeType, formatBytes(f.size)].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {s.extra && Object.keys(s.extra).length > 0 && (
        <div className="mt-3">
          <p className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
            Details
          </p>
          <dl className="space-y-1 text-sm">
            {Object.entries(s.extra).map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <dt className="text-ink-faint">{k}:</dt>
                <dd className="text-ink-soft">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
