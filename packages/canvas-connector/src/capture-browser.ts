import * as fs from "fs";
import * as path from "path";
import type {
  BrowserAutomationClient,
  BrowserCaptureOptions,
  BrowserCaptureResult,
} from "./types";

const LOGIN_INDICATORS = [
  "sign in",
  "log in",
  "login",
  "oauth",
  "authenticate",
  "enter your password",
  "google account",
];

/**
 * Default browser client that reports MCP is required.
 * Inject a real BrowserAutomationClient when running inside Cursor.
 */
export class UnconfiguredBrowserClient implements BrowserAutomationClient {
  async navigate(): Promise<void> {
    throw new Error(
      "Browser automation requires the cursor-ide-browser MCP server. " +
        "Run capture from Cursor or inject a BrowserAutomationClient.",
    );
  }

  async waitForLoad(): Promise<void> {
    throw new Error("Browser automation not configured.");
  }

  async takeScreenshot(): Promise<void> {
    throw new Error("Browser automation not configured.");
  }

  async extractPageText(): Promise<string> {
    throw new Error("Browser automation not configured.");
  }

  async detectLoginPrompt(): Promise<boolean> {
    return false;
  }

  async evaluateScript<T>(): Promise<T> {
    throw new Error("Browser automation not configured.");
  }
}

/**
 * Browser automation capture helper.
 *
 * Designed to work with cursor-ide-browser MCP tools when a
 * BrowserAutomationClient is injected. The client should wrap calls to
 * browser_navigate, browser_snapshot, browser_take_screenshot, browser_cdp, etc.
 */
export async function captureBrowser(
  url: string,
  options: BrowserCaptureOptions,
  browser: BrowserAutomationClient = new UnconfiguredBrowserClient(),
): Promise<BrowserCaptureResult> {
  if (!url) {
    return {
      screenshots: [],
      files: [],
      summary: "No URL available for browser capture.",
      blocked: true,
      blockerReason: "Missing launch URL for external tool submission.",
    };
  }

  fs.mkdirSync(options.outputDir, { recursive: true });
  const screenshots: string[] = [];
  const files: string[] = [];

  try {
    await browser.navigate(url);
    await browser.waitForLoad(30_000);

    if (await browser.detectLoginPrompt()) {
      const screenshotPath = path.join(options.outputDir, "login-blocker.png");
      await browser.takeScreenshot(screenshotPath);
      screenshots.push(screenshotPath);

      return {
        screenshots,
        files,
        summary:
          "Login or OAuth prompt detected. Manual authentication required before capture can continue.",
        blocked: true,
        blockerReason:
          "A login prompt appeared. Complete authentication manually, then retry capture.",
      };
    }

    const screenshotPath = path.join(options.outputDir, "screenshot.png");
    await browser.takeScreenshot(screenshotPath);
    screenshots.push(screenshotPath);

    let text = await browser.extractPageText();

    // For Google Docs / Assignments, try to get richer content via CDP
    if (options.type === "external_tool" || url.includes("docs.google.com")) {
      try {
        const docText = await browser.evaluateScript<string>(`
          (() => {
            const editor = document.querySelector('.kix-appview-editor');
            if (editor) return editor.innerText;
            const body = document.body;
            return body ? body.innerText : '';
          })()
        `);
        if (docText && docText.length > text.length) {
          text = docText;
        }
      } catch {
        // Fall back to snapshot text
      }
    }

    const ext = text.includes("#") || text.includes("**") ? "md" : "txt";
    const contentPath = path.join(options.outputDir, `content.${ext}`);
    fs.writeFileSync(contentPath, text, "utf-8");

    return {
      contentPath,
      screenshots,
      files,
      summary: `Captured ${options.type} submission via browser (${text.length} chars of text).`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      screenshots,
      files,
      summary: `Browser capture failed: ${message}`,
      blocked: true,
      blockerReason: message,
    };
  }
}

/** Heuristic login detection from page text. */
export function looksLikeLoginPrompt(text: string): boolean {
  const lower = text.toLowerCase();
  const hits = LOGIN_INDICATORS.filter((indicator) => lower.includes(indicator));
  return hits.length >= 2;
}

/**
 * MCP-backed browser client adapter.
 *
 * Wraps an injected tool-caller (e.g. from Cursor's cursor-ide-browser MCP)
 * into the BrowserAutomationClient interface.
 */
export class McpBrowserAutomationClient implements BrowserAutomationClient {
  private lastSnapshotText = "";

  constructor(
    private readonly callTool: (
      name: string,
      args: Record<string, unknown>,
    ) => Promise<unknown>,
  ) {}

  async navigate(url: string): Promise<void> {
    await this.callTool("browser_navigate", { url });
  }

  async waitForLoad(timeoutMs = 15_000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const snapshot = await this.callTool("browser_snapshot", {});
      const text = JSON.stringify(snapshot);
      if (text.length > 100) {
        this.lastSnapshotText = text;
        return;
      }
      await sleep(1_000);
    }
  }

  async takeScreenshot(outputPath: string): Promise<void> {
    const result = (await this.callTool("browser_take_screenshot", {
      filename: path.basename(outputPath),
    })) as { path?: string; data?: string } | undefined;

    if (result?.path && result.path !== outputPath) {
      fs.copyFileSync(result.path, outputPath);
    } else if (result?.data) {
      fs.writeFileSync(outputPath, Buffer.from(result.data, "base64"));
    }
  }

  async extractPageText(): Promise<string> {
    const snapshot = await this.callTool("browser_snapshot", {});
    return typeof snapshot === "string"
      ? snapshot
      : JSON.stringify(snapshot, null, 2);
  }

  async detectLoginPrompt(): Promise<boolean> {
    const text = this.lastSnapshotText || (await this.extractPageText());
    return looksLikeLoginPrompt(text);
  }

  async evaluateScript<T>(script: string): Promise<T> {
    const result = await this.callTool("browser_cdp", {
      method: "Runtime.evaluate",
      params: { expression: script, returnByValue: true },
    });
    const payload = result as { result?: { value?: T } };
    return payload?.result?.value as T;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
