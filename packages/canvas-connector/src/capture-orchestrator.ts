import * as fs from "fs";
import * as path from "path";
import type {
  CaptureMetadata,
  CaptureResult,
  SubmissionFile,
} from "@assignment-hub/plugin-api";
import { CanvasApiClient } from "./canvas-api";
import type { CanvasAssignment, CanvasFile, CanvasSubmission } from "./types";
import {
  captureBrowser,
  McpBrowserAutomationClient,
  UnconfiguredBrowserClient,
} from "./capture-browser";
import { captureComputerUse } from "./capture-computer-use";
import type { BrowserAutomationClient } from "./types";

const CONNECTOR_ID = "canvas";

export interface CaptureOrchestratorOptions {
  workspaceRoot: string;
  courseId: string | number;
  browserClient?: BrowserAutomationClient;
  /** MCP tool caller for cursor-ide-browser (creates McpBrowserAutomationClient). */
  mcpToolCaller?: (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<unknown>;
}

export class CaptureOrchestrator {
  constructor(
    private readonly api: CanvasApiClient,
    private readonly options: CaptureOrchestratorOptions,
  ) {}

  async captureSubmission(assignmentId: string): Promise<CaptureResult> {
    const courseId = this.options.courseId;
    const assignment = await this.api.getAssignment(courseId, assignmentId);
    const submission = await this.api.getSubmission(courseId, assignmentId, "self");
    const outputDir = this.captureDir(courseId, assignmentId);

    fs.mkdirSync(outputDir, { recursive: true });
    fs.mkdirSync(path.join(outputDir, "files"), { recursive: true });

    const browser = this.resolveBrowserClient();
    let result: CaptureResult;

    if (assignment.submission_types.includes("external_tool")) {
      const launchUrl = assignment.external_tool_tag_attributes?.url;
      result = await this.captureViaBrowser(
        assignment,
        submission,
        launchUrl ?? assignment.html_url ?? "",
        "external_tool",
        outputDir,
        browser,
      );
    } else if (submission?.url) {
      result = await this.captureViaBrowser(
        assignment,
        submission,
        submission.url,
        "online_url",
        outputDir,
        browser,
      );
    } else if (submission?.body) {
      result = await this.captureApiText(assignment, submission, outputDir);
    } else if (submission?.attachments && submission.attachments.length > 0) {
      result = await this.captureApiFiles(assignment, submission, outputDir);
    } else {
      result = await this.captureViaComputerUse(assignment, outputDir);
    }

    // If browser capture failed, fall back to computer-use
    if (
      result.metadata.method === "browser" &&
      result.metadata.extra?.blocked
    ) {
      const fallback = await this.captureViaComputerUse(
        assignment,
        outputDir,
      );
      if (!fallback.metadata.extra?.blocked) {
        return fallback;
      }
    }

    return result;
  }

  private resolveBrowserClient(): BrowserAutomationClient {
    if (this.options.browserClient) {
      return this.options.browserClient;
    }
    if (this.options.mcpToolCaller) {
      return new McpBrowserAutomationClient(this.options.mcpToolCaller);
    }
    return new UnconfiguredBrowserClient();
  }

  private async captureViaBrowser(
    assignment: CanvasAssignment,
    submission: CanvasSubmission,
    url: string,
    type: "external_tool" | "online_url",
    outputDir: string,
    browser: BrowserAutomationClient,
  ): Promise<CaptureResult> {
    const browserResult = await captureBrowser(url, { type, outputDir }, browser);

    const metadata = this.buildMetadata(assignment.id, "browser", {
      submissionId: submission.id,
      url,
      blocked: browserResult.blocked,
      blockerReason: browserResult.blockerReason,
    });

    this.writeMetadata(outputDir, metadata);

    return {
      path: outputDir,
      metadata,
      files: browserResult.files,
      screenshots: browserResult.screenshots,
      summary: browserResult.summary,
    };
  }

