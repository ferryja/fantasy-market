import {
  fetchSleeperAdp,
  type SleeperAdpEntry,
  type SleeperScoringFormat,
} from "./sleeper-adp";
import type { FantasySixPackEspnAdpEntry } from "./fantasy-six-pack-adp";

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

export interface CanonicalPlayer {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  position: string;
  team: string | null;
  externalIds: Array<{ provider: string; externalId: string }>;
}

function normalizeIdentityPart(value: string | null): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(?:jr|sr|ii|iii|iv)\b/gi, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function playerNameKey(fullName: string, position: string): string {
  return `${position}:${normalizeIdentityPart(fullName)}`;
}

function aliasKey(
  firstName: string,
  lastName: string,
  position: string,
  team: string | null,
): string {
  const normalizedLastName = normalizeIdentityPart(lastName);
  const surname = normalizedLastName.split(/\s+/).at(-1) ?? normalizedLastName;
  return [
    position,
    normalizeIdentityPart(firstName).charAt(0),
    surname,
    normalizeIdentityPart(team),
  ].join(":");
}

function addToIndex(
  index: Map<string, CanonicalPlayer[]>,
  key: string,
  player: CanonicalPlayer,
) {
  index.set(key, [...(index.get(key) ?? []), player]);
}

export function resolveFantasySixPackProviderPlayers(
  entries: FantasySixPackEspnAdpEntry[],
  canonicalPlayers: CanonicalPlayer[],
): ProviderPlayer[] {
  const exactIndex = new Map<string, CanonicalPlayer[]>();
  const aliasIndex = new Map<string, CanonicalPlayer[]>();

  for (const player of canonicalPlayers) {
    addToIndex(exactIndex, playerNameKey(player.fullName, player.position), player);
    addToIndex(
      aliasIndex,
      aliasKey(player.firstName, player.lastName, player.position, player.team),
      player,
    );
  }

  const resolvedCanonicalNames = new Map<string, string>();
  const resolvedExternalNames = new Map<string, string>();
  return entries.map((entry) => {
    const exactMatches = exactIndex.get(
      playerNameKey(entry.fullName, entry.position),
    );
    const aliasMatches = aliasIndex.get(
      aliasKey(entry.firstName, entry.lastName, entry.position, entry.team),
    );
    const canonicalPlayer =
      exactMatches?.length === 1
        ? exactMatches[0]
        : aliasMatches?.length === 1
          ? aliasMatches[0]
          : undefined;
    const identityPlayer = canonicalPlayer ?? entry;
    if (canonicalPlayer) {
      const priorSourceName = resolvedCanonicalNames.get(canonicalPlayer.id);
      if (priorSourceName) {
        throw new Error(
          `Fantasy Six Pack rows ${priorSourceName} and ${entry.fullName} resolve to the same canonical player`,
        );
      }
      resolvedCanonicalNames.set(canonicalPlayer.id, entry.fullName);
    }

    const existingIdentity = canonicalPlayer?.externalIds.find(
      (identity) => identity.provider === "espn-fsp",
    );
    const externalId =
      existingIdentity?.externalId ??
      `${entry.position.toLowerCase()}:${normalizeIdentityPart(identityPlayer.fullName)}`;
    const priorExternalName = resolvedExternalNames.get(externalId);
    if (priorExternalName) {
      throw new Error(
        `Fantasy Six Pack rows ${priorExternalName} and ${entry.fullName} share espn-fsp identity ${externalId}`,
      );
    }
    resolvedExternalNames.set(externalId, entry.fullName);

    return {
      externalId,
      ...(canonicalPlayer ? { canonicalPlayerId: canonicalPlayer.id } : {}),
      firstName: identityPlayer.firstName,
      lastName: identityPlayer.lastName,
      fullName: identityPlayer.fullName,
      position: identityPlayer.position,
      team: identityPlayer.team,
    };
  });
}

export interface AdpSnapshotRepository {
  upsertPlayers(
    provider: string,
    players: ProviderPlayer[],
  ): Promise<Map<string, string>>;
  getSourceId(slug: string): Promise<number>;
  insertSnapshots(snapshots: AdpSnapshotInsert[]): Promise<void>;
}

export interface FantasySixPackAdpRepository extends AdpSnapshotRepository {
  getCanonicalPlayers(): Promise<CanonicalPlayer[]>;
}

export interface AdpImportResult {
  imported: number;
  snapshotAt: string;
}

export async function importFantasySixPackEspnAdpSnapshot(
  entries: FantasySixPackEspnAdpEntry[],
  repository: FantasySixPackAdpRepository,
  snapshotDate = new Date(),
): Promise<AdpImportResult> {
  const snapshotAt = snapshotDate.toISOString();
  if (entries.length === 0) {
    return { imported: 0, snapshotAt };
  }

  const canonicalPlayers = await repository.getCanonicalPlayers();
  const providerPlayers = resolveFantasySixPackProviderPlayers(
    entries,
    canonicalPlayers,
  );
  const playerIds = await repository.upsertPlayers("espn-fsp", providerPlayers);
  const sourceId = await repository.getSourceId("espn-fsp");
  const snapshots = entries.map((entry, index): AdpSnapshotInsert => {
    const externalId = providerPlayers[index].externalId;
    const playerId = playerIds.get(externalId);
    if (!playerId) {
      throw new Error(
        `Database did not return an id for Fantasy Six Pack player ${externalId}`,
      );
    }

    return {
      playerId,
      sourceId,
      season: entry.season,
      adp: entry.adp,
      snapshotAt,
      sourceUpdatedAt: entry.sourceUpdatedAt,
    };
  });

  await repository.insertSnapshots(snapshots);
  return { imported: snapshots.length, snapshotAt };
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
