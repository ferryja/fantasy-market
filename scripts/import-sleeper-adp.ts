import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());

  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be an integer in .env.local");
  }

  const [{ importSleeperAdpSnapshot }, { fetchSleeperAdp }, supabaseModule] =
    await Promise.all([
      import("../lib/adp-import"),
      import("../lib/sleeper-adp"),
      import("../lib/supabase"),
    ]);

  const players = await fetchSleeperAdp({ season });
  const client = supabaseModule.createSupabaseServerClient();
  const repository = supabaseModule.createSupabaseAdpRepository(client);
  const result = await importSleeperAdpSnapshot(players, repository);

  console.log(
    `Imported ${result.imported} Sleeper half-PPR ADP rows at ${result.snapshotAt}`,
  );
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
