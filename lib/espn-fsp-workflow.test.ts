import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function readProjectFile(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("daily espn-fsp import automation", () => {
  it("defines a dedicated importer command", () => {
    const packageJson = JSON.parse(readProjectFile("package.json")) as {
      scripts: Record<string, string>;
    };

    expect(packageJson.scripts["import:espn-fsp"]).toBe(
      "tsx scripts/import-fantasy-six-pack-espn-adp.ts",
    );
  });

  it("keeps hosted verification manual until automated access is available", () => {
    const workflow = readProjectFile(
      ".github/workflows/manual-espn-fsp-import.yml",
    );

    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toContain("schedule:");
    expect(workflow).not.toContain("cron:");
    expect(workflow).toContain("npm run import:espn-fsp");
    expect(workflow).toContain("SUPABASE_URL: ${{ secrets.SUPABASE_URL }}");
    expect(workflow).toContain(
      "SUPABASE_SECRET_KEY: ${{ secrets.SUPABASE_SECRET_KEY }}",
    );
    expect(workflow).toContain("NFL_SEASON: ${{ secrets.NFL_SEASON }}");
    expect(workflow).toContain("permissions:\n  contents: read");
    expect(workflow).toContain("cancel-in-progress: false");
  });
});
