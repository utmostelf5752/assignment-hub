/** Canvas-specific credential shape expected by the connector. */
export interface CanvasCredentials {
  canvasApiUrl: string;
  canvasApiToken: string;
  /** Optional: limit to a single course. If omitted, all active enrollments are used. */
  courseId?: string;
}

export interface CanvasCourse {
  id: number;
  name: string;
  course_code: string;
}

export interface CanvasAssignment {
  id: number;
  course_id: number;
  name: string;
  description?: string;
  due_at?: string;
  html_url?: string;
  submission_types: string[];
  points_possible?: number;
  allowed_extensions?: string[];
  external_tool_tag_attributes?: {
    url?: string;
    new_tab?: boolean;
  };
}

export interface CanvasFile {
  id: number;
  display_name: string;
  url: string;
  content_type?: string;
  size?: number;
}

export interface CanvasSubmission {
  id: number;
  assignment_id: number;
  user_id: number;
  workflow_state: string;
  submitted_at?: string;
  body?: string;
  url?: string;
  score?: number;
  late?: boolean;
  attachments?: CanvasFile[];
}

export interface CanvasUser {
  id: number;
  name: string;
  short_name?: string;
}

export type BrowserCaptureType = "external_tool" | "online_url";

export interface BrowserCaptureOptions {
  type: BrowserCaptureType;
  outputDir: string;
}

export interface BrowserCaptureResult {
  contentPath?: string;
  screenshots: string[];
  files: string[];
  summary: string;
  blocked?: boolean;
  blockerReason?: string;
}

export interface ComputerUseCaptureResult {
  contentPath?: string;
  screenshots: string[];
  files: string[];
  summary: string;
  blocked?: boolean;
  blockerReason?: string;
}

/** Abstraction for browser automation (backed by cursor-ide-browser MCP in Cursor). */
export interface BrowserAutomationClient {
  navigate(url: string): Promise<void>;
  waitForLoad(timeoutMs?: number): Promise<void>;
  takeScreenshot(outputPath: string): Promise<void>;
  extractPageText(): Promise<string>;
  detectLoginPrompt(): Promise<boolean>;
  evaluateScript<T>(script: string): Promise<T>;
}
