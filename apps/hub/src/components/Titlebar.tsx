/**
 * Dedicated macOS titlebar — T3 Code–style workspace chrome:
 * 52px height, grain, quiet wordmark, traffic lights isolated here.
 */
export function Titlebar({ subtitle }: { subtitle?: string }) {
  return (
    <header
      className="app-drag surface-grain relative z-30 flex h-[var(--titlebar-height)] shrink-0 items-center border-b border-line/70 bg-card/90 backdrop-blur-md"
      style={{ height: "var(--titlebar-height)" }}
      aria-label="Window title bar"
    >
      {/* Clear native traffic lights; no interactive controls in this strip. */}
      <div className="w-[90px] shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 items-center gap-2 pr-4">
        <span className="text-[13px] font-semibold tracking-tight text-ink">
          Assignment Hub
        </span>
        {subtitle && (
          <>
            <span className="text-ink-faint/40" aria-hidden="true">
              /
            </span>
            <span className="truncate font-mono text-[11px] text-ink-faint">
              {subtitle}
            </span>
          </>
        )}
      </div>
    </header>
  );
}
