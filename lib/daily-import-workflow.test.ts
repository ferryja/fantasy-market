import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const workflowPath = resolve(
  process.cwd(),
  ".github/workflows/daily-sleeper-import.yml",
);

function readWorkflow() {
  return readFileSync(workflowPath, "utf8");
}

describe("daily Sleeper import workflow", () => {
  it("supports manual and daily scheduled runs", () => {
    const workflow = readWorkflow();

    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("cron: \"17 10 * * *\"");
  });

  it("runs the importer with repository secrets and visible logs", () => {
    const workflow = readWorkflow();

    expect(workflow).toContain("npm run import:sleeper");
    expect(workflow).toContain("SUPABASE_URL: ${{ secrets.SUPABASE_URL }}");
    expect(workflow).toContain(
      "SUPABASE_SECRET_KEY: ${{ secrets.SUPABASE_SECRET_KEY }}",
    );
    expect(workflow).toContain("NFL_SEASON: ${{ secrets.NFL_SEASON }}");
  });

  it("uses a pinned Node runtime and least-privilege repository access", () => {
    const workflow = readWorkflow();

    expect(workflow).toContain("node-version: 22");
    expect(workflow).toContain("contents: read");
    expect(workflow).toContain("npm ci");
    expect(workflow).toContain("timeout-minutes: 15");
  });
});
