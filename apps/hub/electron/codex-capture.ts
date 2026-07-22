/**
 * Runs a single Codex computer-use capture: learn an assignment read-only and
 * write report.md + screenshots into an artifact directory. Emits progress
 * events for the live Captures panel.
 */

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import * as fs from "node:fs";
import * as fsp from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { createInterface } from "node:readline";

import type { AssignmentDetail, CaptureResult } from "@assignment-hub/plugin-api";

export type CaptureProgressPhase =
  | "starting"
  | "running"
  | "finishing"
  | "done"
  | "error";

export interface CaptureProgressEvent {
  assignmentId: string;
  connectorId: string;
  status: string;
  logLine?: string;
  screenshotPath?: string;
  phase: CaptureProgressPhase;
}

export interface CaptureSeed {
  assignment: AssignmentDetail;
  submissionUrl?: string;
  externalToolUrl?: string;
  submissionTypes: string[];
}

export type ProgressEmitter = (event: CaptureProgressEvent) => void;

export interface ActiveCaptureInfo {
  assignmentId: string;
  connectorId: string;
  startedAt: string;
}

let active: ActiveCaptureInfo | null = null;
let activeChild: ChildProcessWithoutNullStreams | null = null;

export function getActiveCapture(): ActiveCaptureInfo | null {
  return active;
}

/** Exposed for future cancel support. */
export function getActiveCaptureProcess(): ChildProcessWithoutNullStreams | null {
  return activeChild;
}

function findCodexBin(): string {
  const home = os.homedir();
  const candidates = [
    path.join(home, ".local", "bin", "codex"),
    "/usr/local/bin/codex",
    "codex",
  ];
  for (const c of candidates) {
    if (c === "codex") return c;
    if (fs.existsSync(c)) return c;
  }
  return "codex";
}

function resolveWorkspaceRoot(): string {
  if (process.env.ASSIGNMENT_HUB_WORKSPACE) {
    return process.env.ASSIGNMENT_HUB_WORKSPACE;
  }
  // apps/hub → monorepo packages/workspace
  const fromApp = path.resolve(process.env.APP_ROOT ?? __dirname, "..", "..", "packages", "workspace");
  if (fs.existsSync(path.dirname(fromApp))) return fromApp;
  return path.join(os.tmpdir(), "assignment-hub-captures");
}

function safeSegment(id: string): string {
  return id.replace(/[^a-zA-Z0-9._:-]+/g, "_");
}

function buildPrompt(seed: CaptureSeed, artifactDir: string): string {
  const a = seed.assignment;
  const lines = [
    "You are capturing an assignment for Assignment Hub using computer use.",
    "",
    "## STRICT READ-ONLY RULES (non-negotiable)",
    "- Navigate, scroll, observe, and take screenshots ONLY.",
    "- NEVER type into content/form fields (except the browser address bar to navigate).",
    "- NEVER click Submit, Save, Upload, Share, or any mutating control.",
    "- NEVER edit, delete, or create assignment/submission content.",
    "- NEVER download course files to the user's Downloads folder.",
    "- You MAY write screenshots and report.md ONLY into this artifact directory:",
    `  ${artifactDir}`,
    "",
    "## Assignment seed (from LMS API — verify in the browser)",
    `- Title: ${a.title}`,
    `- Assignment id: ${a.id}`,
    `- Source URL: ${a.sourceUrl ?? "(unknown)"}`,
    `- Submission types: ${seed.submissionTypes.join(", ") || "(unknown)"}`,
    seed.externalToolUrl ? `- External tool / LTI URL: ${seed.externalToolUrl}` : null,
    seed.submissionUrl ? `- Known submission URL: ${seed.submissionUrl}` : null,
    a.instructions ? `- Instructions excerpt:\n${a.instructions.slice(0, 2000)}` : null,
    "",
    "## What to do",
    "1. Open the assignment source URL in the browser.",
    "2. Learn what the assignment requires (deliverables, constraints, due context).",
    "3. Identify how submission works: Canvas upload, URL, Google Assignments LTI, external link, etc.",
    "4. If this is Google Assignments (or similar): follow into Google Assignments, inspect it read-only, and capture the Google Assignment URL.",
    "5. Summarize what the student needs to do, with actionable links.",
    "6. Save screenshots under:",
    `   ${path.join(artifactDir, "screenshots")}`,
    "   Use sequential names like 01.png, 02.png.",
    "7. Write the final report to:",
    `   ${path.join(artifactDir, "report.md")}`,
    "",
    "## report.md format",
    "Write clear markdown with:",
    "- ## Requirements — what the assignment asks for",
    "- ## Submission — channel (link, external service name) and URLs",
    "- ## What to do — ordered steps with links",
    "- Embed screenshots inline where helpful using relative paths, e.g. `![label](screenshots/01.png)`",
    "- Include any Google Assignment URL prominently if found",
    "",
    "When finished, your last message should be a one-line summary of the capture.",
  ];
  return lines.filter((l) => l !== null).join("\n");
}

