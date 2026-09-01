export type FantasyPosition = "QB" | "RB" | "WR" | "TE";

export interface WeeklyPlayerStat {
  nflversePlayerId: string;
  playerId: string;
  fullName: string;
  position: FantasyPosition;
  season: number;
  week: number;
  gameId: string;
  team: string;
  opponent: string;
  completions: number;
  attempts: number;
  passingYards: number;
  passingTds: number;
  carries: number;
  rushingYards: number;
  rushingTds: number;
  receptions: number;
  targets: number;
  receivingYards: number;
  receivingTds: number;
  fantasyPointsPpr: number;
}

export interface PlayerGameStat extends WeeklyPlayerStat {
  offenseSnaps: number | null;
  offenseSnapPct: number | null;
  teamCarries: number | null;
  carryShare: number | null;
  yardsPerCarry: number | null;
  redZoneCarries: number;
  redZoneTargets: number;
  positionWeekRank: number;
  routesRun: null;
  yardsPerRouteRun: null;
}

interface SnapUsage {
  offenseSnaps: number;
  offenseSnapPct: number;
}

interface RedZoneUsage {
  carries: number;
  targets: number;
}

interface EnrichmentInputs {
  snapsByPlayerGame: Map<string, SnapUsage>;
  redZoneByPlayerGame: Map<string, RedZoneUsage>;
  teamCarriesByGame: Map<string, number>;
}

export interface PlayerSeasonStat {
  playerId: string;
  sleeperPlayerId?: string | null;
  fullName: string;
  position: FantasyPosition;
  season: number;
  recentTeam: string | null;
  games: number;
  offenseSnaps: number | null;
  offenseSnapPct: number | null;
  carries: number;
  carryShare: number | null;
  rushingYards: number;
  yardsPerCarry: number | null;
  rushingTds: number;
  receptions: number;
  targets: number;
  receivingYards: number;
  receivingTds: number;
  redZoneCarries: number;
  redZoneTargets: number;
  completions: number;
  attempts: number;
  passingYards: number;
  passingTds: number;
  totalTds: number;
  fantasyPointsPpr: number;
  fantasyPointsPprPerGame: number;
  positionSeasonRank: number;
  routesRun: null;
  yardsPerRouteRun: null;
}

export type SeasonStatSort =
  | "games"
  | "fantasyPointsPpr"
  | "fantasyPointsPprPerGame"
  | "offenseSnapPct"
  | "carries"
  | "carryShare"
  | "rushingYards"
  | "yardsPerCarry"
  | "rushingTds"
  | "targets"
  | "receptions"
  | "receivingYards"
  | "receivingTds"
  | "redZoneCarries"
  | "redZoneTargets"
  | "passingYards"
  | "passingTds"
  | "totalTds";

export type StatsSortKey = SeasonStatSort;
export type StatsSortDirection = "asc" | "desc";

