import type { ReactNode } from "react";

type View = "assignments" | "settings";

function RailButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`app-no-drag grid h-10 w-10 place-items-center rounded-xl transition-colors ${
        active
          ? "bg-ink text-ink-inverse"
          : "text-ink-faint hover:bg-raised hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function Rail({
  view,
  onOpenAssignments,
  onOpenSettings,
}: {
  view: View;
  onOpenAssignments: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <aside className="app-drag flex h-full w-[60px] shrink-0 flex-col items-center border-r border-line bg-raised">
      {/* Clear the macOS traffic lights that sit over the top-left corner. */}
      <div className="h-11 w-full" />

      <div className="mb-3 grid h-8 w-8 place-items-center rounded-lg bg-ink font-serif text-base font-bold text-ink-inverse">
        A
      </div>

      <nav className="flex flex-col items-center gap-1.5">
        <RailButton
          active={view === "assignments"}
          label="Assignments"
          onClick={onOpenAssignments}
        >
          <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5h10M9 12h10M9 19h10M4.5 5h.01M4.5 12h.01M4.5 19h.01" />
          </svg>
        </RailButton>
      </nav>

      <div className="mt-auto mb-3">
        <RailButton
          active={view === "settings"}
          label="Settings"
          onClick={onOpenSettings}
        >
          <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <circle cx="12" cy="12" r="2.6" />
            <path d="M10.34 3.94c.09-.54.56-.94 1.11-.94h1.1c.55 0 1.02.4 1.11.94l.15.9c.05.28.24.51.5.63.26.11.56.09.8-.06l.74-.46a1.13 1.13 0 0 1 1.44.17l.78.78c.39.39.46 1 .17 1.44l-.46.74c-.15.24-.17.54-.06.8.12.26.35.45.63.5l.9.15c.54.09.94.56.94 1.11v1.1c0 .55-.4 1.02-.94 1.11l-.9.15c-.28.05-.51.24-.63.5a.9.9 0 0 0 .06.8l.46.74c.29.44.22 1.05-.17 1.44l-.78.78c-.39.39-1 .46-1.44.17l-.74-.46a.9.9 0 0 0-.8-.06c-.26.12-.45.35-.5.63l-.15.9c-.09.54-.56.94-1.11.94h-1.1c-.55 0-1.02-.4-1.11-.94l-.15-.9a.9.9 0 0 0-.5-.63.9.9 0 0 0-.8.06l-.74.46c-.44.29-1.05.22-1.44-.17l-.78-.78a1.13 1.13 0 0 1-.17-1.44l.46-.74c.15-.24.17-.54.06-.8a.9.9 0 0 0-.63-.5l-.9-.15A1.13 1.13 0 0 1 3 13.65v-1.1c0-.55.4-1.02.94-1.11l.9-.15c.28-.05.51-.24.63-.5a.9.9 0 0 0-.06-.8l-.46-.74a1.13 1.13 0 0 1 .17-1.44l.78-.78c.39-.39 1-.46 1.44-.17l.74.46c.24.15.54.17.8.06.26-.12.45-.35.5-.63l.15-.9Z" />
          </svg>
        </RailButton>
      </div>
    </aside>
  );
}
