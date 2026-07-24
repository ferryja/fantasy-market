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

  it("runs once daily on GitHub with manual dispatch and server secrets", () => {
    const workflow = readProjectFile(
      ".github/workflows/daily-espn-fsp-import.yml",
    );

    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain('cron: "37 10 * * *"');
    expect(workflow.match(/cron:/g)).toHaveLength(1);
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