function rankByPositionAndPeriod<T extends { position: FantasyPosition }>(
  rows: T[],
  periodKey: (row: T) => string,
  points: (row: T) => number,
): Map<T, number> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = `${periodKey(row)}:${row.position}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  const ranks = new Map<T, number>();
  for (const group of groups.values()) {
    const sorted = [...group].sort(
      (left, right) => points(right) - points(left),
    );
    let previousPoints: number | null = null;
    let rank = 0;
    sorted.forEach((row, index) => {
      const rowPoints = points(row);
      if (previousPoints === null || rowPoints !== previousPoints) {
        rank = index + 1;
        previousPoints = rowPoints;
      }
      ranks.set(row, rank);
    });
  }
  return ranks;
}

export function enrichWeeklyPlayerStats(
  rows: WeeklyPlayerStat[],
  inputs: EnrichmentInputs,
): PlayerGameStat[] {
  const ranks = rankByPositionAndPeriod(
    rows,
    (row) => `${row.season}:${row.week}`,
    (row) => row.fantasyPointsPpr,
  );

  return rows.map((row) => {
    const playerGameKey = `${row.nflversePlayerId}:${row.gameId}`;
    const teamGameKey = `${row.team}:${row.gameId}`;
    const snap = inputs.snapsByPlayerGame.get(playerGameKey);
    const redZone = inputs.redZoneByPlayerGame.get(playerGameKey);
    const teamCarries = inputs.teamCarriesByGame.get(teamGameKey) ?? null;
    return {
      ...row,
      offenseSnaps: snap?.offenseSnaps ?? null,
      offenseSnapPct: snap?.offenseSnapPct ?? null,
      teamCarries,
      carryShare:
        teamCarries === null || teamCarries === 0
          ? null
          : row.carries / teamCarries,
      yardsPerCarry:
        row.carries === 0 ? null : row.rushingYards / row.carries,
      redZoneCarries: redZone?.carries ?? 0,
      redZoneTargets: redZone?.targets ?? 0,
      positionWeekRank: ranks.get(row) ?? 0,
      routesRun: null,
      yardsPerRouteRun: null,
    };
  });
}

export function aggregateSeasonStats(
  gameRows: PlayerGameStat[],
): PlayerSeasonStat[] {
  const groups = new Map<string, PlayerGameStat[]>();
  for (const row of gameRows) {
    groups.set(row.playerId, [...(groups.get(row.playerId) ?? []), row]);
  }

  const totals = [...groups.values()].map((games): PlayerSeasonStat => {
    const lastGame = [...games].sort((left, right) => right.week - left.week)[0];
    const sum = (field: keyof PlayerGameStat) =>
      games.reduce((total, game) => total + Number(game[field] ?? 0), 0);
    const offenseSnaps = games.some((game) => game.offenseSnaps !== null)
      ? sum("offenseSnaps")
      : null;
    const estimatedTeamSnaps = games.reduce((total, game) => {
      if (
        game.offenseSnaps === null ||
        game.offenseSnapPct === null ||
        game.offenseSnapPct <= 0
      ) {
        return total;
      }
      return total + game.offenseSnaps / game.offenseSnapPct;
    }, 0);
    const carries = sum("carries");
    const teamCarries = games.some((game) => game.teamCarries !== null)
      ? sum("teamCarries")
      : null;
    const rushingYards = sum("rushingYards");
    const fantasyPointsPpr = sum("fantasyPointsPpr");
    return {
      playerId: lastGame.playerId,
      fullName: lastGame.fullName,
      position: lastGame.position,
      season: lastGame.season,
      recentTeam: lastGame.team,
      games: games.length,
      offenseSnaps,
      offenseSnapPct:
        offenseSnaps === null || estimatedTeamSnaps === 0
          ? null
          : offenseSnaps / estimatedTeamSnaps,
      carries,
      carryShare:
        teamCarries === null || teamCarries === 0 ? null : carries / teamCarries,
      rushingYards,
      yardsPerCarry: carries === 0 ? null : rushingYards / carries,
      rushingTds: sum("rushingTds"),
      receptions: sum("receptions"),
      targets: sum("targets"),
      receivingYards: sum("receivingYards"),
      receivingTds: sum("receivingTds"),
      redZoneCarries: sum("redZoneCarries"),
      redZoneTargets: sum("redZoneTargets"),
      completions: sum("completions"),
      attempts: sum("attempts"),
      passingYards: sum("passingYards"),
      passingTds: sum("passingTds"),
      totalTds:
        sum("passingTds") + sum("rushingTds") + sum("receivingTds"),
      fantasyPointsPpr,
      fantasyPointsPprPerGame: fantasyPointsPpr / games.length,
      positionSeasonRank: 0,
      routesRun: null,
      yardsPerRouteRun: null,
    };
  });

  const ranks = rankByPositionAndPeriod(
    totals,
    (row) => String(row.season),
    (row) => row.fantasyPointsPpr,
  );
  return totals.map((row) => ({
    ...row,
    positionSeasonRank: ranks.get(row) ?? 0,
  }));
}

export function resolveSeasonStatSort(
  value: string | string[] | undefined,
): SeasonStatSort {
  const requested = Array.isArray(value) ? value[0] : value;
  const supported = new Set<SeasonStatSort>([
    "games",
    "fantasyPointsPpr",
    "fantasyPointsPprPerGame",
    "offenseSnapPct",
    "carries",
    "carryShare",
    "rushingYards",
    "yardsPerCarry",
    "rushingTds",
    "targets",
    "receptions",
    "receivingYards",
    "receivingTds",
    "redZoneCarries",
    "redZoneTargets",
    "passingYards",
    "passingTds",
    "totalTds",
  ]);
  return supported.has(requested as SeasonStatSort)
    ? (requested as SeasonStatSort)
    : "fantasyPointsPpr";
}

export function sortSeasonStats(
  rows: PlayerSeasonStat[],
  sort: SeasonStatSort,
  direction: StatsSortDirection = "desc",
): PlayerSeasonStat[] {
  return [...rows].sort((left, right) => {
    const leftValue = left[sort];
    const rightValue = right[sort];
    if (leftValue === null) return rightValue === null ? 0 : 1;
    if (rightValue === null) return -1;
    const difference = Number(rightValue) - Number(leftValue);
    const orderedDifference = direction === "desc" ? difference : -difference;
    return orderedDifference || left.fullName.localeCompare(right.fullName);
  });
}
