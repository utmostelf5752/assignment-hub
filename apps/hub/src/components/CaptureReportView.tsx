import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api";
import type { CaptureRecord } from "../types";
import { formatDateTime } from "../lib/format";
import { Button, ErrorBanner, Spinner } from "./ui";

function joinCapturePath(dir: string, relative: string): string {
  const cleaned = relative.replace(/^\.\//, "").replace(/\//g, "/");
  const base = dir.replace(/\/+$/, "");
  return `${base}/${cleaned}`;
}

function InlineImage({ captureDir, src }: { captureDir: string; src: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const abs = src.startsWith("/") || /^[A-Za-z]:\\/.test(src)
    ? src
    : joinCapturePath(captureDir, src);

  useEffect(() => {
    let alive = true;
    api.files
      .dataUrl(abs)
      .then((url) => alive && setDataUrl(url))
      .catch(() => alive && setDataUrl(null));
    return () => {
      alive = false;
    };
  }, [abs]);

  if (!dataUrl) {
    return (
      <span className="my-3 block rounded-lg border border-dashed border-line bg-raised px-3 py-8 text-center font-mono text-[11px] text-ink-faint">
        {src}
      </span>
    );
  }

  return (
    <button
      type="button"
      className="my-4 block w-full overflow-hidden rounded-lg border border-line"
      onClick={() => void api.files.open(abs)}
    >
      <img src={dataUrl} alt="" className="w-full object-contain" />
    </button>
  );
}

function renderInline(
  text: string,
  keyPrefix: string,
  onLink: (url: string) => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      nodes.push(text.slice(last, m.index));
    }
    if (m[1] !== undefined && m[2] !== undefined) {
      const href = m[2];
      const label = m[1];
      nodes.push(
        <button
          key={`${keyPrefix}-a-${i++}`}
          type="button"
          className="font-medium text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
          onClick={() => onLink(href)}
        >
          {label}
        </button>,
      );
    } else if (m[3] !== undefined) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${i++}`}
          className="rounded bg-raised px-1 py-0.5 font-mono text-[12px]"
        >
          {m[3]}
        </code>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function MarkdownReport({
  markdown,
  captureDir,
}: {
  markdown: string;
  captureDir: string;
}) {
  const blocks = useMemo(() => markdown.replace(/\r\n/g, "\n").split("\n"), [markdown]);

  const openLink = (url: string) => {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      void api.external.open(url);
    }
  };

  const elements: ReactNode[] = [];
  let listBuf: string[] = [];

  const flushList = (key: string) => {
    if (listBuf.length === 0) return;
    elements.push(
      <ol key={key} className="my-3 list-decimal space-y-1.5 pl-5 text-[14px] leading-[1.65] text-ink-soft">
        {listBuf.map((item, idx) => (
          <li key={`${key}-${idx}`}>{renderInline(item, `${key}-${idx}`, openLink)}</li>
        ))}
      </ol>,
    );
    listBuf = [];
  };

  blocks.forEach((raw, idx) => {
    const line = raw;
    const img = line.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/);
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const ordered = line.match(/^\d+\.\s+(.+)$/);
    const bullet = line.match(/^[-*]\s+(.+)$/);

    if (ordered || bullet) {
      listBuf.push((ordered?.[1] ?? bullet?.[1])!);
      return;
    }
    flushList(`list-${idx}`);

    if (img) {
      elements.push(
        <InlineImage key={`img-${idx}`} captureDir={captureDir} src={img[2]!} />,
      );
      return;
    }

    if (heading) {
      const level = heading[1]!.length;
      const text = heading[2]!;
      if (level === 1) {
        elements.push(
          <h1 key={`h-${idx}`} className="mt-2 mb-3 text-[26px] font-semibold tracking-tight text-ink">
            {text}
          </h1>,
        );
      } else if (level === 2) {
        elements.push(
          <h2 key={`h-${idx}`} className="mt-7 mb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.11em] text-ink-faint">
            {text}
          </h2>,
        );
      } else {
        elements.push(
          <h3 key={`h-${idx}`} className="mt-5 mb-1.5 text-[15px] font-semibold text-ink">
            {text}
          </h3>,
        );
      }
      return;
    }

    if (!line.trim()) {
      elements.push(<div key={`sp-${idx}`} className="h-2" />);
      return;
    }

    elements.push(
      <p key={`p-${idx}`} className="my-2 text-[14px] leading-[1.68] text-ink-soft">
        {renderInline(line, `p-${idx}`, openLink)}
      </p>,
    );
  });
  flushList("list-end");

  return <div>{elements}</div>;
}

export function CaptureReportView({
  record,
  onClose,
}: {
  record: CaptureRecord;
  onClose: () => void;
}) {
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reportPath = `${record.result.path.replace(/\/+$/, "")}/report.md`;

  useEffect(() => {
    let alive = true;
    setMarkdown(null);
    setError(null);
    api.files
      .readText(reportPath)
      .then((text) => {
        if (alive) setMarkdown(text);
      })
      .catch(async () => {
        // Fallback: synthesize from summary + screenshots
        if (!alive) return;
        const shots = record.result.screenshots
          .map((s, i) => {
            const rel = s.startsWith(record.result.path)
              ? s.slice(record.result.path.replace(/\/+$/, "").length + 1)
              : s;
            return `![Screenshot ${i + 1}](${rel})`;
          })
          .join("\n\n");
        setMarkdown(
          `# Capture\n\n${record.result.summary}\n\n## Screenshots\n\n${shots || "_No screenshots._"}\n`,
        );
      });
    return () => {
      alive = false;
    };
  }, [reportPath, record]);

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-paper surface-grain">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line/70 bg-card/90 px-6 backdrop-blur-md">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
            Capture · {formatDateTime(record.capturedAt)}
          </p>
        </div>
        <div className="flex gap-2">
          {record.result.path && (
            <Button
              variant="ghost"
              className="!py-1.5 text-xs"
              onClick={() => void api.files.reveal(record.result.path)}
            >
              Reveal folder
            </Button>
          )}
          <Button variant="subtle" className="!py-1.5 text-xs" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      <div className="scroll-slim flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[640px] px-11 py-10 anim-fade-in">
          {error && <ErrorBanner message={error} />}
          {markdown === null ? (
            <div className="flex justify-center py-20 text-ink-faint">
              <Spinner className="h-6 w-6" />
            </div>
          ) : (
            <MarkdownReport markdown={markdown} captureDir={record.result.path} />
          )}
        </div>
      </div>
    </div>
  );
}
