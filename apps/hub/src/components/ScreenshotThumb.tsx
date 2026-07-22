import { useEffect, useState } from "react";
import { api } from "../api";
import { basename } from "../lib/format";

export function ScreenshotThumb({
  path,
  label,
  large,
}: {
  path: string;
  label?: string;
  large?: boolean;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.files
      .dataUrl(path)
      .then((url) => alive && setSrc(url))
      .catch((e: unknown) =>
        alive && setError(e instanceof Error ? e.message : String(e)),
      );
    return () => {
      alive = false;
    };
  }, [path]);

  return (
    <figure
      className={`overflow-hidden rounded-lg border border-line bg-raised ${large ? "" : ""}`}
    >
      <button
        type="button"
        onClick={() => void api.files.open(path)}
        className="block w-full"
        title="Open screenshot"
      >
        {src ? (
          <img
            src={src}
            alt={label ?? basename(path)}
            className={large ? "aspect-video w-full object-cover" : "aspect-video w-full object-cover"}
          />
        ) : (
          <div className="flex aspect-video w-full items-center justify-center font-mono text-[11px] text-ink-faint">
            {error ? "Preview unavailable" : "Loading…"}
          </div>
        )}
      </button>
      {(label || !large) && (
        <figcaption className="truncate px-2 py-1 font-mono text-[10.5px] text-ink-faint">
          {label ?? basename(path)}
        </figcaption>
      )}
    </figure>
  );
}
