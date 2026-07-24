import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migrationPath = resolve(
  process.cwd(),
  "supabase/migrations/202607240002_add_espn_fsp_source.sql",
);
const provenanceMigrationPath = resolve(
  process.cwd(),
  "supabase/migrations/202607240003_update_espn_fsp_google_sheets_provenance.sql",
);

describe("espn-fsp ADP source migration", () => {
  it("records Fantasy Six Pack as the provider of the republished ESPN column", () => {
    const migration = readFileSync(migrationPath, "utf8");

    expect(migration).toContain("'espn-fsp'");
    expect(migration).toContain("'fantasysixpack'");
    expect(migration).toContain("'ESPN ADP via Fantasy Six Pack'");
    expect(migration).toContain("'ppr'");
    expect(migration).toContain("on conflict (slug) do update");
  });

  it("records Google Sheets as the published transport", () => {
    const migration = readFileSync(provenanceMigrationPath, "utf8");

    expect(migration).toContain("where slug = 'espn-fsp'");
    expect(migration).toContain(
      "ESPN ADP via Fantasy Six Pack (Google Sheets)",
    );
  });
});
