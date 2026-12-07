import type { TradePosition } from "./trade-value";

export interface RankingTier {
  id: string;
  name: string;
  sortOrder: number;
  rankStart: number;
  rankEnd: number;
  scoreHigh: number;
  scoreLow: number;
}

export const DEFAULT_RANKING_TIERS: RankingTier[] = [
  { id: "elite", name: "Elite", sortOrder: 1, rankStart: 1, rankEnd: 5, scoreHigh: 100, scoreLow: 93 },
  { id: "superstar", name: "Superstar", sortOrder: 2, rankStart: 6, rankEnd: 15, scoreHigh: 92, scoreLow: 84 },
  { id: "high-end", name: "High-end starter", sortOrder: 3, rankStart: 16, rankEnd: 35, scoreHigh: 83, scoreLow: 68 },
  { id: "starter", name: "Reliable starter", sortOrder: 4, rankStart: 36, rankEnd: 60, scoreHigh: 67, scoreLow: 51 },
  { id: "flex", name: "Flex player", sortOrder: 5, rankStart: 61, rankEnd: 90, scoreHigh: 50, scoreLow: 36 },
  { id: "depth", name: "Bench/depth player", sortOrder: 6, rankStart: 91, rankEnd: 180, scoreHigh: 35, scoreLow: 13 },
  { id: "waiver", name: "Waiver-level player", sortOrder: 7, rankStart: 181, rankEnd: 1200, scoreHigh: 12, scoreLow: 1 },
];

export interface EditableRanking {
  playerId: string;
  overallRank: number;
  position: TradePosition;
  score: number;
  manualScoreOverride: boolean;
  tierId: string;
  notes: string;
  generatedFromProjection?: boolean;
}

export function suggestedRankingScore(
  rank: number,
  tierId: string,
  tiers: RankingTier[],
): number {
  const tier = tiers.find((candidate) => candidate.id === tierId);
  if (!tier) throw new Error(`Unknown ranking tier: ${tierId}`);
  const boundedRank = Math.min(tier.rankEnd, Math.max(tier.rankStart, rank));
  const span = Math.max(1, tier.rankEnd - tier.rankStart);
  const progress = (boundedRank - tier.rankStart) / span;
  return Math.round((tier.scoreHigh - progress * (tier.scoreHigh - tier.scoreLow)) * 10) / 10;
}

export function tierForRank(rank: number, tiers: RankingTier[]): RankingTier {
  return (
    [...tiers]
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .find((tier) => rank >= tier.rankStart && rank <= tier.rankEnd) ??
    [...tiers].sort((left, right) => right.sortOrder - left.sortOrder)[0]
  );
}

export function moveRanking(
  rankings: EditableRanking[],
  playerId: string,
  requestedRank: number,
): EditableRanking[] {
  const ordered = [...rankings].sort((left, right) => left.overallRank - right.overallRank);
  const currentIndex = ordered.findIndex((row) => row.playerId === playerId);
  if (currentIndex < 0) return ordered;
  const [moving] = ordered.splice(currentIndex, 1);
  const targetIndex = Math.min(ordered.length, Math.max(0, Math.trunc(requestedRank) - 1));
  ordered.splice(targetIndex, 0, moving);
  return ordered.map((row, index) => ({ ...row, overallRank: index + 1 }));
}

export interface RankingWarning {
  playerId: string;
  conflictsWithPlayerId: string;
  message: string;
}

export function rankingConsistencyWarnings(rankings: EditableRanking[]): RankingWarning[] {
  const ordered = [...rankings].sort((left, right) => left.overallRank - right.overallRank);
  const warnings: RankingWarning[] = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    if (current.score > previous.score) {
      warnings.push({
        playerId: current.playerId,
        conflictsWithPlayerId: previous.playerId,
        message: `Rank ${current.overallRank} has a higher score than rank ${previous.overallRank}.`,
      });
    }
  }
  return warnings;
}

export function initializeRankingsFromProjections(
  players: Array<{ playerId: string; position: TradePosition; projectedValueScore: number | null }>,
  tiers: RankingTier[] = DEFAULT_RANKING_TIERS,
): { ranked: EditableRanking[]; unrankedPlayerIds: string[] } {
  const available = players
    .filter((player): player is typeof player & { projectedValueScore: number } => player.projectedValueScore !== null)
    .sort((left, right) => right.projectedValueScore - left.projectedValueScore || left.playerId.localeCompare(right.playerId));
  const ranked = available.map<EditableRanking>((player, index) => {
    const overallRank = index + 1;
    const tier = tierForRank(overallRank, tiers);
    return {
      playerId: player.playerId,
      overallRank,
      position: player.position,
      score: suggestedRankingScore(overallRank, tier.id, tiers),
      manualScoreOverride: false,
      tierId: tier.id,
      notes: "",
      generatedFromProjection: true,
    };
  });
  const rankedIds = new Set(ranked.map((row) => row.playerId));
  return {
    ranked,
    unrankedPlayerIds: players.filter((player) => !rankedIds.has(player.playerId)).map((player) => player.playerId),
  };
}

export function recalculateRankingScores(
  rankings: EditableRanking[],
  tiers: RankingTier[],
): EditableRanking[] {
  const tierById = new Map(tiers.map((tier) => [tier.id, tier]));
  const tierRows = new Map<string, EditableRanking[]>();
  for (const ranking of [...rankings].sort((a, b) => a.overallRank - b.overallRank)) {
    tierRows.set(ranking.tierId, [...(tierRows.get(ranking.tierId) ?? []), ranking]);
  }
  const automaticScores = new Map<string, number>();
  for (const [tierId, rows] of tierRows) {
    const tier = tierById.get(tierId);
    if (!tier) continue;
    rows.forEach((row, index) => {
      const progress = rows.length === 1 ? 0 : index / (rows.length - 1);
      automaticScores.set(
        row.playerId,
        Number((tier.scoreHigh - progress * (tier.scoreHigh - tier.scoreLow)).toFixed(1)),
      );
    });
  }
  return rankings.map((ranking) =>
    ranking.manualScoreOverride
      ? ranking
      : { ...ranking, score: automaticScores.get(ranking.playerId) ?? ranking.score },
  );
}
