import type { SupabaseClient } from "@supabase/supabase-js";

import type { RankingTier } from "./rankings";
import type { TradePlayerInput, TradeSettings } from "./trade-value";

export interface SavedRankingRow {
  sleeperPlayerId: string;
  overallRank: number;
  positionalRank: number;
  tierName: string;
  tierKey: string;
  customRankingScore: number;
  manualScoreOverride: boolean;
  generatedFromProjection: boolean;
  updatedAt: string;
  profile: TradeSettings;
}

interface SavedRankingDatabaseRow {
  sleeper_player_id: string;
  overall_rank: number;
  positional_rank: number;
  tier_name: string;
  tier_key: string;
  custom_ranking_score: number | string;
  manual_score_override: boolean;
  generated_from_projection: boolean;
  updated_at: string;
  league_format: "redraft";
  scoring_format: TradeSettings["scoringFormat"];
  quarterback_format: TradeSettings["quarterbackFormat"];
  league_size: TradeSettings["leagueSize"];
}

export async function getSavedRankings(
  client: SupabaseClient,
  profileSlug = "redraft-12-ppr-one-qb",
): Promise<SavedRankingRow[]> {
  const { data, error } = await client
    .from("current_player_rankings")
    .select("*")
    .eq("profile_slug", profileSlug)
    .order("overall_rank", { ascending: true });
  if (error) throw new Error(`Failed to load saved rankings: ${error.message}`);
  return ((data ?? []) as SavedRankingDatabaseRow[]).map((row) => ({
    sleeperPlayerId: row.sleeper_player_id,
    overallRank: row.overall_rank,
    positionalRank: row.positional_rank,
    tierName: row.tier_name,
    tierKey: row.tier_key,
    customRankingScore: Number(row.custom_ranking_score),
    manualScoreOverride: row.manual_score_override,
    generatedFromProjection: row.generated_from_projection,
    updatedAt: row.updated_at,
    profile: {
      leagueFormat: row.league_format,
      scoringFormat: row.scoring_format,
      quarterbackFormat: row.quarterback_format,
      leagueSize: row.league_size,
    },
  }));
}

export async function getSavedRankingTiers(
  client: SupabaseClient,
  profileSlug = "redraft-12-ppr-one-qb",
): Promise<RankingTier[]> {
  const { data: profile, error: profileError } = await client
    .from("ranking_profiles")
    .select("id")
    .eq("slug", profileSlug)
    .single();
  if (profileError || !profile) {
    throw new Error(`Failed to load ranking profile: ${profileError?.message ?? "not found"}`);
  }
  const { data, error } = await client
    .from("ranking_tiers")
    .select("tier_key,name,sort_order,rank_start,rank_end,score_high,score_low")
    .eq("profile_id", profile.id)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(`Failed to load ranking tiers: ${error.message}`);
  return (data ?? []).map((tier) => ({
    id: tier.tier_key,
    name: tier.name,
    sortOrder: tier.sort_order,
    rankStart: tier.rank_start,
    rankEnd: tier.rank_end,
    scoreHigh: Number(tier.score_high),
    scoreLow: Number(tier.score_low),
  }));
}

export function attachSavedRankings(
  players: TradePlayerInput[],
  rankings: SavedRankingRow[],
): TradePlayerInput[] {
  const bySleeperId = new Map(rankings.map((ranking) => [ranking.sleeperPlayerId, ranking]));
  return players.map((player) => {
    const ranking = bySleeperId.get(player.playerId);
    if (!ranking) return player;
    return {
      ...player,
      customRanking: {
        overallRank: ranking.overallRank,
        positionalRank: ranking.positionalRank,
        score: ranking.customRankingScore,
        tierName: ranking.tierName,
        movement: null,
        profile: ranking.profile,
        updatedAt: ranking.updatedAt,
      },
    };
  });
}
