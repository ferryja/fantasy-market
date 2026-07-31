import type {
  CanonicalPlayer,
  ProviderPlayer,
} from "./adp-import";
import type {
  NflversePlayerIndex,
  NflverseWeeklyStat,
} from "./nflverse-stats-source";
import {
  aggregateSeasonStats,
  enrichWeeklyPlayerStats,
  type PlayerGameStat,
  type PlayerSeasonStat,
  type WeeklyPlayerStat,
} from "./player-stats";

export interface StatsImportStart {
  season: number;
  sourceUpdatedAt: string | null;
  sourceUrls: Record<string, string>;
}

export interface NflverseStatsRepository {
  getCanonicalPlayers(): Promise<CanonicalPlayer[]>;
  upsertPlayers(
    provider: string,
    players: ProviderPlayer[],
  ): Promise<Map<string, string>>;
  startImport(input: StatsImportStart): Promise<number>;
  replaceSeasonStats(
    runId: number,
    gameRows: PlayerGameStat[],
    seasonRows: PlayerSeasonStat[],
    sourceUpdatedAt: string | null,
  ): Promise<void>;
  markImportFailed(runId: number, message: string): Promise<void>;
}

export interface NflverseImportData {
  season: number;
  weekly: NflverseWeeklyStat[];
  players: NflversePlayerIndex;
  snapsByPlayerGame: Map<
    string,
    { offenseSnaps: number; offenseSnapPct: number }
  >;
  redZoneByPlayerGame: Map<string, { carries: number; targets: number }>;
  sourceUpdatedAt: string | null;
  sourceUrls: Record<string, string>;
}

interface ImportThresholds {
  minimumWeeklyRows?: number;
  minimumPlayers?: number;
}

function normalizeIdentity(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(?:jr|sr|ii|iii|iv|v)\b/gi, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function indexCanonicalPlayers(players: CanonicalPlayer[]) {
  const byNflverseId = new Map<string, CanonicalPlayer>();
  const byNamePosition = new Map<string, CanonicalPlayer[]>();
  for (const player of players) {
    const nflverseIdentity = player.externalIds.find(
      (identity) => identity.provider === "nflverse-gsis",
    );
    if (nflverseIdentity) {
      byNflverseId.set(nflverseIdentity.externalId, player);
    }
    const key = `${normalizeIdentity(player.fullName)}:${player.position}`;
    byNamePosition.set(key, [...(byNamePosition.get(key) ?? []), player]);
  }
  return { byNflverseId, byNamePosition };
}

export function resolveNflversePlayers(
  weekly: NflverseWeeklyStat[],
  players: NflversePlayerIndex,
  canonicalPlayers: CanonicalPlayer[],
): ProviderPlayer[] {
  const { byNflverseId, byNamePosition } =
    indexCanonicalPlayers(canonicalPlayers);
  const uniquePlayers = new Map(
    weekly.map((row) => [row.nflversePlayerId, row]),
  );
  const claimedCanonicalIds = new Map<string, string>();

  return [...uniquePlayers.values()].map((row) => {
    const metadata = players.byGsisId.get(row.nflversePlayerId);
    let canonical = byNflverseId.get(row.nflversePlayerId);
    if (!canonical) {
      const candidates =
        byNamePosition.get(
          `${normalizeIdentity(row.fullName)}:${row.position}`,
        ) ?? [];
      if (candidates.length > 1) {
        throw new Error(
          `nflverse player ${row.fullName} has multiple canonical matches at ${row.position}`,
        );
      }
      canonical = candidates[0];
    }
    if (canonical) {
      const claimedBy = claimedCanonicalIds.get(canonical.id);
      if (claimedBy && claimedBy !== row.nflversePlayerId) {
        throw new Error(
          `nflverse players ${claimedBy} and ${row.nflversePlayerId} resolve to canonical player ${canonical.id}`,
        );
      }
      claimedCanonicalIds.set(canonical.id, row.nflversePlayerId);
    }

    const nameParts = row.fullName.trim().split(/\s+/);
    return {
      externalId: row.nflversePlayerId,
      canonicalPlayerId: canonical?.id,
      firstName:
        canonical?.firstName ?? metadata?.firstName ?? nameParts[0] ?? "Unknown",
      lastName:
        canonical?.lastName ??
        metadata?.lastName ??
        nameParts.slice(1).join(" ") ??
        "Unknown",
      fullName: canonical?.fullName ?? metadata?.fullName ?? row.fullName,
      position: canonical?.position ?? row.position,
      team: canonical?.team ?? metadata?.latestTeam ?? row.team,
    };
  });
}

export async function importNflverseStatsFromData(
  data: NflverseImportData,
  repository: NflverseStatsRepository,
  {
    minimumWeeklyRows = 5_000,
    minimumPlayers = 500,
  }: ImportThresholds = {},
): Promise<{ gameRows: number; seasonRows: number; importRunId: number }> {
  if (data.weekly.length < minimumWeeklyRows) {
    throw new Error(
      `nflverse returned ${data.weekly.length} weekly rows; expected at least ${minimumWeeklyRows} weekly rows`,
    );
  }
  const uniquePlayerCount = new Set(
    data.weekly.map((row) => row.nflversePlayerId),
  ).size;
  if (uniquePlayerCount < minimumPlayers) {
    throw new Error(
      `nflverse returned ${uniquePlayerCount} players; expected at least ${minimumPlayers}`,
    );
  }

  const canonicalPlayers = await repository.getCanonicalPlayers();
  const providerPlayers = resolveNflversePlayers(
    data.weekly,
    data.players,
    canonicalPlayers,
  );
  const playerIds = await repository.upsertPlayers(
    "nflverse-gsis",
    providerPlayers,
  );
  const weeklyRows: WeeklyPlayerStat[] = data.weekly.map((row) => {
    const playerId = playerIds.get(row.nflversePlayerId);
    if (!playerId) {
      throw new Error(
        `Database did not return a canonical id for nflverse player ${row.nflversePlayerId}`,
      );
    }
    return { ...row, playerId };
  });
  const teamCarriesByGame = new Map<string, number>();
  for (const row of data.weekly) {
    const key = `${row.team}:${row.gameId}`;
    teamCarriesByGame.set(
      key,
      (teamCarriesByGame.get(key) ?? 0) + row.carries,
    );
  }
  const gameRows = enrichWeeklyPlayerStats(weeklyRows, {
    snapsByPlayerGame: data.snapsByPlayerGame,
    redZoneByPlayerGame: data.redZoneByPlayerGame,
    teamCarriesByGame,
  });
  const seasonRows = aggregateSeasonStats(gameRows);
  const importRunId = await repository.startImport({
    season: data.season,
    sourceUpdatedAt: data.sourceUpdatedAt,
    sourceUrls: data.sourceUrls,
  });
  try {
    await repository.replaceSeasonStats(
      importRunId,
      gameRows,
      seasonRows,
      data.sourceUpdatedAt,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await repository.markImportFailed(importRunId, message);
    throw error;
  }
  return {
    gameRows: gameRows.length,
    seasonRows: seasonRows.length,
    importRunId,
  };
}
