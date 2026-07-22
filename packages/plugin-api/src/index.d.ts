/**
 * Shared plugin API for the Assignment Hub.
 *
 * Connectors implement this interface so the macOS hub can list assignments,
 * view submissions, and capture submission content without knowing any
 * connector-specific details.
 */
export interface AuthCredentials {
    /** Connector-defined credentials shape. The hub stores this as an opaque object. */
    [key: string]: unknown;
}
export interface AuthResult {
    success: boolean;
    error?: string;
    accountName?: string;
}
export interface Assignment {
    id: string;
    connectorId: string;
    title: string;
    description?: string;
    dueAt?: string;
    sourceUrl?: string;
    submissionTypes: string[];
    /** True if the connector requires browser automation or computer-use to capture. */
    requiresExternalCapture?: boolean;
}
export interface AssignmentDetail extends Assignment {
    instructions?: string;
    pointsPossible?: number;
    allowedExtensions?: string[];
    extra?: Record<string, unknown>;
}
export interface SubmissionFile {
    name: string;
    url: string;
    mimeType?: string;
    size?: number;
}
export interface Submission {
    id: string;
    assignmentId: string;
    connectorId: string;
    status: "missing" | "submitted" | "graded" | "late";
    submittedAt?: string;
    text?: string;
    url?: string;
    files: SubmissionFile[];
    score?: number;
    extra?: Record<string, unknown>;
}
export interface CaptureResult {
    /** Local path to the captured artifact directory. */
    path: string;
    metadata: CaptureMetadata;
    /** Paths to any downloaded files. */
    files: string[];
    /** Paths to any screenshots taken during capture. */
    screenshots: string[];
    /** Plain-text summary of what was captured. */
    summary: string;
}
export interface CaptureMetadata {
    assignmentId: string;
    connectorId: string;
    capturedAt: string;
    method: "api" | "browser" | "computer_use" | "manual";
    extra?: Record<string, unknown>;
}
export interface Connector {
    id: string;
    name: string;
    authenticate(credentials: AuthCredentials): Promise<AuthResult>;
    listAssignments(): Promise<Assignment[]>;
    getAssignment(id: string): Promise<AssignmentDetail>;
    listSubmissions(assignmentId: string): Promise<Submission[]>;
    getSubmission(assignmentId: string, submissionId: string): Promise<Submission>;
    /**
     * Capture the submission content for an assignment.
     * Returns a local directory containing files, screenshots, and metadata.
     */
    captureSubmission(assignmentId: string): Promise<CaptureResult>;
}
export interface ConnectorFactory {
    create(): Connector;
}
