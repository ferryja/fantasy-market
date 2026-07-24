import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());

  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be an integer in .env.local");
  }

  const [sheetModule, importModule, supabaseModule] = await Promise.all([
    import("../lib/google-sheets-espn-adp"),
    import("../lib/adp-import"),
    import("../lib/supabase"),
  ]);

  const entries = await sheetModule.fetchGoogleSheetsEspnAdp({ season });
  const client = supabaseModule.createSupabaseServerClient();
  const repository = supabaseModule.createSupabaseAdpRepository(client);
  const result = await importModule.importGoogleSheetsEspnAdpSnapshot(
    entries,
    repository,
  );

  console.log(
    `Imported ${result.imported} ESPN ADP rows via Fantasy Six Pack and Google Sheets at ${result.snapshotAt}; skipped ${result.skipped} unmatched rows`,
  );
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
