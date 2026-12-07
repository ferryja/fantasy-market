export type TradePosition = "QB" | "RB" | "WR" | "TE" | "K" | "DST";
export type TradeScoringFormat = "standard" | "half_ppr" | "ppr";
export type QuarterbackFormat = "one_qb" | "superflex";
export type LeagueFormat = "redraft" | "dynasty";
export type LeagueSize = 8 | 10 | 12 | 14 | 16;

export interface TradeSettings {
  leagueFormat: LeagueFormat;
  scoringFormat: TradeScoringFormat;
  quarterbackFormat: QuarterbackFormat;
  leagueSize: LeagueSize;
}

export const DEFAULT_TRADE_SETTINGS: TradeSettings = {
  leagueFormat: "redraft",
  scoringFormat: "ppr",
  quarterbackFormat: "one_qb",
  leagueSize: 12,
};

export interface TradePlayerInput {
  playerId: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  position: TradePosition;
  team: string | null;
  projectedPoints: Record<TradeScoringFormat, number | null>;
  adp: Record<TradeScoringFormat, number | null>;
  age?: number | null;
  injuryStatus?: string | null;
  headshotUrl?: string | null;
  byeWeek?: number | null;
  customRanking?: {
    overallRank: number;
    positionalRank: number;
    score: number;
    tierName: string;
    movement: number | null;
    profile: TradeSettings;
    updatedAt?: string | null;
  };
}

export interface RankedTradePlayer extends TradePlayerInput {
  tradeValue: number | null;
  overallRank: number | null;
  positionRank: number | null;
  customRankingPosition: number | null;
  customPositionRank: number | null;
  customRankingScore: number | null;
  projectedValueScore: number | null;
  customRankingContribution: number | null;
  projectionContribution: number | null;
  tierName: string | null;
  rankingMovement: number | null;
  rankingProfileFallback: boolean;
  valueSource: "blended" | "projection_only" | "custom_only" | "unavailable";
}

const STARTER_MULTIPLIERS: Record<TradePosition, number> = {
  QB: 1,
  RB: 2.5,
  WR: 3,
  TE: 1,
  K: 1,
  DST: 1,
};

const POSITION_VALUE_MULTIPLIERS: Record<TradePosition, number> = {
  QB: 0.6,
  RB: 1,
  WR: 0.95,
  TE: 0.65,
  K: 0.08,
  DST: 0.08,
};

function roundValue(value: number): number {
  return Math.round(value * 10) / 10;
}

function replacementPoints(
  players: TradePlayerInput[],
  position: TradePosition,
  settings: TradeSettings,
): number {
  const multiplier =
    position === "QB" && settings.quarterbackFormat === "superflex"
      ? 2
      : STARTER_MULTIPLIERS[position];
  const replacementRank = Math.max(1, Math.ceil(settings.leagueSize * multiplier));
  const points = players
    .filter((player) => player.position === position)
    .map((player) => player.projectedPoints[settings.scoringFormat])
    .filter((value): value is number => value !== null && Number.isFinite(value))
    .sort((left, right) => right - left);
  return points[replacementRank - 1] ?? 0;
}

