import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("gated nflverse refresh workflow", () => {
  it("shares a manually dispatchable and non-top-of-hour scheduled import behind an explicit gate", () => {
    const workflow = source(".github/workflows/refresh-nflverse-stats.yml");

    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("cron: '17 */6 * * *'");
    expect(workflow).toContain("vars.NFLVERSE_LIVE_IMPORT_ENABLED == 'true'");
    expect(workflow).toContain("concurrency:");
    expect(workflow).toContain("npm ci");
    expect(workflow).toContain("npm run import:nflverse-stats");
  });

  it("scopes server credentials to the import step and uses repository configuration for the season", () => {
    const workflow = source(".github/workflows/refresh-nflverse-stats.yml");

    expect(workflow).toContain("SUPABASE_URL: ${{ secrets.SUPABASE_URL }}");
    expect(workflow).toContain("SUPABASE_SECRET_KEY: ${{ secrets.SUPABASE_SECRET_KEY }}");
    expect(workflow).toContain("NFL_STATS_SEASON: ${{ vars.NFL_STATS_SEASON }}");
    expect(workflow).not.toContain("NEXT_PUBLIC_SUPABASE");
  });

  it("has bounded execution and least-privilege permissions", () => {
    const workflow = source(".github/workflows/refresh-nflverse-stats.yml");

    expect(workflow).toContain("contents: read");
    expect(workflow).toContain("timeout-minutes: 20");
    expect(workflow).toContain("persist-credentials: false");
  });
});
