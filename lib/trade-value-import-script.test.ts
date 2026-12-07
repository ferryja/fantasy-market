import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("trade-value refresh automation", () => {
  it("exposes a manual import command that uses the server-only repository", () => {
    const packageJson = source("package.json");
    const script = source("scripts/import-trade-values.ts");

    expect(packageJson).toContain('"import:trade-values": "tsx scripts/import-trade-values.ts"');
    expect(script).toContain("loadEnvConfig(process.cwd())");
    expect(script).toContain("createSupabaseTradeValueRepository");
    expect(script).toContain("importTradeValueSnapshot");
    expect(script).toContain("NFL_SEASON");
  });

  it("schedules the same command daily in GitHub Actions with existing secrets", () => {
    const workflow = source(".github/workflows/daily-trade-value-import.yml");

    expect(workflow).toContain('cron: "37 10 * * *"');
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("run: npm run import:trade-values");
    expect(workflow).toContain("SUPABASE_URL: ${{ secrets.SUPABASE_URL }}");
    expect(workflow).toContain("SUPABASE_SECRET_KEY: ${{ secrets.SUPABASE_SECRET_KEY }}");
    expect(workflow).toContain("NFL_SEASON: ${{ secrets.NFL_SEASON }}");
  });
});