export function buildTradeRankings(
  players: TradePlayerInput[],
  settings: TradeSettings,
): RankedTradePlayer[] {
  if (settings.leagueFormat !== "redraft") {
    return players.map((player) => ({
      ...player,
      tradeValue: null,
      overallRank: null,
      positionRank: null,
      customRankingPosition: null,
      customPositionRank: null,
      customRankingScore: null,
      projectedValueScore: null,
      customRankingContribution: null,
      projectionContribution: null,
      tierName: null,
      rankingMovement: null,
      rankingProfileFallback: false,
      valueSource: "unavailable",
    }));
  }

  const replacementByPosition = new Map<TradePosition, number>();
  const maximumVorByPosition = new Map<TradePosition, number>();
  for (const position of ["QB", "RB", "WR", "TE", "K", "DST"] as const) {
    const replacement = replacementPoints(players, position, settings);
    replacementByPosition.set(position, replacement);
    maximumVorByPosition.set(
      position,
      Math.max(
        0,
        ...players
          .filter((player) => player.position === position)
          .map((player) => player.projectedPoints[settings.scoringFormat])
          .filter((value): value is number => value !== null)
          .map((value) => Math.max(0, value - replacement)),
      ),
    );
  }

  const rawProjectionScores = new Map<string, number>();

  for (const player of players) {
    const points = player.projectedPoints[settings.scoringFormat];
    if (points === null || !Number.isFinite(points)) continue;
    const replacement = replacementByPosition.get(player.position) ?? 0;
    const maximumVor = maximumVorByPosition.get(player.position) ?? 0;
    const vorScore =
      maximumVor > 0 ? Math.max(0, points - replacement) / maximumVor : 0;
    const positionalScarcity =
      POSITION_VALUE_MULTIPLIERS[player.position] *
      (player.position === "QB" && settings.quarterbackFormat === "superflex" ? 2 : 1);
    rawProjectionScores.set(player.playerId, vorScore * positionalScarcity);
  }

  const maximumProjectionScore = Math.max(0, ...rawProjectionScores.values());
  const ranked = players.map<RankedTradePlayer>((player) => {
    const rawProjectionScore = rawProjectionScores.get(player.playerId);
    const projectedValueScore =
      rawProjectionScore === undefined || maximumProjectionScore === 0
        ? null
        : roundValue((rawProjectionScore / maximumProjectionScore) * 100);
    const profile = player.customRanking?.profile;
    const rankingCompatible =
      profile !== undefined &&
      profile.leagueFormat === settings.leagueFormat &&
      profile.scoringFormat === settings.scoringFormat &&
      profile.quarterbackFormat === settings.quarterbackFormat &&
      profile.leagueSize === settings.leagueSize;
    const customRankingScore = rankingCompatible ? player.customRanking!.score : null;
    const customRankingContribution =
      customRankingScore === null || projectedValueScore === null
        ? null
        : roundValue(customRankingScore * 0.6);
    const projectionContribution =
      customRankingScore === null || projectedValueScore === null
        ? null
        : roundValue(projectedValueScore * 0.4);
    const tradeValue =
      customRankingScore !== null && projectedValueScore !== null
        ? roundValue(customRankingContribution! + projectionContribution!)
        : customRankingScore ?? projectedValueScore;
    const valueSource =
      customRankingScore !== null && projectedValueScore !== null
        ? "blended"
        : customRankingScore !== null
          ? "custom_only"
          : projectedValueScore !== null
            ? "projection_only"
            : "unavailable";
    return {
      ...player,
      tradeValue,
      overallRank: null,
      positionRank: null,
      customRankingPosition: rankingCompatible ? player.customRanking!.overallRank : null,
      customPositionRank: rankingCompatible ? player.customRanking!.positionalRank : null,
      customRankingScore,
      projectedValueScore,
      customRankingContribution,
      projectionContribution,
      tierName: rankingCompatible ? player.customRanking!.tierName : null,
      rankingMovement: rankingCompatible ? player.customRanking!.movement : null,
      rankingProfileFallback: player.customRanking !== undefined && !rankingCompatible,
      valueSource,
    };
  });
  ranked.sort((left, right) => {
    if (left.tradeValue === null) return right.tradeValue === null ? left.fullName.localeCompare(right.fullName) : 1;
    if (right.tradeValue === null) return -1;
    return right.tradeValue - left.tradeValue || left.fullName.localeCompare(right.fullName);
  });

  const positionCounts = new Map<TradePosition, number>();
  let overallRank = 0;
  for (const player of ranked) {
    if (player.tradeValue === null) continue;
    overallRank += 1;
    const positionRank = (positionCounts.get(player.position) ?? 0) + 1;
    positionCounts.set(player.position, positionRank);
    player.overallRank = overallRank;
    player.positionRank = positionRank;
  }
  return ranked;
}

interface TradeSideAnalysis {
  rawTotal: number;
  adjustedTotal: number;
  consolidationAdjustment: number;
  highestValue: number;
}

export interface TradeAnalysis {
  status: "incomplete" | "unavailable" | "complete";
  teamA: TradeSideAnalysis;
  teamB: TradeSideAnalysis;
  difference: number;
  percentageDifference: number;
  advantage: "team_a" | "team_b" | "even" | null;
  fairness:
    | "Add players to both sides"
    | "Valuation unavailable"
    | "Fair trade"
    | "Slight advantage"
    | "Moderate advantage"
    | "Significant advantage";
  explanation: string;
}

const EMPTY_SIDE: TradeSideAnalysis = {
  rawTotal: 0,
  adjustedTotal: 0,
  consolidationAdjustment: 0,
  highestValue: 0,
};

