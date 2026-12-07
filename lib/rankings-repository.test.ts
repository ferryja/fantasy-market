import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { attachSavedRankings, getSavedRankings } from "./rankings-repository";
import { DEFAULT_TRADE_SETTINGS, type TradePlayerInput } from "./trade-value";

function queryResult(data: unknown, error: { message: string } | null = null) {
  const result = { data, error };
  const query: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order"]) query[method] = vi.fn(() => query);
  query.then = (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve);
  return query;
}

const players: TradePlayerInput[] = [
  {
    playerId: "10", fullName: "Ranked Player", position: "WR", team: "AAA",
    projectedPoints: { standard: 10, half_ppr: 20, ppr: 30 },
    adp: { standard: 1, half_ppr: 1, ppr: 1 },
  },
  {
    playerId: "11", fullName: "Unranked Player", position: "RB", team: "BBB",
    projectedPoints: { standard: 9, half_ppr: 10, ppr: 11 },
    adp: { standard: 2, half_ppr: 2, ppr: 2 },
  },
];

describe("saved rankings repository", () => {
  it("reads the service-only current rankings view", async () => {
    const query = queryResult([{
      sleeper_player_id: "10", overall_rank: 2, positional_rank: 1,
      tier_name: "Elite", tier_key: "elite", custom_ranking_score: "96.0",
      manual_score_override: false, generated_from_projection: true,
      updated_at: "2026-12-06T20:00:00.000Z", league_format: "redraft",
      scoring_format: "ppr", quarterback_format: "one_qb", league_size: 12,
    }]);
    const client = { from: vi.fn(() => query) } as unknown as SupabaseClient;

    const saved = await getSavedRankings(client);
    expect(saved[0]).toMatchObject({ sleeperPlayerId: "10", customRankingScore: 96 });
    expect(client.from).toHaveBeenCalledWith("current_player_rankings");
  });

  it("attaches rankings by stable Sleeper ID and leaves unranked players untouched", () => {
    const attached = attachSavedRankings(players, [{
      sleeperPlayerId: "10", overallRank: 2, positionalRank: 1, tierName: "Elite",
      tierKey: "elite", customRankingScore: 96, manualScoreOverride: false,
      generatedFromProjection: true, updatedAt: "2026-12-06T20:00:00.000Z",
      profile: DEFAULT_TRADE_SETTINGS,
    }]);
    expect(attached[0].customRanking).toMatchObject({ overallRank: 2, score: 96 });
    expect(attached[1].customRanking).toBeUndefined();
  });
});
