/**
 * Dedicated macOS titlebar strip. Traffic lights live here and nowhere else —
 * interactive chrome (rail, lists, buttons) starts below this region.
 */
export function Titlebar({ subtitle }: { subtitle?: string }) {
  return (
    <header
      className="app-drag relative z-30 flex h-[44px] shrink-0 items-center border-b border-line/80 bg-raised/90 backdrop-blur-md"
      aria-label="Window title bar"
    >
      {/* Left inset clears the traffic lights; no interactive controls here. */}
      <div className="w-[78px] shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="font-serif text-[13px] font-semibold tracking-tight text-ink">
          Assignment Hub
        </span>
        {subtitle && (
          <>
            <span className="text-ink-faint/50" aria-hidden="true">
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
