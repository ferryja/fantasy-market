import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { isLocalRankingEditingRequest } from "../../../lib/local-ranking-access";
import {
  recalculateRankingScores,
  type EditableRanking,
  type RankingTier,
} from "../../../lib/rankings";
import { fetchSleeperTradeData } from "../../../lib/sleeper-trade-data";
import { createSupabaseServerClient, createSupabaseTradeValueRepository } from "../../../lib/supabase";

interface SavePayload {
  tiers: RankingTier[];
  rankings: EditableRanking[];
}

function parsePayload(value: unknown): SavePayload {
  if (!value || typeof value !== "object") throw new Error("Invalid ranking payload");
  const payload = value as Partial<SavePayload>;
  if (!Array.isArray(payload.tiers) || !Array.isArray(payload.rankings)) {
    throw new Error("Tiers and rankings are required");
  }
  if (payload.tiers.length < 1 || payload.tiers.length > 25 || payload.rankings.length > 1500) {
    throw new Error("Ranking payload is outside the supported size");
  }
  const tierIds = new Set(payload.tiers.map((tier) => tier.id));
  if (tierIds.size !== payload.tiers.length) throw new Error("Tier keys must be unique");
  const playerIds = new Set<string>();
  const ranks = new Set<number>();
  for (const ranking of payload.rankings) {
    if (!ranking.playerId || !tierIds.has(ranking.tierId)) throw new Error("Every ranking needs a valid player and tier");
    if (!Number.isInteger(ranking.overallRank) || ranking.overallRank < 1) throw new Error("Ranks must be positive integers");
    if (playerIds.has(ranking.playerId) || ranks.has(ranking.overallRank)) throw new Error("Players and ranks must be unique");
    playerIds.add(ranking.playerId);
    ranks.add(ranking.overallRank);
  }
  if (payload.rankings.some((_, index) => !ranks.has(index + 1))) {
    throw new Error("Ranks must be contiguous starting at 1");
  }
  return payload as SavePayload;
}

export async function POST(request: Request) {
  if (!isLocalRankingEditingRequest(
    request,
    process.env.NODE_ENV !== "production" && process.env.RANKINGS_LOCAL_EDITING === "true",
  )) {
    return NextResponse.json({ error: "Ranking writes are restricted to explicitly enabled local development." }, { status: 403 });
  }

  try {
    const payload = parsePayload(await request.json());
    const season = Number(process.env.NFL_SEASON);
    if (!Number.isInteger(season)) throw new Error("NFL_SEASON must be configured as an integer");

    const client = createSupabaseServerClient();
    const source = await fetchSleeperTradeData({ season });
    await createSupabaseTradeValueRepository(client).syncPlayers(source.players);

    const positionCounts = new Map<string, number>();
    const rescoredRankings = recalculateRankingScores(payload.rankings, payload.tiers);
    const databaseRankings = [...rescoredRankings]
      .sort((left, right) => left.overallRank - right.overallRank)
      .map((ranking) => {
        const positionalRank = (positionCounts.get(ranking.position) ?? 0) + 1;
        positionCounts.set(ranking.position, positionalRank);
        return {
          sleeper_player_id: ranking.playerId,
          overall_rank: ranking.overallRank,
          positional_rank: positionalRank,
          tier_key: ranking.tierId,
          custom_ranking_score: ranking.score,
          manual_score_override: ranking.manualScoreOverride,
          generated_from_projection: ranking.generatedFromProjection ?? false,
        };
      });
    const databaseTiers = payload.tiers.map((tier, index) => ({
      tier_key: tier.id,
      name: tier.name,
      sort_order: index + 1,
      rank_start: tier.rankStart,
      rank_end: tier.rankEnd,
      score_high: tier.scoreHigh,
      score_low: tier.scoreLow,
    }));
    const { error } = await client.rpc("save_custom_rankings", {
      p_profile_slug: "redraft-12-ppr-one-qb",
      p_tiers: databaseTiers,
      p_rankings: databaseRankings,
    });
    if (error) throw new Error(error.message);

    revalidatePath("/rankings");
    revalidatePath("/trade-calculator");
    return NextResponse.json({ saved: databaseRankings.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save rankings";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
