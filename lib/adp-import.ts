import {
  fetchSleeperAdp,
  type SleeperAdpEntry,
  type SleeperScoringFormat,
} from "./sleeper-adp";

export interface AdpSnapshotInsert {
  playerId: string;
  sourceId: number;
  season: number;
  adp: number;
  snapshotAt: string;
  sourceUpdatedAt: string | null;
}

export interface ProviderPlayer {
  externalId: string;
  canonicalPlayerId?: string;
  firstName: string;
  lastName: string;
  fullName: string;
  position: string;
  team: string | null;
}

export interface AdpSnapshotRepository {
  upsertPlayers(
    provider: string,
    players: ProviderPlayer[],
  ): Promise<Map<string, string>>;
  getSourceId(slug: string): Promise<number>;
  insertSnapshots(snapshots: AdpSnapshotInsert[]): Promise<void>;
}

export interface AdpImportResult {
  imported: number;
  snapshotAt: string;
}

export async function importSleeperAdpSnapshot(
  players: SleeperAdpEntry[],
  repository: AdpSnapshotRepository,
  snapshotDate = new Date(),
): Promise<AdpImportResult> {
  const snapshotAt = snapshotDate.toISOString();

  if (players.length === 0) {
    return { imported: 0, snapshotAt };
  }

  const playerIds = await repository.upsertPlayers(
    "sleeper",
    players.map((player) => ({
      externalId: player.sleeperPlayerId,
      firstName: player.firstName,
      lastName: player.lastName,
      fullName: player.fullName,
      position: player.position,
      team: player.team,
    })),
  );
  const snapshots = players.map((player): Omit<AdpSnapshotInsert, "sourceId"> => {
    const playerId = playerIds.get(player.sleeperPlayerId);
    if (!playerId) {
      throw new Error(
        `Database did not return an id for Sleeper player ${player.sleeperPlayerId}`,
      );
    }

    return {
      playerId,
      season: player.season,
      adp: player.adp,
      snapshotAt,
      sourceUpdatedAt: player.sourceUpdatedAt,
    };
  });

  const scoringFormat = players[0].scoringFormat;
  const sourceSlug =
    scoringFormat === "half_ppr" ? "sleeper-half-ppr" : `sleeper-${scoringFormat}`;
  const sourceId = await repository.getSourceId(sourceSlug);
  await repository.insertSnapshots(
    snapshots.map((snapshot) => ({ ...snapshot, sourceId })),
  );

  return { imported: snapshots.length, snapshotAt };
}

export type SleeperImportScoringFormat = Extract<
  SleeperScoringFormat,
  "half_ppr" | "ppr"
>;

interface ImportSleeperAdpFormatsOptions {
  season: number;
  scoringFormats: readonly SleeperImportScoringFormat[];
  repository: AdpSnapshotRepository;
  fetchAdp?: (options: {
    season: number;
    scoringFormat: SleeperImportScoringFormat;
  }) => Promise<SleeperAdpEntry[]>;
  snapshotDate?: Date;
}

export interface SleeperFormatImportResult extends AdpImportResult {
  scoringFormat: SleeperImportScoringFormat;
}

export async function importSleeperAdpFormats({
  season,
  scoringFormats,
  repository,
  fetchAdp = fetchSleeperAdp,
  snapshotDate = new Date(),
}: ImportSleeperAdpFormatsOptions): Promise<SleeperFormatImportResult[]> {
  const results: SleeperFormatImportResult[] = [];

  for (const scoringFormat of scoringFormats) {
    const players = await fetchAdp({ season, scoringFormat });
    const result = await importSleeperAdpSnapshot(
      players,
      repository,
      snapshotDate,
    );
    results.push({ scoringFormat, ...result });
  }

  return results;
}
