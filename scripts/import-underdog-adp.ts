import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());

  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be an integer in .env.local");
  }

  const [underdogModule, importModule, supabaseModule] = await Promise.all([
    import("../lib/underdog-adp"),
    import("../lib/adp-import"),
    import("../lib/supabase"),
  ]);

  const entries = await underdogModule.fetchUnderdogAdp({ season });
  const client = supabaseModule.createSupabaseServerClient();
  const repository = supabaseModule.createSupabaseAdpRepository(client);
  const result = await importModule.importUnderdogAdpSnapshot(
    entries,
    repository,
  );

  console.log(
    `Imported ${result.imported} Underdog Half-PPR ADP rows at ${result.snapshotAt}`,
  );
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
