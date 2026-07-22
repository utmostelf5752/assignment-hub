/**
 * Manual test script for the Canvas connector.
 *
 * Usage:
 *   CANVAS_API_URL=https://yourschool.instructure.com/api/v1 \
 *   CANVAS_API_TOKEN=your-token \
 *   npx tsx packages/canvas-connector/test-manual.ts
 *
 * Optional:
 *   CANVAS_COURSE_ID=12345  — limit to a single course
 */

import { createCanvasConnector } from "./src/index";

async function main(): Promise<void> {
  const apiUrl = process.env.CANVAS_API_URL;
  const apiToken = process.env.CANVAS_API_TOKEN;
  const courseId = process.env.CANVAS_COURSE_ID;

  if (!apiUrl || !apiToken) {
    console.error("Missing required environment variables:");
    console.error("  CANVAS_API_URL  — e.g. https://canvas.instructure.com/api/v1");
    console.error("  CANVAS_API_TOKEN — your Canvas API access token");
    process.exit(1);
  }

  const connector = createCanvasConnector();

  console.log("Authenticating with Canvas...");
  const auth = await connector.authenticate({
    canvasApiUrl: apiUrl,
    canvasApiToken: apiToken,
    ...(courseId ? { courseId } : {}),
  });

  if (!auth.success) {
    console.error("Authentication failed:", auth.error);
    process.exit(1);
  }

  console.log(`Authenticated as: ${auth.accountName}`);
  console.log("\nListing assignments...\n");

  const assignments = await connector.listAssignments();

  if (assignments.length === 0) {
    console.log("No assignments found.");
    return;
  }

  for (const assignment of assignments) {
    const due = assignment.dueAt
      ? new Date(assignment.dueAt).toLocaleDateString()
      : "no due date";
    const capture = assignment.requiresExternalCapture ? " [external capture]" : "";
    console.log(`  • ${assignment.title} (due: ${due})${capture}`);
    console.log(`    id: ${assignment.id}`);
    if (assignment.sourceUrl) {
      console.log(`    url: ${assignment.sourceUrl}`);
    }
  }

  console.log(`\nTotal: ${assignments.length} assignment(s)`);
}

main().catch((error) => {
  console.error("Error:", error instanceof Error ? error.message : error);
  process.exit(1);
});
