import { useEffect, useRef } from "react";
import type { CaptureProgressEvent } from "../types";
import { basename } from "../lib/format";
import { Spinner, StatusDot } from "./ui";
import { ScreenshotThumb } from "./ScreenshotThumb";

export function CaptureLivePanel({
  status,
  log,
  screenshots,
  phase,
}: {
  status: string;
  log: string[];
  screenshots: string[];
  phase: CaptureProgressEvent["phase"] | "idle";
}) {
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log]);

  const latest = screenshots[screenshots.length - 1];

  return (
    <div className="anim-rise-in flex min-h-[28rem] flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-xs">
      <div className="flex items-center gap-3 border-b border-line/70 px-4 py-3">
        <StatusDot tone="info" pulse />
        <Spinner className="h-4 w-4 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
            Live capture · {phase}
          </p>
          <p className="truncate text-sm font-medium text-ink">{status || "Working…"}</p>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-2">
        <div
          ref={logRef}
          className="scroll-slim max-h-[22rem] overflow-y-auto border-b border-line/70 p-4 md:max-h-none md:border-b-0 md:border-r"
        >
          <p className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-faint">
            Activity
          </p>
          {log.length === 0 ? (
            <p className="text-sm text-ink-faint">Waiting for Codex…</p>
          ) : (
            <ul className="space-y-1.5">
              {log.map((line, i) => (
                <li
                  key={`${i}-${line.slice(0, 24)}`}
                  className="anim-fade-in font-mono text-[11.5px] leading-snug text-ink-soft"
                >
                  <span className="text-ink-faint">{String(i + 1).padStart(2, "0")}</span>{" "}
                  {line}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex max-h-[22rem] flex-col gap-3 overflow-y-auto p-4 md:max-h-none">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink-faint">
            Screenshots · {screenshots.length}
          </p>
          {latest ? (
            <ScreenshotThumb path={latest} large />
          ) : (
            <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-line bg-muted text-sm text-ink-faint">
              Screenshots appear as Codex captures them
            </div>
          )}
          {screenshots.length > 1 && (
            <div className="grid grid-cols-3 gap-2">
              {screenshots.slice(0, -1).map((s) => (
                <ScreenshotThumb key={s} path={s} label={basename(s)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
