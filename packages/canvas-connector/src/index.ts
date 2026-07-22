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
import { CanvasApiClient, CanvasApiError } from "./canvas-api";
import {
  CaptureOrchestrator,
  mapCanvasFiles,
  mapSubmissionStatus,
} from "./capture-orchestrator";
import type { CanvasAssignment, CanvasCredentials, CanvasCourse } from "./types";

const CONNECTOR_ID = "canvas";

function parseCredentials(credentials: AuthCredentials): CanvasCredentials {
  const apiUrl = credentials.canvasApiUrl;
  const apiToken = credentials.canvasApiToken;

  if (typeof apiUrl !== "string" || !apiUrl.trim()) {
    throw new Error("Missing required credential: canvasApiUrl");
  }
  if (typeof apiToken !== "string" || !apiToken.trim()) {
    throw new Error("Missing required credential: canvasApiToken");
  }

  return {
    canvasApiUrl: apiUrl.trim(),
    canvasApiToken: apiToken.trim(),
    courseId:
      typeof credentials.courseId === "string"
        ? credentials.courseId
        : undefined,
  };
}

function resolveWorkspaceRoot(): string {
  if (process.env.ASSIGNMENT_HUB_WORKSPACE) {
    return process.env.ASSIGNMENT_HUB_WORKSPACE;
  }
  // Default: <repo-root>/workspace
  return path.resolve(__dirname, "..", "..", "..", "workspace");
}

function assignmentKey(courseId: number | string, assignmentId: number): string {
  return `${courseId}:${assignmentId}`;
}

function parseAssignmentKey(id: string): { courseId: string; assignmentId: string } {
  const [courseId, assignmentId] = id.split(":");
  if (!courseId || !assignmentId) {
    throw new Error(
      `Invalid assignment id "${id}". Expected format "<courseId>:<assignmentId>".`,
    );
  }
  return { courseId, assignmentId };
}

export class CanvasConnector implements Connector {
  readonly id = CONNECTOR_ID;
  readonly name = "Canvas LMS";

  private api: CanvasApiClient | null = null;
  private credentials: CanvasCredentials | null = null;
  private courses: CanvasCourse[] = [];
  private accountName: string | undefined;

  async authenticate(credentials: AuthCredentials): Promise<AuthResult> {
    try {
      this.credentials = parseCredentials(credentials);
      this.api = CanvasApiClient.fromCredentials(this.credentials);

      const user = await this.api.validateToken();
      this.accountName = user.name;

      const allCourses = await this.api.listCourses();
      this.courses = this.credentials.courseId
        ? allCourses.filter((c) => String(c.id) === this.credentials!.courseId)
        : allCourses;

      if (this.courses.length === 0) {
        return {
          success: false,
          error: "No active course enrollments found.",
        };
      }

      return { success: true, accountName: user.name };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { success: false, error: message };
    }
  }

  async listCourses(): Promise<Course[]> {
    this.requireAuth();
    return this.courses.map((course) => ({
      id: String(course.id),
      name: course.name,
      code: course.course_code || undefined,
    }));
  }

  async listAssignments(): Promise<Assignment[]> {
    this.requireAuth();
    const assignments: Assignment[] = [];

    for (const course of this.courses) {
      const courseAssignments = await this.api!.listAssignments(course.id);
      for (const a of courseAssignments) {
        assignments.push(this.mapAssignment(a, course));
      }
    }

    return assignments.sort((a, b) => {
      const aDue = a.dueAt ? Date.parse(a.dueAt) : Infinity;
      const bDue = b.dueAt ? Date.parse(b.dueAt) : Infinity;
      return aDue - bDue;
    });
  }

  async getAssignment(id: string): Promise<AssignmentDetail> {
    this.requireAuth();
    const { courseId, assignmentId } = parseAssignmentKey(id);
    const course = this.findCourse(courseId);
    const assignment = await this.api!.getAssignment(courseId, assignmentId);

    return {
      ...this.mapAssignment(assignment, course),
      instructions: stripHtml(assignment.description),
      pointsPossible: assignment.points_possible,
      allowedExtensions: assignment.allowed_extensions,
      extra: {
        courseId: assignment.course_id,
        htmlUrl: assignment.html_url,
        externalToolUrl: assignment.external_tool_tag_attributes?.url,
      },
    };
  }

