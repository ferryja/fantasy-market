import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migrationPath = resolve(
  process.cwd(),
  "supabase/migrations/202607300001_add_player_stats.sql",
);

describe("player stats migration", () => {
  it("creates constrained game, season, and provenance tables with server-only access", () => {
    const sql = readFileSync(migrationPath, "utf8");

    expect(sql).toContain("create table if not exists public.stats_import_runs");
    expect(sql).toContain("create table if not exists public.player_game_stats");
    expect(sql).toContain("create table if not exists public.player_season_stats");
    expect(sql).toContain("unique (player_id, season, season_type, game_id)");
    expect(sql).toContain("unique (player_id, season, season_type)");
    expect(sql).toContain("yards_per_route_run numeric");
    expect(sql).toContain("routes_run integer");
    expect(sql).toContain("alter table public.player_game_stats enable row level security");
    expect(sql).toContain("revoke all on table public.player_game_stats from anon, authenticated");
    expect(sql).toContain("grant all on table public.player_game_stats to service_role");
  });

  it("replaces one season atomically through a service-role-only RPC", () => {
    const sql = readFileSync(migrationPath, "utf8");

    expect(sql).toContain("public.replace_nflverse_season_stats");
    expect(sql).toContain("security definer");
    expect(sql).toContain("delete from public.player_game_stats");
    expect(sql).toContain("delete from public.player_season_stats");
    expect(sql).toContain("jsonb_to_recordset");
    expect(sql).toContain("status = 'completed'");
    expect(sql).toContain("revoke execute on function public.replace_nflverse_season_stats");
    expect(sql).toContain("grant execute on function public.replace_nflverse_season_stats");
  });
});
