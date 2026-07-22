import type { ReactNode } from "react";

export type RailView = "assignments" | "archive" | "settings";

function RailButton({
  active,
  label,
  onClick,
  badge,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  badge?: number;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`app-no-drag relative grid h-9 w-9 place-items-center rounded-lg text-sm transition-all duration-150 ease-soft ${
        active
          ? "bg-primary/12 text-primary shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--primary)_18%,transparent)]"
          : "text-ink-faint hover:bg-accent hover:text-ink"
      }`}
    >
      {children}
      {typeof badge === "number" && badge > 0 && (
        <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-md border border-line bg-card px-1 font-mono text-[9px] font-semibold text-ink shadow-xs">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </button>
  );
}

export function Rail({
  view,
  archiveCount,
  onOpenAssignments,
  onOpenArchive,
  onOpenSettings,
}: {
  view: RailView;
  archiveCount: number;
  onOpenAssignments: () => void;
  onOpenArchive: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <aside className="surface-grain flex h-full w-[var(--rail-width)] shrink-0 flex-col items-center border-r border-line bg-card">
      <div className="mb-4 mt-3 grid h-9 w-9 place-items-center rounded-xl border border-line bg-ink font-sans text-[13px] font-bold tracking-tight text-ink-inverse shadow-xs">
        A
      </div>

      <nav className="flex flex-col items-center gap-1">
        <RailButton
          active={view === "assignments"}
          label="Assignments"
          onClick={onOpenAssignments}
        >
          <svg className="h-[17px] w-[17px] opacity-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5h10M9 12h10M9 19h10M4.5 5h.01M4.5 12h.01M4.5 19h.01" />
          </svg>
        </RailButton>

        <RailButton
          active={view === "archive"}
          label="Archive"
          onClick={onOpenArchive}
          badge={archiveCount}
        >
          <svg className="h-[17px] w-[17px] opacity-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h18M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
          </svg>
        </RailButton>
      </nav>

      <div className="mt-auto mb-4">
        <RailButton
          active={view === "settings"}
          label="Settings"
          onClick={onOpenSettings}
        >
          <svg className="h-[17px] w-[17px] opacity-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <circle cx="12" cy="12" r="2.6" />
            <path d="M10.34 3.94c.09-.54.56-.94 1.11-.94h1.1c.55 0 1.02.4 1.11.94l.15.9c.05.28.24.51.5.63.26.11.56.09.8-.06l.74-.46a1.13 1.13 0 0 1 1.44.17l.78.78c.39.39.46 1 .17 1.44l-.46.74c-.15.24-.17.54-.06.8.12.26.35.45.63.5l.9.15c.54.09.94.56.94 1.11v1.1c0 .55-.4 1.02-.94 1.11l-.9.15c-.28.05-.51.24-.63.5a.9.9 0 0 0 .06.8l.46.74c.29.44.22 1.05-.17 1.44l-.78.78c-.39.39-1 .46-1.44.17l-.74-.46a.9.9 0 0 0-.8-.06c-.26.12-.45.35-.5.63l-.15.9c-.09.54-.56.94-1.11.94h-1.1c-.55 0-1.02-.4-1.11-.94l-.15-.9a.9.9 0 0 0-.5-.63.9.9 0 0 0-.8.06l-.74.46c-.44.29-1.05.22-1.44-.17l-.78-.78a1.13 1.13 0 0 1-.17-1.44l.46-.74c.15-.24.17-.54.06-.8a.9.9 0 0 0-.63-.5l-.9-.15A1.13 1.13 0 0 1 3 13.65v-1.1c0-.55.4-1.02.94-1.11l.9-.15c.28-.05.51-.24.63-.5a.9.9 0 0 0-.06-.8l-.46-.74a1.13 1.13 0 0 1 .17-1.44l.78-.78c.39-.39 1-.46 1.44-.17l.74.46c.24.15.54.17.8.06.26-.12.45-.35.5-.63l.15-.9Z" />
          </svg>
        </RailButton>
      </div>
    </aside>
  );
}
