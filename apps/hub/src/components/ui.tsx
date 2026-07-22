import React from "react";

type ButtonVariant = "primary" | "ghost" | "danger" | "subtle";

// Monochrome button system: the accent is ink, not a brand color.
const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-ink text-ink-inverse hover:bg-ink/90 shadow-card disabled:bg-ink/50",
  danger: "bg-transparent text-ink border border-ink/30 hover:bg-raised",
  ghost: "bg-transparent text-ink-soft border border-line hover:bg-raised hover:text-ink",
  subtle: "bg-raised text-ink border border-line hover:bg-line",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      {...props}
      className={`app-no-drag inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 ${VARIANT[variant]} ${className}`}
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
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${className}`}
    >
      {children}
    </span>
  );
}

/** Small monospace metadata tag used for submission types etc. */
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
      className={`inline-flex items-center rounded-md border border-line bg-raised px-2 py-0.5 font-mono text-[10.5px] font-medium text-ink-soft ${className}`}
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
    <div className="flex h-full flex-col items-center justify-center px-8 text-center">
      {icon && <div className="mb-4 text-ink-faint">{icon}</div>}
      <p className="font-serif text-lg font-semibold text-ink">{title}</p>
      {hint && <p className="mt-1.5 max-w-sm text-sm text-ink-faint">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-ink/25 bg-raised px-4 py-3 text-sm text-ink">
      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
        Error
      </span>
      <p className="mt-1 leading-relaxed">{message}</p>
    </div>
  );
}
