import type { SleeperAdpEntry } from "./sleeper-adp";

export interface AdpSnapshotInsert {
  playerId: string;
  sourceId: number;
  season: number;
  adp: number;
  snapshotAt: string;
  sourceUpdatedAt: string | null;
}

export interface AdpSnapshotRepository {
  upsertPlayers(players: SleeperAdpEntry[]): Promise<Map<string, string>>;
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

  const playerIds = await repository.upsertPlayers(players);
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

  const sourceId = await repository.getSourceId("sleeper-half-ppr");
  await repository.insertSnapshots(
    snapshots.map((snapshot) => ({ ...snapshot, sourceId })),
  );

  return { imported: snapshots.length, snapshotAt };
}