function extractStatusFromJson(obj: unknown): { status?: string; logLine?: string } {
  if (!obj || typeof obj !== "object") return {};
  const rec = obj as Record<string, unknown>;
  const type = typeof rec.type === "string" ? rec.type : "";

  // Common Codex JSONL shapes
  let msg: string | undefined;
  if (typeof rec.message === "string") msg = rec.message;
  else if (typeof rec.text === "string") msg = rec.text;
  else if (rec.item && typeof rec.item === "object") {
    const item = rec.item as Record<string, unknown>;
    if (typeof item.text === "string") msg = item.text;
    else if (typeof item.content === "string") msg = item.content;
  }

  if (msg && msg.trim()) {
    const trimmed = msg.trim().replace(/\s+/g, " ").slice(0, 240);
    if (
      type.includes("agent_message") ||
      type.includes("message") ||
      type.includes("reasoning") ||
      type === "item.completed"
    ) {
      return { status: trimmed, logLine: trimmed };
    }
    return { logLine: trimmed };
  }

  const tool =
    (typeof rec.tool === "string" && rec.tool) ||
    (rec.item &&
      typeof rec.item === "object" &&
      typeof (rec.item as Record<string, unknown>).name === "string" &&
      String((rec.item as Record<string, unknown>).name)) ||
    undefined;
  if (tool) {
    const line = `Tool: ${tool}`;
    return { status: line, logLine: line };
  }

  if (type) {
    return { logLine: type };
  }
  return {};
}

async function listScreenshots(dir: string): Promise<string[]> {
  const shotDir = path.join(dir, "screenshots");
  try {
    const entries = await fsp.readdir(shotDir);
    return entries
      .filter((f) => /\.(png|jpe?g|gif|webp|svg)$/i.test(f))
      .map((f) => path.join(shotDir, f))
      .sort();
  } catch {
    return [];
  }
}

function watchScreenshots(
  artifactDir: string,
  assignmentId: string,
  connectorId: string,
  emit: ProgressEmitter,
  seen: Set<string>,
): () => void {
  const shotDir = path.join(artifactDir, "screenshots");
  fs.mkdirSync(shotDir, { recursive: true });

  const tick = () => {
    void listScreenshots(artifactDir).then((shots) => {
      for (const s of shots) {
        if (seen.has(s)) continue;
        seen.add(s);
        emit({
          assignmentId,
          connectorId,
          status: `Screenshot: ${path.basename(s)}`,
          logLine: `Saved ${path.basename(s)}`,
          screenshotPath: s,
          phase: "running",
        });
      }
    });
  };

  const interval = setInterval(tick, 800);
  let watcher: fs.FSWatcher | null = null;
  try {
    watcher = fs.watch(shotDir, () => tick());
  } catch {
    // poll only
  }
  tick();

  return () => {
    clearInterval(interval);
    watcher?.close();
  };
}

async function finalizeResult(
  artifactDir: string,
  seed: CaptureSeed,
  connectorId: string,
  summaryFallback: string,
): Promise<CaptureResult> {
  const reportPath = path.join(artifactDir, "report.md");
  const lastMsgPath = path.join(artifactDir, "last-message.md");
  let summary = summaryFallback;

  if (fs.existsSync(lastMsgPath)) {
    const last = (await fsp.readFile(lastMsgPath, "utf8")).trim();
    if (last) summary = last.split("\n")[0]!.slice(0, 400);
  }
  if (fs.existsSync(reportPath)) {
    const report = await fsp.readFile(reportPath, "utf8");
    const firstHeading = report
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.length > 0 && !l.startsWith("#"));
    if (firstHeading && summary === summaryFallback) {
      summary = firstHeading.slice(0, 400);
    }
  } else if (fs.existsSync(lastMsgPath)) {
    // Ensure there is always a report.md for the UI
    await fsp.writeFile(
      reportPath,
      `# Capture report\n\n${await fsp.readFile(lastMsgPath, "utf8")}\n`,
      "utf8",
    );
  }

  const screenshots = await listScreenshots(artifactDir);
  const capturedAt = new Date().toISOString();
  const metadata = {
    assignmentId: seed.assignment.id,
    connectorId,
    capturedAt,
    method: "computer_use" as const,
    extra: {
      model: "gpt-5.6-terra",
      reasoningEffort: "low",
      reportPath,
    },
  };
  await fsp.writeFile(
    path.join(artifactDir, "metadata.json"),
    JSON.stringify(metadata, null, 2),
    "utf8",
  );

  return {
    path: artifactDir,
    metadata,
    files: fs.existsSync(reportPath) ? [reportPath] : [],
    screenshots,
    summary,
  };
}

