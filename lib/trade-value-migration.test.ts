import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "supabase/migrations/202612060001_add_trade_value_history.sql"),
  "utf8",
);

describe("trade value history migration", () => {
  it("extends canonical players for K, DST, and Sleeper profile metadata", () => {
    expect(migration).toContain("position in ('QB', 'RB', 'WR', 'TE', 'K', 'DST')");
    expect(migration).toContain("add column if not exists age");
    expect(migration).toContain("add column if not exists injury_status");
    expect(migration).toContain("add column if not exists headshot_url");
    expect(migration).toContain("add column if not exists bye_week");
    expect(migration).toContain("create or replace function public.update_trade_player_profiles");
    expect(migration).toContain("create or replace function public.get_trade_value_changes");
  });

  it("stores only completed, append-only, model-versioned valuation batches", () => {
    expect(migration).toContain("create table if not exists public.valuation_models");
    expect(migration).toContain("create table if not exists public.trade_value_import_runs");
    expect(migration).toContain("create table if not exists public.player_trade_values");
    expect(migration).toContain("check (league_format in ('redraft', 'dynasty'))");
    expect(migration).toContain("check (scoring_format in ('standard', 'half_ppr', 'ppr'))");
    expect(migration).toContain("check (quarterback_format in ('one_qb', 'superflex'))");
    expect(migration).toContain("unique (run_id, player_id, scoring_format, quarterback_format, league_size)");
    expect(migration).toContain("player_trade_values_latest_settings_idx");
    expect(migration).toContain("player_trade_values_player_history_idx");
    expect(migration).toContain("status in ('running', 'completed', 'failed')");
  });

  it("keeps browser roles locked out and grants only the server role", () => {
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("revoke all on table public.player_trade_values from anon, authenticated");
    expect(migration).toContain("grant all on table public.player_trade_values to service_role");
  });
});