  async listSubmissions(assignmentId: string): Promise<Submission[]> {
    this.requireAuth();
    const { courseId, assignmentId: aId } = parseAssignmentKey(assignmentId);

    try {
      const submissions = await this.api!.listSubmissions(courseId, aId);
      return submissions.map((s) => this.mapSubmission(s, assignmentId));
    } catch (error) {
      // The list-all endpoint requires teacher/TA privileges. For student
      // accounts, fall back to the current user's own submission.
      if (error instanceof CanvasApiError && error.status === 403) {
        const own = await this.api!.getSubmission(courseId, aId, "self");
        return own ? [this.mapSubmission(own, assignmentId)] : [];
      }
      throw error;
    }
  }

  async getSubmission(
    assignmentId: string,
    submissionId: string,
  ): Promise<Submission> {
    this.requireAuth();
    const { courseId, assignmentId: aId } = parseAssignmentKey(assignmentId);
    const userId = submissionId === "self" ? "self" : submissionId;
    const submission = await this.api!.getSubmission(courseId, aId, userId);
    return this.mapSubmission(submission, assignmentId);
  }

  /**
   * Capture is handled by the hub via Codex computer-use (seeded with this
   * assignment's API metadata). Kept for API completeness / fallback tooling.
   */
  async captureSubmission(assignmentId: string): Promise<CaptureResult> {
    this.requireAuth();
    const { courseId } = parseAssignmentKey(assignmentId);

    const orchestrator = new CaptureOrchestrator(this.api!, {
      workspaceRoot: resolveWorkspaceRoot(),
      courseId,
    });

    return orchestrator.captureSubmission(
      parseAssignmentKey(assignmentId).assignmentId,
    );
  }

  private requireAuth(): void {
    if (!this.api || !this.credentials) {
      throw new Error("Not authenticated. Call authenticate() first.");
    }
  }

  private findCourse(courseId: string): CanvasCourse {
    const course = this.courses.find((c) => String(c.id) === courseId);
    if (!course) {
      throw new Error(`Course ${courseId} not found in authenticated enrollments.`);
    }
    return course;
  }

  private mapAssignment(
    assignment: CanvasAssignment,
    course: CanvasCourse,
  ): Assignment {
    const requiresExternalCapture =
      assignment.submission_types.includes("external_tool") ||
      assignment.submission_types.includes("online_url");

    return {
      id: assignmentKey(assignment.course_id, assignment.id),
      connectorId: CONNECTOR_ID,
      title: assignment.name,
      description: stripHtml(assignment.description),
      dueAt: assignment.due_at,
      sourceUrl: assignment.html_url,
      submissionTypes: assignment.submission_types,
      classId: String(course.id),
      className: course.course_code || course.name,
      requiresExternalCapture,
    };
  }

  private mapSubmission(
    submission: {
      id: number;
      workflow_state: string;
      submitted_at?: string;
      body?: string;
      url?: string;
      score?: number;
      late?: boolean;
      attachments?: import("./types").CanvasFile[];
    },
    assignmentId: string,
  ): Submission {
    return {
      id: String(submission.id),
      assignmentId,
      connectorId: CONNECTOR_ID,
      status: mapSubmissionStatus(submission.workflow_state, submission.late),
      submittedAt: submission.submitted_at,
      text: submission.body,
      url: submission.url,
      files: mapCanvasFiles(submission.attachments),
      score: submission.score,
    };
  }
}

export function createCanvasConnector(): CanvasConnector {
  return new CanvasConnector();
}

export const factory: ConnectorFactory = {
  create(): Connector {
    return new CanvasConnector();
  },
};

export default factory;

// Re-exports for advanced usage / testing
export { CanvasApiClient } from "./canvas-api";
export { CaptureOrchestrator } from "./capture-orchestrator";
export {
  captureBrowser,
  McpBrowserAutomationClient,
  UnconfiguredBrowserClient,
} from "./capture-browser";
export { captureComputerUse } from "./capture-computer-use";
export type { CanvasCredentials } from "./types";

function stripHtml(html?: string): string | undefined {
  if (!html) return undefined;
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}