export async function runCodexCapture(options: {
  connectorId: string;
  seed: CaptureSeed;
  emit: ProgressEmitter;
}): Promise<CaptureResult> {
  if (active) {
    throw new Error(
      `A capture is already running for ${active.assignmentId}. Only one capture at a time.`,
    );
  }

  const { connectorId, seed, emit } = options;
  const assignmentId = seed.assignment.id;
  const startedAt = new Date().toISOString();
  active = { assignmentId, connectorId, startedAt };

  const stamp = startedAt.replace(/[:.]/g, "-");
  const artifactDir = path.join(
    resolveWorkspaceRoot(),
    "codex-captures",
    safeSegment(connectorId),
    safeSegment(assignmentId),
    stamp,
  );
  fs.mkdirSync(path.join(artifactDir, "screenshots"), { recursive: true });

  const promptPath = path.join(artifactDir, "prompt.md");
  const prompt = buildPrompt(seed, artifactDir);
  await fsp.writeFile(promptPath, prompt, "utf8");

  emit({
    assignmentId,
    connectorId,
    status: "Starting Codex capture…",
    logLine: "Prepared artifact directory and prompt",
    phase: "starting",
  });

  const seenShots = new Set<string>();
  const stopWatch = watchScreenshots(
    artifactDir,
    assignmentId,
    connectorId,
    emit,
    seenShots,
  );

  const codexBin = findCodexBin();
  const args = [
    "exec",
    "-C",
    artifactDir,
    "--add-dir",
    artifactDir,
    "--skip-git-repo-check",
    "-m",
    "gpt-5.6-terra",
    "-c",
    'model_reasoning_effort="low"',
    "--enable",
    "computer_use",
    "-s",
    "read-only",
    "--json",
    "-o",
    path.join(artifactDir, "last-message.md"),
    prompt,
  ];

  try {
    const result = await new Promise<CaptureResult>((resolve, reject) => {
      const child = spawn(codexBin, args, {
        env: {
          ...process.env,
          PATH: `${path.join(os.homedir(), ".local", "bin")}:${process.env.PATH ?? ""}`,
          TERM: "dumb",
        },
        cwd: artifactDir,
      });
      activeChild = child;

      emit({
        assignmentId,
        connectorId,
        status: "Codex is running (read-only computer use)…",
        logLine: `Spawned ${codexBin}`,
        phase: "running",
      });

      const rl = createInterface({ input: child.stdout });
      rl.on("line", (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const obj = JSON.parse(trimmed) as unknown;
          const extracted = extractStatusFromJson(obj);
          if (extracted.status || extracted.logLine) {
            emit({
              assignmentId,
              connectorId,
              status: extracted.status ?? "Working…",
              logLine: extracted.logLine,
              phase: "running",
            });
          }
        } catch {
          if (trimmed.length < 300) {
            emit({
              assignmentId,
              connectorId,
              status: "Working…",
              logLine: trimmed,
              phase: "running",
            });
          }
        }
      });

      let stderrBuf = "";
      child.stderr.on("data", (chunk: Buffer) => {
        stderrBuf += chunk.toString("utf8");
        const last = stderrBuf.trim().split("\n").pop();
        if (last) {
          emit({
            assignmentId,
            connectorId,
            status: "Codex…",
            logLine: last.slice(0, 240),
            phase: "running",
          });
        }
      });

      child.on("error", (err) => {
        reject(
          new Error(
            `Failed to start Codex (${codexBin}): ${err.message}. Is Codex installed?`,
          ),
        );
      });

      child.on("close", (code) => {
        void (async () => {
          emit({
            assignmentId,
            connectorId,
            status: "Finishing capture…",
            phase: "finishing",
          });
          try {
            if (code !== 0 && code !== null) {
              const hint = stderrBuf.trim().slice(-500);
              throw new Error(
                `Codex exited with code ${code}${hint ? `: ${hint}` : ""}`,
              );
            }
            const capture = await finalizeResult(
              artifactDir,
              seed,
              connectorId,
              `Captured "${seed.assignment.title}"`,
            );
            if (!fs.existsSync(path.join(artifactDir, "report.md"))) {
              throw new Error("Codex finished but did not write report.md");
            }
            emit({
              assignmentId,
              connectorId,
              status: "Capture complete",
              logLine: capture.summary,
              phase: "done",
            });
            resolve(capture);
          } catch (err) {
            emit({
              assignmentId,
              connectorId,
              status: "Capture failed",
              logLine: err instanceof Error ? err.message : String(err),
              phase: "error",
            });
            reject(err);
          }
        })();
      });
    });

    return result;
  } finally {
    stopWatch();
    activeChild = null;
    active = null;
  }
}

