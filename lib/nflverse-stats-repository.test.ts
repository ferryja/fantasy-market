import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { createSupabaseStatsRepository } from "./supabase";
import type { PlayerGameStat, PlayerSeasonStat } from "./player-stats";

function chainResult(data: unknown) {
  const result = { data, error: null };
  const query: Record<string, unknown> = {};
  for (const method of ["insert", "select", "single", "update", "eq"]) {
    query[method] = vi.fn(() => query);
  }
  query.then = (resolve: (value: typeof result) => unknown) =>
    Promise.resolve(result).then(resolve);
  return query;
}

const game = {
  playerId: "player-a",
  nflversePlayerId: "00-1",
  fullName: "Alpha Runner",
  position: "RB",
  season: 2025,
  week: 1,
  gameId: "2025_01_A_B",
  team: "A",
  opponent: "B",
  completions: 0,
  attempts: 0,
  passingYards: 0,
  passingTds: 0,
  carries: 10,
  rushingYards: 55,
  rushingTds: 1,
  receptions: 3,
  targets: 4,
  receivingYards: 25,
  receivingTds: 0,
  fantasyPointsPpr: 17,
  offenseSnaps: 42,
  offenseSnapPct: 0.7,
  teamCarries: 25,
  carryShare: 0.4,
  yardsPerCarry: 5.5,
  redZoneCarries: 3,
  redZoneTargets: 1,
  positionWeekRank: 2,
  routesRun: null,
  yardsPerRouteRun: null,
} satisfies PlayerGameStat;

const season = {
  playerId: "player-a",
  fullName: "Alpha Runner",
  position: "RB",
  season: 2025,
  recentTeam: "A",
  games: 1,
  offenseSnaps: 42,
  offenseSnapPct: 0.7,
  carries: 10,
  carryShare: 0.4,
  rushingYards: 55,
  yardsPerCarry: 5.5,
  rushingTds: 1,
  receptions: 3,
  targets: 4,
  receivingYards: 25,
  receivingTds: 0,
  redZoneCarries: 3,
  redZoneTargets: 1,
  completions: 0,
  attempts: 0,
  passingYards: 0,
  passingTds: 0,
  totalTds: 1,
  fantasyPointsPpr: 17,
  fantasyPointsPprPerGame: 17,
  positionSeasonRank: 2,
  routesRun: null,
  yardsPerRouteRun: null,
} satisfies PlayerSeasonStat;

describe("createSupabaseStatsRepository", () => {
  it("creates provenance and sends snake-case rows to the atomic replacement RPC", async () => {
    const runQuery = chainResult({ id: 7 });
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const client = {
      from: vi.fn().mockReturnValue(runQuery),
      rpc,
    } as unknown as SupabaseClient;
    const repository = createSupabaseStatsRepository(client);

    await expect(
      repository.startImport({
        season: 2025,
        sourceUpdatedAt: "2026-07-10T07:04:41.000Z",
        sourceUrls: { weeklyStats: "https://github.com/example" },
      }),
    ).resolves.toBe(7);
    await repository.replaceSeasonStats(
      7,
      [game],
      [season],
      "2026-07-10T07:04:41.000Z",
    );

    expect(runQuery.insert).toHaveBeenCalledWith({
      season: 2025,
      status: "running",
      source_updated_at: "2026-07-10T07:04:41.000Z",
      source_urls: { weeklyStats: "https://github.com/example" },
    });
    expect(rpc).toHaveBeenCalledWith("replace_nflverse_season_stats", {
      p_run_id: 7,
      p_game_stats: [
        expect.objectContaining({
          player_id: "player-a",
          game_id: "2025_01_A_B",
          offense_snap_pct: 0.7,
          yards_per_route_run: null,
          source_updated_at: "2026-07-10T07:04:41.000Z",
        }),
      ],
      p_season_stats: [
        expect.objectContaining({
          player_id: "player-a",
          fantasy_points_ppr_per_game: 17,
          position_season_rank: 2,
          yards_per_route_run: null,
          source_updated_at: "2026-07-10T07:04:41.000Z",
        }),
      ],
    });
  });
});
