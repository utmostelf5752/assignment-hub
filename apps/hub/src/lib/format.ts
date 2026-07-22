import type { Submission } from "../types";

export function formatDate(iso?: string): string {
  if (!iso) return "No date";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "No date";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Urgency band for a due date. In the monochrome theme this drives weight and
 * darkness (not hue): `over` is the heaviest, `far` the lightest.
 */
export type DueTone = "over" | "soon" | "far" | "none";

export interface DueInfo {
  label: string;
  overdue: boolean;
  tone: DueTone;
}

/** Human "due in 3 days" / "2 days overdue" relative to now, with an urgency tone. */
export function dueRelative(iso?: string): DueInfo {
  if (!iso) return { label: "No due date", overdue: false, tone: "none" };
  const due = new Date(iso).getTime();
  if (Number.isNaN(due)) return { label: "No due date", overdue: false, tone: "none" };
  const diffMs = due - Date.now();
  const overdue = diffMs < 0;
  const days = Math.round(Math.abs(diffMs) / 86_400_000);
  const tone: DueTone = overdue ? "over" : days <= 2 ? "soon" : "far";
  if (days === 0) return { label: "Due today", overdue, tone };
  const unit = days === 1 ? "day" : "days";
  return {
    label: overdue ? `${days} ${unit} overdue` : `Due in ${days} ${unit}`,
    tone,
    overdue,
  };
}

/** Tailwind classes for a due tone: text + the leading dot. Pure monochrome. */
export function dueToneClass(tone: DueTone): { text: string; dot: string } {
  switch (tone) {
    case "over":
      return { text: "text-ink font-semibold", dot: "bg-ink" };
    case "soon":
      return { text: "text-ink font-medium", dot: "bg-ink/70" };
    case "far":
      return { text: "text-ink-faint font-medium", dot: "bg-ink-faint" };
    default:
      return { text: "text-ink-faint font-medium", dot: "bg-ink-faint/60" };
  }
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value.toFixed(1)} ${units[i]}`;
}

export function basename(p: string): string {
  return p.split(/[\\/]/).pop() || p;
}

// Monochrome status pills. "missing" is the loudest (needs action); "graded"
// and "submitted" are quiet outlines; "late" carries a heavier border.
const STATUS_STYLES: Record<Submission["status"], string> = {
  graded: "bg-raised text-ink-soft ring-line",
  submitted: "bg-raised text-ink-soft ring-line",
  late: "bg-transparent text-ink ring-ink/40",
  missing: "bg-ink text-ink-inverse ring-ink font-semibold",
};

export function statusStyle(status: Submission["status"]): string {
  return STATUS_STYLES[status] ?? "bg-raised text-ink-soft ring-line";
}
