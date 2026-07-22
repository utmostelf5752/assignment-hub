/**
 * Dummy connector for the Assignment Hub.
 *
 * Implements the shared plugin API with static demo data so the hub UI can be
 * exercised end to end without any real learning-system integration.
 *
 * Capture is owned by the hub's CodexCaptureRunner: for the dummy connector the
 * hub runs a simulated progress stream + sample report.md (no Codex tokens).
 * `captureSubmission` remains as a fallback that writes local artifacts.
 */

import * as fs from "fs";
import * as os from "os";
import * as path from "path";

import type {
  Assignment,
  AssignmentDetail,
  AuthCredentials,
  AuthResult,
  CaptureResult,
  Connector,
  ConnectorFactory,
  Course,
  Submission,
} from "@assignment-hub/plugin-api";

const CONNECTOR_ID = "dummy";
const CONNECTOR_NAME = "Demo Connector";

const COURSES: Course[] = [
  { id: "ethics", name: "Ethics of Technology", code: "Ethics 101" },
  { id: "cs201", name: "Data Structures", code: "CS 201" },
];

const ASSIGNMENTS: AssignmentDetail[] = [
  {
    id: "a-1001",
    connectorId: CONNECTOR_ID,
    title: "Essay: The Ethics of Automation",
    description: "A 1500-word argumentative essay on automation and labor.",
    dueAt: "2026-08-05T23:59:00.000Z",
    sourceUrl: "https://example.test/courses/ethics/assignments/1001",
    submissionTypes: ["text", "file"],
    classId: "ethics",
    className: "Ethics 101",
    requiresExternalCapture: false,
    instructions:
      "Write a 1500-word argumentative essay taking a clear position on whether " +
      "widespread workplace automation is a net benefit to society. Cite at least " +
      "three peer-reviewed sources. Submit as a PDF and paste your thesis statement " +
      "into the text box.",
    pointsPossible: 100,
    allowedExtensions: ["pdf", "docx"],
    extra: { module: "Unit 4 — Technology & Society" },
  },
  {
    id: "a-1002",
    connectorId: CONNECTOR_ID,
    title: "Lab 3: Sorting Algorithm Benchmark",
    description: "Implement and benchmark three sorting algorithms.",
    dueAt: "2026-07-28T18:00:00.000Z",
    sourceUrl: "https://example.test/courses/cs201/assignments/1002",
    submissionTypes: ["file", "url"],
    classId: "cs201",
    className: "CS 201",
    requiresExternalCapture: true,
    instructions:
      "Implement quicksort, mergesort, and heapsort. Benchmark each across input " +
      "sizes from 1k to 1M elements and produce a short report with a chart. Submit " +
      "your source archive and a link to your hosted results dashboard.",
    pointsPossible: 50,
    allowedExtensions: ["zip", "tar.gz"],
    extra: { module: "Unit 2 — Complexity" },
  },
];

const SUBMISSIONS: Submission[] = [
  {
    id: "s-2001",
    assignmentId: "a-1002",
    connectorId: CONNECTOR_ID,
    status: "graded",
    submittedAt: "2026-07-26T14:22:00.000Z",
    text: "Final submission. Benchmarks run on an M-series laptop, 3 trials averaged.",
    url: "https://example.test/students/dashboards/sorting-benchmark",
    files: [
      {
        name: "sorting-lab.zip",
        url: "https://example.test/files/sorting-lab.zip",
        mimeType: "application/zip",
        size: 48213,
      },
      {
        name: "report.pdf",
        url: "https://example.test/files/report.pdf",
        mimeType: "application/pdf",
        size: 105442,
      },
    ],
    score: 47,
    extra: { rubric: "Correctness 20/20, Analysis 17/20, Style 10/10" },
  },
];

