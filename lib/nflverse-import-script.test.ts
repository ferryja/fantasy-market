import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, it } from "vitest";

it("provides a season-parameterized nflverse import command", () => {
  const packageJson = JSON.parse(
    readFileSync(resolve(process.cwd(), "package.json"), "utf8"),
  ) as { scripts: Record<string, string> };
  const script = readFileSync(
    resolve(process.cwd(), "scripts/import-nflverse-stats.ts"),
    "utf8",
  );

  expect(packageJson.scripts["import:nflverse-stats"]).toBe(
    "tsx scripts/import-nflverse-stats.ts",
  );
  expect(script).toContain("NFL_STATS_SEASON");
  expect(script).toContain("loadNflverseSeasonData");
  expect(script).toContain("importNflverseStatsFromData");
  expect(script).toContain("createSupabaseStatsRepository");
  expect(script).toContain("nflverse returned no player-game rows; skipped import");
});
