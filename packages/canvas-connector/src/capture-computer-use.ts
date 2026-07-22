import { execFile } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { promisify } from "util";
import type { ComputerUseCaptureResult } from "./types";

const execFileAsync = promisify(execFile);

const BROWSER_BUNDLE_IDS = [
  "com.google.Chrome",
  "com.microsoft.edgemac",
  "com.apple.Safari",
  "org.mozilla.firefox",
];

export interface ComputerUseOptions {
  outputDir: string;
  browserBundleId?: string;
}

/**
 * Fallback capture using Orca computer-use CLI.
 * Used when browser MCP automation fails or the target is a desktop app window.
 */
export async function captureComputerUse(
  url: string,
  options: ComputerUseOptions,
): Promise<ComputerUseCaptureResult> {
  fs.mkdirSync(options.outputDir, { recursive: true });
  const screenshots: string[] = [];

  try {
    const bundleId = options.browserBundleId ?? (await detectBrowserApp());
    if (!bundleId) {
      return {
        screenshots,
        files: [],
        summary: "No browser app found for computer-use capture.",
        blocked: true,
        blockerReason:
          "Could not find a supported browser. Install Chrome, Edge, Safari, or Firefox.",
      };
    }

    // Navigate to the URL via address bar
    const state = await orcaComputer([
      "get-app-state",
      "--app",
      bundleId,
      "--restore-window",
      "--json",
    ]);

    const addressBarIndex = findAddressBarIndex(state);
    if (addressBarIndex !== null) {
      await orcaComputer([
        "set-value",
        "--app",
        bundleId,
        "--element-index",
        String(addressBarIndex),
        "--value",
        url,
        "--json",
      ]);
      await orcaComputer(["press-key", "--app", bundleId, "--key", "Return", "--json"]);
      await sleep(3_000);
    }

    const finalState = await orcaComputer([
      "get-app-state",
      "--app",
      bundleId,
      "--restore-window",
      "--json",
    ]);

    const screenshotSrc = extractScreenshotPath(finalState);
    const screenshotDest = path.join(options.outputDir, "screenshot.png");
    if (screenshotSrc && fs.existsSync(screenshotSrc)) {
      fs.copyFileSync(screenshotSrc, screenshotDest);
      screenshots.push(screenshotDest);
    }

    const pageText = extractVisibleText(finalState);
    const contentPath = path.join(options.outputDir, "content.txt");
    fs.writeFileSync(contentPath, pageText, "utf-8");

    if (looksLikeLoginPrompt(pageText)) {
      return {
        contentPath,
        screenshots,
        files: [],
        summary:
          "Login prompt detected during computer-use capture. Manual authentication required.",
        blocked: true,
        blockerReason: "Login or OAuth prompt visible in browser window.",
      };
    }

    return {
      contentPath,
      screenshots,
      files: [],
      summary: `Captured via computer-use (${pageText.length} chars of visible text).`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      screenshots,
      files: [],
      summary: `Computer-use capture failed: ${message}`,
      blocked: true,
      blockerReason: message,
    };
  }
}

async function orcaComputer(args: string[]): Promise<Record<string, unknown>> {
  const { stdout } = await execFileAsync("orca", ["computer", ...args], {
    maxBuffer: 10 * 1024 * 1024,
  });
  return JSON.parse(stdout) as Record<string, unknown>;
}

async function detectBrowserApp(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      "orca",
      ["computer", "list-apps", "--json"],
      { maxBuffer: 5 * 1024 * 1024 },
    );
    const data = JSON.parse(stdout) as {
      apps?: Array<{ bundleId?: string; name?: string }>;
    };
    const apps = data.apps ?? [];

    for (const bundleId of BROWSER_BUNDLE_IDS) {
      if (apps.some((app) => app.bundleId === bundleId)) {
        return bundleId;
      }
    }

    const browser = apps.find((app) =>
      /chrome|safari|firefox|edge/i.test(app.name ?? ""),
    );
    return browser?.bundleId ?? null;
  } catch {
    return null;
  }
}

function findAddressBarIndex(state: Record<string, unknown>): number | null {
  const tree = JSON.stringify(state);
  const match = tree.match(/"role":"AXTextField"[^}]*"description":"[^"]*address[^"]*"[^}]*"index":(\d+)/i);
  if (match) return Number(match[1]);

  const urlField = tree.match(/"role":"AXTextField"[^}]*"index":(\d+)/);
  return urlField ? Number(urlField[1]) : null;
}

function extractScreenshotPath(state: Record<string, unknown>): string | null {
  const screenshot = state.screenshot as { path?: string } | undefined;
  return screenshot?.path ?? null;
}

function extractVisibleText(state: Record<string, unknown>): string {
  const tree = state.tree ?? state.accessibilityTree ?? state;
  return collectTextValues(tree).join("\n").trim();
}

function collectTextValues(node: unknown): string[] {
  if (!node || typeof node !== "object") return [];
  const record = node as Record<string, unknown>;
  const texts: string[] = [];

  if (typeof record.value === "string" && record.value.trim()) {
    texts.push(record.value.trim());
  }
  if (typeof record.title === "string" && record.title.trim()) {
    texts.push(record.title.trim());
  }

  const children = record.children ?? record.elements;
  if (Array.isArray(children)) {
    for (const child of children) {
      texts.push(...collectTextValues(child));
    }
  }

  return texts;
}

function looksLikeLoginPrompt(text: string): boolean {
  const lower = text.toLowerCase();
  const indicators = ["sign in", "log in", "login", "password", "google account"];
  return indicators.filter((i) => lower.includes(i)).length >= 2;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