function analyzeSide(
  playerIds: string[],
  playersById: Map<string, RankedTradePlayer>,
  rosterSpotsSaved: number,
): TradeSideAnalysis | null {
  const values = playerIds.map((id) => playersById.get(id)?.tradeValue ?? null);
  if (values.some((value) => value === null)) return null;
  const numericValues = values as number[];
  const rawTotal = numericValues.reduce((sum, value) => sum + value, 0);
  const highestValue = Math.max(0, ...numericValues);
  const consolidationRate = Math.min(0.2, Math.max(0, rosterSpotsSaved) * 0.08);
  const consolidationAdjustment = highestValue * consolidationRate;
  return {
    rawTotal: roundValue(rawTotal),
    adjustedTotal: roundValue(rawTotal + consolidationAdjustment),
    consolidationAdjustment: roundValue(consolidationAdjustment),
    highestValue: roundValue(highestValue),
  };
}

export function addPlayerToTrade(
  teamA: string[],
  teamB: string[],
  playerId: string,
  side: "team_a" | "team_b",
): { teamA: string[]; teamB: string[] } {
  if (teamA.includes(playerId) || teamB.includes(playerId)) return { teamA, teamB };
  return side === "team_a"
    ? { teamA: [...teamA, playerId], teamB }
    : { teamA, teamB: [...teamB, playerId] };
}

export function analyzeTrade(
  teamAPlayerIds: string[],
  teamBPlayerIds: string[],
  rankedPlayers: RankedTradePlayer[],
): TradeAnalysis {
  if (teamAPlayerIds.length === 0 || teamBPlayerIds.length === 0) {
    return {
      status: "incomplete",
      teamA: EMPTY_SIDE,
      teamB: EMPTY_SIDE,
      difference: 0,
      percentageDifference: 0,
      advantage: null,
      fairness: "Add players to both sides",
      explanation: "Add at least one player to each side to evaluate the trade.",
    };
  }

  const playersById = new Map(rankedPlayers.map((player) => [player.playerId, player]));
  const teamA = analyzeSide(
    teamAPlayerIds,
    playersById,
    Math.max(0, teamBPlayerIds.length - teamAPlayerIds.length),
  );
  const teamB = analyzeSide(
    teamBPlayerIds,
    playersById,
    Math.max(0, teamAPlayerIds.length - teamBPlayerIds.length),
  );
  if (!teamA || !teamB) {
    return {
      status: "unavailable",
      teamA: teamA ?? EMPTY_SIDE,
      teamB: teamB ?? EMPTY_SIDE,
      difference: 0,
      percentageDifference: 0,
      advantage: null,
      fairness: "Valuation unavailable",
      explanation:
        "At least one selected player has an unavailable valuation, so the calculator will not treat missing data as zero.",
    };
  }

  const signedDifference = teamA.adjustedTotal - teamB.adjustedTotal;
  const difference = Math.abs(signedDifference);
  const denominator = Math.max(1, Math.min(teamA.adjustedTotal, teamB.adjustedTotal));
  const percentageDifference = roundValue((difference / denominator) * 100);
  const fairness =
    percentageDifference <= 5
      ? "Fair trade"
      : percentageDifference <= 12
        ? "Slight advantage"
        : percentageDifference <= 25
          ? "Moderate advantage"
          : "Significant advantage";
  const advantage =
    percentageDifference <= 0.1 ? "even" : signedDifference > 0 ? "team_a" : "team_b";
  const favoredSide = advantage === "team_a" ? "Team A" : advantage === "team_b" ? "Team B" : "Neither side";
  const teamAHasBest = teamA.highestValue > teamB.highestValue;
  const teamBHasBest = teamB.highestValue > teamA.highestValue;
  const bestPlayerText = teamAHasBest
    ? "Team A receives the highest-valued individual player."
    : teamBHasBest
      ? "Team B receives the highest-valued individual player."
      : "The highest-valued individual player is balanced across both sides.";
  const consolidationApplied =
    teamA.consolidationAdjustment > 0 || teamB.consolidationAdjustment > 0;

  return {
    status: "complete",
    teamA,
    teamB,
    difference: roundValue(difference),
    percentageDifference,
    advantage,
    fairness,
    explanation: `${favoredSide} receives more adjusted estimated value. ${bestPlayerText}${
      consolidationApplied
        ? " The consolidation adjustment adds an 8% premium per roster spot saved, capped at 20%, to reflect replacement-level roster flexibility."
        : " No consolidation adjustment is needed because both sides contain the same number of players."
    }`,
  };
}