function svgScreenshot(title: string, subtitle: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="640" viewBox="0 0 1024 640">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f172a"/>
      <stop offset="1" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="640" fill="url(#bg)"/>
  <rect x="48" y="48" width="928" height="72" rx="12" fill="#334155"/>
  <circle cx="84" cy="84" r="10" fill="#f87171"/>
  <circle cx="116" cy="84" r="10" fill="#fbbf24"/>
  <circle cx="148" cy="84" r="10" fill="#34d399"/>
  <text x="200" y="92" font-family="ui-sans-serif, system-ui" font-size="22" fill="#e2e8f0">${title}</text>
  <text x="64" y="200" font-family="ui-sans-serif, system-ui" font-size="40" font-weight="700" fill="#f8fafc">${subtitle}</text>
  <rect x="64" y="248" width="600" height="16" rx="8" fill="#475569"/>
  <rect x="64" y="284" width="820" height="16" rx="8" fill="#475569"/>
  <rect x="64" y="320" width="720" height="16" rx="8" fill="#475569"/>
  <rect x="64" y="392" width="416" height="180" rx="12" fill="#1d4ed8" opacity="0.35"/>
  <rect x="512" y="392" width="416" height="180" rx="12" fill="#059669" opacity="0.35"/>
  <text x="64" y="612" font-family="ui-monospace, monospace" font-size="16" fill="#94a3b8">captured by ${CONNECTOR_NAME}</text>
</svg>`;
}

class DummyConnector implements Connector {
  readonly id = CONNECTOR_ID;
  readonly name = CONNECTOR_NAME;

  async authenticate(credentials: AuthCredentials): Promise<AuthResult> {
    // The dummy connector accepts anything; it just echoes an account name so
    // the hub can show a "connected as" label. A real connector would validate.
    const account =
      (typeof credentials.username === "string" && credentials.username) ||
      (typeof credentials.email === "string" && credentials.email) ||
      "demo-user";
    return { success: true, accountName: String(account) };
  }

  async listCourses(): Promise<Course[]> {
    return COURSES;
  }

  async listAssignments(): Promise<Assignment[]> {
    return ASSIGNMENTS.map(stripDetail);
  }

  async getAssignment(id: string): Promise<AssignmentDetail> {
    const found = ASSIGNMENTS.find((a) => a.id === id);
    if (!found) throw new Error(`Unknown assignment: ${id}`);
    return found;
  }

  async listSubmissions(assignmentId: string): Promise<Submission[]> {
    return SUBMISSIONS.filter((s) => s.assignmentId === assignmentId);
  }

  async getSubmission(assignmentId: string, submissionId: string): Promise<Submission> {
    const found = SUBMISSIONS.find(
      (s) => s.assignmentId === assignmentId && s.id === submissionId
    );
    if (!found) throw new Error(`Unknown submission: ${submissionId}`);
    return found;
  }

  async captureSubmission(assignmentId: string): Promise<CaptureResult> {
    const assignment = ASSIGNMENTS.find((a) => a.id === assignmentId);
    if (!assignment) throw new Error(`Unknown assignment: ${assignmentId}`);

    // Fallback path — the hub normally uses runDummyCapture with live progress.
    await new Promise((resolve) => setTimeout(resolve, 400));

    const capturedAt = new Date().toISOString();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `capture-${assignmentId}-`));
    fs.mkdirSync(path.join(dir, "screenshots"), { recursive: true });

    const shotA = path.join(dir, "screenshots", "01-assignment.svg");
    const shotB = path.join(dir, "screenshots", "02-submission.svg");
    fs.writeFileSync(shotA, svgScreenshot("Assignment", assignment.title));
    fs.writeFileSync(shotB, svgScreenshot("Submission", "Captured submission detail"));

    const source = assignment.sourceUrl ?? "https://example.test/assignment";
    const reportPath = path.join(dir, "report.md");
    fs.writeFileSync(
      reportPath,
      [
        `# ${assignment.title}`,
        "",
        "## Requirements",
        "",
        assignment.instructions ?? assignment.description ?? "",
        "",
        `![Assignment](screenshots/01-assignment.svg)`,
        "",
        "## Submission",
        "",
        `- Channel: ${(assignment.submissionTypes[0] ?? "file").replace(/_/g, " ")}`,
        `- Source: [${source}](${source})`,
        "",
        `![Submission](screenshots/02-submission.svg)`,
        "",
        "## What to do",
        "",
        `1. Open the [assignment page](${source}).`,
        "2. Complete the deliverables.",
        "3. Submit via the channel above.",
        "",
      ].join("\n"),
    );

    const metaFile = path.join(dir, "metadata.json");
    const metadata = {
      assignmentId,
      connectorId: CONNECTOR_ID,
      capturedAt,
      method: "computer_use" as const,
      extra: { simulated: true },
    };
    fs.writeFileSync(metaFile, JSON.stringify(metadata, null, 2));

    return {
      path: dir,
      metadata,
      files: [reportPath, metaFile],
      screenshots: [shotA, shotB],
      summary: `Simulated capture of "${assignment.title}"`,
    };
  }
}

function stripDetail(a: AssignmentDetail): Assignment {
  const { instructions, pointsPossible, allowedExtensions, extra, ...base } = a;
  void instructions;
  void pointsPossible;
  void allowedExtensions;
  void extra;
  return base;
}

export const factory: ConnectorFactory = {
  create(): Connector {
    return new DummyConnector();
  },
};

export default factory;
