import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function read(relativePath: string) {
  return readFileSync(resolve(process.cwd(), relativePath), "utf8");
}

describe("daily Underdog import delivery", () => {
  it("registers the append-only Underdog half-PPR source", () => {
    const migration = read(
      "supabase/migrations/202607240004_add_underdog_half_ppr_source.sql",
    );

    expect(migration).toContain("'underdog-half-ppr'");
    expect(migration).toContain("'underdog'");
    expect(migration).toContain("'half_ppr'");
    expect(migration).toContain("on conflict (slug) do update");
  });

  it("supports manual and daily hosted runs with existing Supabase secrets", () => {
    const workflow = read(".github/workflows/daily-underdog-import.yml");

    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain('cron: "47 10 * * *"');
    expect(workflow).toContain("npm run import:underdog");
    expect(workflow).toContain("SUPABASE_URL: ${{ secrets.SUPABASE_URL }}");
    expect(workflow).toContain(
      "SUPABASE_SECRET_KEY: ${{ secrets.SUPABASE_SECRET_KEY }}",
    );
    expect(workflow).toContain("NFL_SEASON: ${{ secrets.NFL_SEASON }}");
    expect(workflow).toContain("node-version: 22");
    expect(workflow).toContain("contents: read");
    expect(workflow).toContain("timeout-minutes: 15");
  });

  it("exposes an npm import command", () => {
    expect(read("package.json")).toContain(
      '"import:underdog": "tsx scripts/import-underdog-adp.ts"',
    );
  });
});
