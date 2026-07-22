import type { CaptureRecord } from "../types";
import { formatDateTime } from "../lib/format";
import { Badge } from "./ui";

/** Compact clickable capture card — opens the full report view. */
export function CaptureResultViewer({
  record,
  onOpen,
}: {
  record: CaptureRecord;
  onOpen: () => void;
}) {
  const { result } = record;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group w-full rounded-xl border border-line bg-card p-4 text-left shadow-xs transition-all duration-150 ease-soft hover:border-primary/25 hover:bg-primary/[0.03]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge tone="primary">{result.metadata.method}</Badge>
          <span className="font-mono text-[11.5px] text-ink-faint">
            {formatDateTime(record.capturedAt)}
          </span>
        </div>
        <span className="font-mono text-[11px] text-ink-faint transition-colors group-hover:text-primary">
          Open report →
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-soft">
        {result.summary}
      </p>
      {(result.screenshots.length > 0 || result.files.length > 0) && (
        <p className="mt-2 font-mono text-[11px] text-ink-faint">
          {result.screenshots.length} screenshot
          {result.screenshots.length === 1 ? "" : "s"}
          {result.files.length > 0
            ? ` · ${result.files.length} file${result.files.length === 1 ? "" : "s"}`
            : ""}
        </p>
      )}
    </button>
  );
}
