import { fetchSleeperTradeData, type SleeperTradeData } from "./sleeper-trade-data";
import {
  buildTradeRankings,
  type LeagueSize,
  type QuarterbackFormat,
  type TradePlayerInput,
  type TradeScoringFormat,
} from "./trade-value";

export interface TradeValueSnapshotRow {
  runId: number;
  playerId: string;
  modelId: number;
  season: number;
  leagueFormat: "redraft";
  scoringFormat: TradeScoringFormat;
  quarterbackFormat: QuarterbackFormat;
  leagueSize: LeagueSize;
  tradeValue: number;
  projectedPoints: number;
  overallRank: number;
  positionRank: number;
  dataSource: string;
  snapshotAt: string;
  sourceUpdatedAt: string | null;
}

export interface TradeValueSnapshotRepository {
  syncPlayers(players: TradePlayerInput[]): Promise<Map<string, string>>;
  getModelId(slug: string, version: string): Promise<number>;
  startImport(input: {
    modelId: number;
    season: number;
    snapshotAt: string;
    sourceUpdatedAt: string | null;
  }): Promise<number>;
  insertValues(rows: TradeValueSnapshotRow[]): Promise<void>;
  completeImport(runId: number, rowCount: number): Promise<void>;
  failImport(runId: number, message: string): Promise<void>;
}

const SCORING_FORMATS: TradeScoringFormat[] = ["standard", "half_ppr", "ppr"];
const QUARTERBACK_FORMATS: QuarterbackFormat[] = ["one_qb", "superflex"];
const LEAGUE_SIZES: LeagueSize[] = [8, 10, 12, 14, 16];

export function buildTradeValueSnapshots({
  players,
  canonicalIds,
  modelId,
  runId,
  season,
  snapshotAt,
  sourceUpdatedAt,
}: {
  players: TradePlayerInput[];
  canonicalIds: Map<string, string>;
  modelId: number;
  runId: number;
  season: number;
  snapshotAt: string;
  sourceUpdatedAt: string | null;
}): TradeValueSnapshotRow[] {
  const rows: TradeValueSnapshotRow[] = [];
  for (const scoringFormat of SCORING_FORMATS) {
    for (const quarterbackFormat of QUARTERBACK_FORMATS) {
      for (const leagueSize of LEAGUE_SIZES) {
        const rankings = buildTradeRankings(players, {
          leagueFormat: "redraft",
          scoringFormat,
          quarterbackFormat,
          leagueSize,
        });
        for (const player of rankings) {
          const canonicalId = canonicalIds.get(player.playerId);
          const projectedPoints = player.projectedPoints[scoringFormat];
          if (
            !canonicalId ||
            player.tradeValue === null ||
            player.overallRank === null ||
            player.positionRank === null ||
            projectedPoints === null
          ) {
            continue;
          }
          rows.push({
            runId,
            playerId: canonicalId,
            modelId,
            season,
            leagueFormat: "redraft",
            scoringFormat,
            quarterbackFormat,
            leagueSize,
            tradeValue: player.tradeValue,
            projectedPoints,
            overallRank: player.overallRank,
            positionRank: player.positionRank,
            dataSource: "Sleeper public NFL player and projection APIs",
            snapshotAt,
            sourceUpdatedAt,
          });
        }
      }
    }
  }
  return rows;
}

export async function importTradeValueSnapshot({
  season,
  repository,
  fetchData = ({ season: requestedSeason }) =>
    fetchSleeperTradeData({ season: requestedSeason }),
  now = () => new Date(),
}: {
  season: number;
  repository: TradeValueSnapshotRepository;
  fetchData?: (input: { season: number }) => Promise<SleeperTradeData>;
  now?: () => Date;
}): Promise<{ runId: number; imported: number; snapshotAt: string }> {
  const data = await fetchData({ season });
  const canonicalIds = await repository.syncPlayers(data.players);
  const modelId = await repository.getModelId("fantasy-iq-redraft", "1.0.0");
  const snapshotAt = now().toISOString();
  let runId: number | null = null;
  try {
    runId = await repository.startImport({
      modelId,
      season,
      snapshotAt,
      sourceUpdatedAt: data.sourceUpdatedAt,
    });
    const rows = buildTradeValueSnapshots({
      players: data.players,
      canonicalIds,
      modelId,
      runId,
      season,
      snapshotAt,
      sourceUpdatedAt: data.sourceUpdatedAt,
    });
    await repository.insertValues(rows);
    await repository.completeImport(runId, rows.length);
    return { runId, imported: rows.length, snapshotAt };
  } catch (error) {
    if (runId !== null) {
      await repository.failImport(
        runId,
        error instanceof Error ? error.message : "Unknown trade-value import error",
      );
    }
    throw error;
  }
}
