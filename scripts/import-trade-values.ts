import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());
  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be an integer in .env.local");
  }

  const [{ importTradeValueSnapshot }, supabaseModule] = await Promise.all([
    import("../lib/trade-value-import"),
    import("../lib/supabase"),
  ]);
  const client = supabaseModule.createSupabaseServerClient();
  const repository = supabaseModule.createSupabaseTradeValueRepository(client);
  const result = await importTradeValueSnapshot({ season, repository });
  console.log(
    `Imported ${result.imported} trade-value observations in run ${result.runId} at ${result.snapshotAt}`,
  );
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
