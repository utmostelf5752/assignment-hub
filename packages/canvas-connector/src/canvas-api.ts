import * as fs from "fs";
import * as path from "path";
import type {
  CanvasAssignment,
  CanvasCourse,
  CanvasCredentials,
  CanvasFile,
  CanvasSubmission,
  CanvasUser,
} from "./types";

export interface CanvasApiConfig {
  apiUrl: string;
  apiToken: string;
}

export class CanvasApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "CanvasApiError";
  }
}

/**
 * Canvas REST API client.
 *
 * Uses direct HTTP calls with the API token. The Canvas MCP server (configured
 * in ~/.cursor/mcp_config.json) is used by Cursor agents; this client is the
 * runtime fallback for the connector when running outside Cursor.
 */
export class CanvasApiClient {
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(config: CanvasApiConfig) {
    this.baseUrl = config.apiUrl.replace(/\/$/, "");
    this.token = config.apiToken;
  }

  static fromCredentials(credentials: CanvasCredentials): CanvasApiClient {
    return new CanvasApiClient({
      apiUrl: credentials.canvasApiUrl,
      apiToken: credentials.canvasApiToken,
    });
  }

  async validateToken(): Promise<CanvasUser> {
    return this.get<CanvasUser>("/users/self");
  }

  async listCourses(): Promise<CanvasCourse[]> {
    return this.getAllPaginated<CanvasCourse>("/courses", {
      enrollment_state: "active",
      per_page: 100,
    });
  }

  async listAssignments(courseId: number | string): Promise<CanvasAssignment[]> {
    return this.getAllPaginated<CanvasAssignment>(
      `/courses/${courseId}/assignments`,
      { per_page: 100 },
    );
  }

  async getAssignment(
    courseId: number | string,
    assignmentId: number | string,
  ): Promise<CanvasAssignment> {
    return this.get<CanvasAssignment>(
      `/courses/${courseId}/assignments/${assignmentId}`,
    );
  }

  async listSubmissions(
    courseId: number | string,
    assignmentId: number | string,
  ): Promise<CanvasSubmission[]> {
    return this.getAllPaginated<CanvasSubmission>(
      `/courses/${courseId}/assignments/${assignmentId}/submissions`,
      { per_page: 100 },
    );
  }

  async getSubmission(
    courseId: number | string,
    assignmentId: number | string,
    userId: number | string = "self",
  ): Promise<CanvasSubmission> {
    return this.get<CanvasSubmission>(
      `/courses/${courseId}/assignments/${assignmentId}/submissions/${userId}`,
      { include: "submission_comments,submission_history" },
    );
  }

  async downloadFile(file: CanvasFile, destPath: string): Promise<string> {
    const response = await fetch(file.url, {
      headers: { Authorization: `Bearer ${this.token}` },
    });

    if (!response.ok) {
      throw new CanvasApiError(
        `Failed to download file ${file.display_name}: ${response.status} ${response.statusText}`,
        response.status,
      );
    }

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(destPath, buffer);
    return destPath;
  }

  private async get<T>(
    endpoint: string,
    params: Record<string, string | number | boolean> = {},
  ): Promise<T> {
    const url = this.buildUrl(endpoint, params);
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new CanvasApiError(
        `Canvas API error (${response.status}): ${body}`,
        response.status,
      );
    }

    return (await response.json()) as T;
  }

  private async getAllPaginated<T>(
    endpoint: string,
    params: Record<string, string | number | boolean> = {},
  ): Promise<T[]> {
    const results: T[] = [];
    let page = 1;

    while (true) {
      const pageResults = await this.get<T[]>(endpoint, {
        ...params,
        page,
        per_page: params.per_page ?? 100,
      });

      if (!pageResults.length) break;
      results.push(...pageResults);
      if (pageResults.length < Number(params.per_page ?? 100)) break;
      page += 1;
    }

    return results;
  }

  private buildUrl(
    endpoint: string,
    params: Record<string, string | number | boolean>,
  ): string {
    const normalizedEndpoint = endpoint.startsWith("/")
      ? endpoint
      : `/${endpoint}`;
    const url = new URL(`${this.baseUrl}${normalizedEndpoint}`);

    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }

    return url.toString();
  }
}