/** Simulated capture for the dummy connector — no Codex / no tokens. */
export async function runDummyCapture(options: {
  connectorId: string;
  seed: CaptureSeed;
  emit: ProgressEmitter;
}): Promise<CaptureResult> {
  if (active) {
    throw new Error(
      `A capture is already running for ${active.assignmentId}. Only one capture at a time.`,
    );
  }

  const { connectorId, seed, emit } = options;
  const assignmentId = seed.assignment.id;
  const startedAt = new Date().toISOString();
  active = { assignmentId, connectorId, startedAt };

  const stamp = startedAt.replace(/[:.]/g, "-");
  const artifactDir = path.join(
    resolveWorkspaceRoot(),
    "codex-captures",
    safeSegment(connectorId),
    safeSegment(assignmentId),
    stamp,
  );
  const shotDir = path.join(artifactDir, "screenshots");
  fs.mkdirSync(shotDir, { recursive: true });

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const svg = (title: string, subtitle: string) => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="640" viewBox="0 0 1024 640">
  <rect width="1024" height="640" fill="#1a1a1a"/>
  <text x="64" y="120" font-family="Georgia, serif" font-size="36" fill="#f5f5f0">${title.replace(/[<>&]/g, "")}</text>
  <text x="64" y="180" font-family="ui-monospace, monospace" font-size="18" fill="#a3a39a">${subtitle.replace(/[<>&]/g, "")}</text>
</svg>`;

  try {
    emit({
      assignmentId,
      connectorId,
      status: "Starting simulated capture…",
      logLine: "Dummy connector — no Codex tokens used",
      phase: "starting",
    });
    await sleep(400);

    emit({
      assignmentId,
      connectorId,
      status: "Opening assignment page…",
      logLine: `Navigate to ${seed.assignment.sourceUrl ?? "(demo)"}`,
      phase: "running",
    });
    await sleep(600);

    const shot1 = path.join(shotDir, "01.png");
    // Write SVG with .svg extension for preview MIME support
    const shot1Svg = path.join(shotDir, "01-assignment.svg");
    await fsp.writeFile(shot1Svg, svg("Assignment", seed.assignment.title));
    emit({
      assignmentId,
      connectorId,
      status: "Screenshot: assignment page",
      logLine: "Saved 01-assignment.svg",
      screenshotPath: shot1Svg,
      phase: "running",
    });
    void shot1;
    await sleep(500);

    emit({
      assignmentId,
      connectorId,
      status: "Inspecting submission channel…",
      logLine: `Types: ${seed.submissionTypes.join(", ") || "none"}`,
      phase: "running",
    });
    await sleep(500);

    const shot2 = path.join(shotDir, "02-submission.svg");
    await fsp.writeFile(shot2, svg("Submission", "External / link channel"));
    emit({
      assignmentId,
      connectorId,
      status: "Screenshot: submission area",
      logLine: "Saved 02-submission.svg",
      screenshotPath: shot2,
      phase: "running",
    });
    await sleep(400);

    const source = seed.assignment.sourceUrl ?? "https://example.test/assignment";
    const report = `# ${seed.assignment.title}

## Requirements

${seed.assignment.instructions ?? seed.assignment.description ?? "Complete the assignment as described on the source page."}

![Assignment page](screenshots/01-assignment.svg)

## Submission

- Channel: ${(seed.submissionTypes[0] ?? "file").replace(/_/g, " ")}
- Source: [${source}](${source})
${seed.externalToolUrl ? `- External tool: [${seed.externalToolUrl}](${seed.externalToolUrl})` : ""}
${seed.submissionUrl ? `- Submission URL: [${seed.submissionUrl}](${seed.submissionUrl})` : ""}

![Submission](screenshots/02-submission.svg)

## What to do

1. Open the [assignment page](${source}) and read the full prompt.
2. Prepare the deliverable(s) listed under Requirements.
3. Submit via the channel above — do not use Capture for submission.
`;

    await fsp.writeFile(path.join(artifactDir, "report.md"), report, "utf8");
    await fsp.writeFile(
      path.join(artifactDir, "last-message.md"),
      `Simulated capture of "${seed.assignment.title}"`,
      "utf8",
    );

    emit({
      assignmentId,
      connectorId,
      status: "Finishing capture…",
      phase: "finishing",
    });

    const capture = await finalizeResult(
      artifactDir,
      seed,
      connectorId,
      `Simulated capture of "${seed.assignment.title}"`,
    );

    emit({
      assignmentId,
      connectorId,
      status: "Capture complete",
      logLine: capture.summary,
      phase: "done",
    });

    return capture;
  } catch (err) {
    emit({
      assignmentId,
      connectorId,
      status: "Capture failed",
      logLine: err instanceof Error ? err.message : String(err),
      phase: "error",
    });
    throw err;
  } finally {
    active = null;
  }
}
