import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const sql = readFileSync(
  resolve(process.cwd(), "supabase/migrations/202612060002_add_custom_rankings.sql"),
  "utf8",
).toLowerCase();

describe("custom ranking MVP migration", () => {
  it("creates one mutable default profile with tiers and unique player ranks", () => {
    expect(sql).toContain("create table public.ranking_profiles");
    expect(sql).toContain("create table public.ranking_tiers");
    expect(sql).toContain("create table public.custom_player_rankings");
    expect(sql).toContain("unique (profile_id, overall_rank)");
    expect(sql).toContain("primary key (profile_id, player_id)");
    expect(sql).not.toContain("ranking_versions");
  });

  it("saves a complete ranking atomically and leaves no public write grants", () => {
    expect(sql).toContain("create or replace function public.save_custom_rankings");
    expect(sql).toContain("delete from public.custom_player_rankings");
    expect(sql).toContain("revoke all on function public.save_custom_rankings");
    expect(sql).not.toContain("grant execute on function public.save_custom_rankings to anon");
    expect(sql).not.toContain("grant execute on function public.save_custom_rankings to authenticated");
  });

  it("exposes a service-only read view without private editorial fields", () => {
    expect(sql).toContain("create view public.current_player_rankings");
    expect(sql).toContain("revoke all on public.current_player_rankings from public");
    expect(sql).toContain("grant select on public.current_player_rankings to service_role");
    expect(sql).not.toContain("private_notes");
  });
});
