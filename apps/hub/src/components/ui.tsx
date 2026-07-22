import React from "react";

type ButtonVariant = "primary" | "ghost" | "danger" | "subtle";

/**
 * Button system adapted from T3 Code's soft elevation language:
 * primary uses brand fill + inset highlight; outline variants use a 1px top sheen.
 */
const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "border border-primary/20 bg-primary text-primary-foreground shadow-primary hover:bg-primary/92 active:translate-y-px " +
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] disabled:bg-primary/50",
  danger:
    "border border-destructive/30 bg-transparent text-destructive-foreground hover:bg-destructive/8",
  ghost:
    "border border-line bg-transparent text-ink-soft hover:bg-accent hover:text-ink",
  subtle:
    "border border-line bg-raised text-ink hover:bg-muted shadow-xs " +
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      {...props}
      className={`app-no-drag inline-flex h-8 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-all duration-150 ease-soft disabled:cursor-not-allowed disabled:opacity-[0.64] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 focus-visible:ring-offset-paper ${VARIANT[variant]} ${className}`}
    />
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`animate-spin ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-20"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-90"
        d="M12 2a10 10 0 0 1 10 10"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "info" | "danger" | "primary";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-muted text-ink-soft border-line",
    success: "bg-success/8 text-success-foreground border-success/20",
    warning: "bg-warning/8 text-warning-foreground border-warning/25",
    info: "bg-info/8 text-info-foreground border-info/20",
    danger: "bg-destructive/8 text-destructive-foreground border-destructive/20",
    primary: "bg-primary/10 text-primary border-primary/20",
  };
  return (
    <span
      className={`inline-flex h-5 items-center rounded-md border px-2 text-[11px] font-medium tracking-wide ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** Dense mono metadata chip — T3-style accent wash, not a pill cluster. */
export function Tag({
  children,
  style,
  className = "",
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  return (
    <span
      style={style}
      className={`inline-flex items-center rounded-md border border-line/80 bg-accent/60 px-1.5 py-px font-mono text-[11px] font-medium leading-[1.1] text-ink-soft ${className}`}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="anim-rise-in flex h-full flex-col items-center justify-center gap-5 px-8 text-center">
      <div className="relative">
        <div
          aria-hidden
          className="absolute -left-3 top-1 size-9 -rotate-[10deg] scale-[0.84] rounded-md border border-line bg-card opacity-50 shadow-xs"
        />
        <div
          aria-hidden
          className="absolute -right-3 top-1 size-9 rotate-[10deg] scale-[0.84] rounded-md border border-line bg-card opacity-50 shadow-xs"
        />
        <div className="relative grid size-11 place-items-center rounded-xl border border-line bg-card text-ink-faint shadow-xs">
          {icon ?? (
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h8M8 12h8M8 17h5" />
              <rect x="4" y="3" width="16" height="18" rx="2" />
            </svg>
          )}
        </div>
      </div>
      <div className="max-w-sm text-balance">
        <p className="text-lg font-semibold tracking-tight text-ink">{title}</p>
        {hint && <p className="mt-1.5 text-sm leading-relaxed text-ink-faint">{hint}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="anim-fade-in rounded-xl border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-sm text-ink">
      <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-destructive-foreground">
        Error
      </span>
      <p className="mt-1 whitespace-pre-wrap leading-relaxed text-ink-soft">{message}</p>
    </div>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
      {children}
    </h2>
  );
}

export function StatusDot({
  tone = "neutral",
  pulse = false,
  title,
}: {
  tone?: "neutral" | "success" | "warning" | "info" | "danger";
  pulse?: boolean;
  title?: string;
}) {
  const colors: Record<string, string> = {
    neutral: "bg-ink",
    success: "bg-success",
    warning: "bg-warning",
    info: "bg-info",
    danger: "bg-destructive",
  };
  return (
    <span
      title={title}
      className={`inline-block size-1.5 rounded-full ${colors[tone]} ${pulse ? "anim-status-pulse" : ""}`}
    />
  );
}
