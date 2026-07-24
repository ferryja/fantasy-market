import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());

  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be an integer in .env.local");
  }

  const [{ importSleeperAdpFormats }, supabaseModule] = await Promise.all([
    import("../lib/adp-import"),
    import("../lib/supabase"),
  ]);

  const client = supabaseModule.createSupabaseServerClient();
  const repository = supabaseModule.createSupabaseAdpRepository(client);
  const results = await importSleeperAdpFormats({
    season,
    scoringFormats: ["half_ppr", "ppr"],
    repository,
  });

  for (const result of results) {
    const label = result.scoringFormat === "half_ppr" ? "half-PPR" : "PPR";
    console.log(
      `Imported ${result.imported} Sleeper ${label} ADP rows at ${result.snapshotAt}`,
    );
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
