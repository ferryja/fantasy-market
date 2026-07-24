import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());

  const season = Number(process.env.NFL_SEASON);
  if (!Number.isInteger(season)) {
    throw new Error("NFL_SEASON must be an integer in .env.local");
  }

  const [fspModule, importModule, supabaseModule] = await Promise.all([
    import("../lib/fantasy-six-pack-adp"),
    import("../lib/adp-import"),
    import("../lib/supabase"),
  ]);

  const page = await fspModule.fetchFantasySixPackEspnAdp({ season });
  const client = supabaseModule.createSupabaseServerClient();
  const repository = supabaseModule.createSupabaseAdpRepository(client);
  const result = await importModule.importFantasySixPackEspnAdpSnapshot(
    page.entries,
    repository,
  );

  const sourceUpdate = page.sourceUpdatedLabel ?? "not provided";
  console.log(
    `Imported ${result.imported} ESPN ADP rows via Fantasy Six Pack at ${result.snapshotAt}; source update: ${sourceUpdate}`,
  );
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
