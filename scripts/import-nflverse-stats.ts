import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());

  const season = Number(process.env.NFL_STATS_SEASON ?? "2025");
  if (!Number.isInteger(season) || season < 2000 || season > 2100) {
    throw new Error("NFL_STATS_SEASON must be an integer between 2000 and 2100");
  }

  const [sourceModule, importModule, supabaseModule] = await Promise.all([
    import("../lib/nflverse-stats-source"),
    import("../lib/nflverse-stats-import"),
    import("../lib/supabase"),
  ]);
  const data = await sourceModule.loadNflverseSeasonData(season);
  if (data.weekly.length === 0) {
    console.log(`nflverse returned no player-game rows; skipped import for ${season}`);
    return;
  }
  const client = supabaseModule.createSupabaseServerClient();
  const repository = supabaseModule.createSupabaseStatsRepository(client);
  const result = await importModule.importNflverseStatsFromData(data, repository);

  console.log(
    `Imported ${result.gameRows} nflverse player-game rows and ${result.seasonRows} season rows for ${season} in run ${result.importRunId}`,
  );
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
