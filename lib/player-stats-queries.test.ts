import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { getPlayerGameLog, getPlayerSeasonStats } from "./supabase";

function queryWith(data: unknown) {
  const query: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order"]) {
    query[method] = vi.fn(() => query);
  }
  query.then = (resolve: (value: { data: unknown; error: null }) => unknown) =>
    Promise.resolve({ data, error: null }).then(resolve);
  return query;
}

const player = {
  id: "player-a",
  full_name: "Alpha Runner",
  position: "RB",
  player_external_ids: [
    { provider_key: "sleeper", external_id: "sleeper-a" },
  ],
};

const seasonRow = {
  player_id: "player-a",
  season: 2025,
  recent_team: "A",
  games: 1,
  offense_snaps: 42,
  offense_snap_pct: 0.7,
  carries: 10,
  carry_share: 0.4,
  rushing_yards: 55,
  yards_per_carry: 5.5,
  rushing_tds: 1,
  receptions: 3,
  targets: 4,
  receiving_yards: 25,
  receiving_tds: 0,
  red_zone_carries: 3,
  red_zone_targets: 1,
  completions: 0,
  attempts: 0,
  passing_yards: 0,
  passing_tds: 0,
  total_tds: 1,
  fantasy_points_ppr: 17,
  fantasy_points_ppr_per_game: 17,
  position_season_rank: 2,
  routes_run: null,
  yards_per_route_run: null,
  players: player,
};

const gameRow = {
  ...seasonRow,
  week: 1,
  game_id: "2025_01_A_B",
  team: "A",
  opponent: "B",
  team_carries: 25,
  position_week_rank: 2,
  players: {
    ...player,
    player_external_ids: [
      { provider_key: "nflverse-gsis", external_id: "00-1" },
    ],
  },
};

describe("player stats queries", () => {
  it("maps joined season totals to the domain model", async () => {
    const query = queryWith([seasonRow]);
    const client = { from: vi.fn(() => query) } as unknown as SupabaseClient;

    await expect(getPlayerSeasonStats(client, { season: 2025 })).resolves.toEqual([
      expect.objectContaining({
        playerId: "player-a",
        fullName: "Alpha Runner",
        position: "RB",
        sleeperPlayerId: "sleeper-a",
        carryShare: 0.4,
        fantasyPointsPpr: 17,
        yardsPerRouteRun: null,
      }),
    ]);
  });

  it("identifies a team's bye only when exactly one regular-season week is absent", async () => {
    const weekRows = Array.from({ length: 18 }, (_, index) => ({ week: index + 1 }))
      .filter((row) => row.week !== 5);
    const query = queryWith(weekRows);
    const client = { from: vi.fn(() => query) } as unknown as SupabaseClient;

    const { getTeamByeWeek } = await import("./supabase");
    await expect(
      getTeamByeWeek(client, { season: 2025, team: "A" }),
    ).resolves.toBe(5);
    expect(query.eq).toHaveBeenCalledWith("team", "A");
  });

  it("does not guess a bye week from an incomplete team schedule", async () => {
    const query = queryWith([{ week: 1 }, { week: 2 }]);
    const client = { from: vi.fn(() => query) } as unknown as SupabaseClient;

    const { getTeamByeWeek } = await import("./supabase");
    await expect(
      getTeamByeWeek(client, { season: 2025, team: "A" }),
    ).resolves.toBeNull();
  });

  it("loads an ordered player game log with the nflverse identity", async () => {
    const query = queryWith([gameRow]);
    const client = { from: vi.fn(() => query) } as unknown as SupabaseClient;

    await expect(
      getPlayerGameLog(client, { season: 2025, playerId: "player-a" }),
    ).resolves.toEqual([
      expect.objectContaining({
        playerId: "player-a",
        nflversePlayerId: "00-1",
        week: 1,
        positionWeekRank: 2,
        redZoneCarries: 3,
        yardsPerRouteRun: null,
      }),
    ]);
    expect(query.order).toHaveBeenCalledWith("week", { ascending: true });
  });
});