  private async captureApiText(
    assignment: CanvasAssignment,
    submission: CanvasSubmission,
    outputDir: string,
  ): Promise<CaptureResult> {
    const contentPath = path.join(outputDir, "content.md");
    const text = submission.body ?? "";
    fs.writeFileSync(contentPath, text, "utf-8");

    const metadata = this.buildMetadata(assignment.id, "api", {
      submissionId: submission.id,
      contentType: "text",
    });
    this.writeMetadata(outputDir, metadata);

    return {
      path: outputDir,
      metadata,
      files: [],
      screenshots: [],
      summary: `Captured text submission (${text.length} chars).`,
    };
  }

  private async captureApiFiles(
    assignment: CanvasAssignment,
    submission: CanvasSubmission,
    outputDir: string,
  ): Promise<CaptureResult> {
    const filesDir = path.join(outputDir, "files");
    const downloaded: string[] = [];

    for (const file of submission.attachments ?? []) {
      const dest = path.join(filesDir, sanitizeFilename(file.display_name));
      await this.api.downloadFile(file, dest);
      downloaded.push(dest);
    }

    const summaryLines = downloaded.map((f) => `- ${path.basename(f)}`);
    const contentPath = path.join(outputDir, "content.md");
    fs.writeFileSync(
      contentPath,
      `# ${assignment.name}\n\nDownloaded files:\n${summaryLines.join("\n")}\n`,
      "utf-8",
    );

    const metadata = this.buildMetadata(assignment.id, "api", {
      submissionId: submission.id,
      contentType: "files",
      fileCount: downloaded.length,
    });
    this.writeMetadata(outputDir, metadata);

    return {
      path: outputDir,
      metadata,
      files: downloaded,
      screenshots: [],
      summary: `Downloaded ${downloaded.length} file(s) via Canvas API.`,
    };
  }

  private async captureViaComputerUse(
    assignment: CanvasAssignment,
    outputDir: string,
  ): Promise<CaptureResult> {
    const url = assignment.html_url ?? "";
    const computerResult = await captureComputerUse(url, { outputDir });

    const metadata = this.buildMetadata(assignment.id, "computer_use", {
      url,
      blocked: computerResult.blocked,
      blockerReason: computerResult.blockerReason,
    });
    this.writeMetadata(outputDir, metadata);

    return {
      path: outputDir,
      metadata,
      files: computerResult.files,
      screenshots: computerResult.screenshots,
      summary: computerResult.summary,
    };
  }

  private captureDir(
    courseId: string | number,
    assignmentId: string,
  ): string {
    return path.join(
      this.options.workspaceRoot,
      "canvas-captures",
      String(courseId),
      assignmentId,
    );
  }

  private buildMetadata(
    assignmentId: number,
    method: CaptureMetadata["method"],
    extra?: Record<string, unknown>,
  ): CaptureMetadata {
    return {
      assignmentId: String(assignmentId),
      connectorId: CONNECTOR_ID,
      capturedAt: new Date().toISOString(),
      method,
      extra,
    };
  }

  private writeMetadata(outputDir: string, metadata: CaptureMetadata): void {
    fs.writeFileSync(
      path.join(outputDir, "metadata.json"),
      JSON.stringify(metadata, null, 2),
      "utf-8",
    );
  }
}

function sanitizeFilename(name: string): string {
  return name.replace(/[/\\?%*:|"<>]/g, "_");
}

/** Map Canvas file attachments to plugin API SubmissionFile shape. */
export function mapCanvasFiles(files: CanvasFile[] = []): SubmissionFile[] {
  return files.map((file) => ({
    name: file.display_name,
    url: file.url,
    mimeType: file.content_type,
    size: file.size,
  }));
}

/** Map Canvas workflow_state to plugin API submission status. */
export function mapSubmissionStatus(
  workflowState: string,
  late?: boolean,
): "missing" | "submitted" | "graded" | "late" {
  if (workflowState === "graded") return "graded";
  if (workflowState === "submitted") return late ? "late" : "submitted";
  return "missing";
}
