import {
  fetchSleeperAdp,
  type SleeperAdpEntry,
  type SleeperScoringFormat,
} from "./sleeper-adp";
import type { GoogleSheetsEspnAdpEntry } from "./google-sheets-espn-adp";
import type { UnderdogAdpEntry } from "./underdog-adp";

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

const REVIEWED_ESPN_FSP_ALIASES = new Map<string, string>([
  ["mikewilson", "michaelwilson"],
  ["mattgolden", "matthewgolden"],
  ["mikepittman", "michaelpittman"],
  ["kennethgainwell", "kennygainwell"],
  ["mattstafford", "matthewstafford"],
  ["nicksingleton", "nicholassingleton"],
  ["mikepenix", "michaelpenix"],
  ["miketrigg", "michaeltrigg"],
]);

function addToIndex(
  index: Map<string, CanonicalPlayer[]>,
  key: string,
  player: CanonicalPlayer,
) {
  index.set(key, [...(index.get(key) ?? []), player]);
}

export interface ResolvedGoogleSheetsEspnEntry {
  entry: GoogleSheetsEspnAdpEntry;
  providerPlayer: ProviderPlayer;
}

export interface GoogleSheetsEspnResolution {
  resolved: ResolvedGoogleSheetsEspnEntry[];
  unmatchedNames: string[];
}

export function resolveGoogleSheetsEspnAdpEntries(
  entries: GoogleSheetsEspnAdpEntry[],
  canonicalPlayers: CanonicalPlayer[],
): GoogleSheetsEspnResolution {
  const canonicalByName = new Map<string, CanonicalPlayer[]>();
  for (const player of canonicalPlayers) {
    addToIndex(
      canonicalByName,
      normalizeIdentityPart(player.fullName),
      player,
    );
  }

  const resolved: ResolvedGoogleSheetsEspnEntry[] = [];
  const unmatchedNames: string[] = [];
  const resolvedCanonicalNames = new Map<string, string>();
  const resolvedExternalNames = new Map<string, string>();

  for (const entry of entries) {
    const sourceNameKey = normalizeIdentityPart(entry.fullName);
    const canonicalNameKey =
      REVIEWED_ESPN_FSP_ALIASES.get(sourceNameKey) ?? sourceNameKey;
    const matches = canonicalByName.get(canonicalNameKey) ?? [];
    if (matches.length > 1) {
      throw new Error(
        `Published ESPN CSV row ${entry.fullName} has multiple canonical matches`,
      );
    }
    const canonicalPlayer = matches[0];
    if (!canonicalPlayer) {
      unmatchedNames.push(entry.fullName);
      continue;
    }

    const priorSourceName = resolvedCanonicalNames.get(canonicalPlayer.id);
    if (priorSourceName) {
      throw new Error(
        `Published ESPN CSV rows ${priorSourceName} and ${entry.fullName} resolve to the same canonical player`,
      );
    }
    resolvedCanonicalNames.set(canonicalPlayer.id, entry.fullName);

    const existingIdentity = canonicalPlayer.externalIds.find(
      (identity) => identity.provider === "espn-fsp",
    );
    const externalId =
      existingIdentity?.externalId ??
      `${canonicalPlayer.position.toLowerCase()}:${normalizeIdentityPart(canonicalPlayer.fullName)}`;
    const priorExternalName = resolvedExternalNames.get(externalId);
    if (priorExternalName) {
      throw new Error(
        `Published ESPN CSV rows ${priorExternalName} and ${entry.fullName} share espn-fsp identity ${externalId}`,
      );
    }
    resolvedExternalNames.set(externalId, entry.fullName);

    resolved.push({
      entry,
      providerPlayer: {
        externalId,
        canonicalPlayerId: canonicalPlayer.id,
        firstName: canonicalPlayer.firstName,
        lastName: canonicalPlayer.lastName,
        fullName: canonicalPlayer.fullName,
        position: canonicalPlayer.position,
        team: canonicalPlayer.team,
      },
    });
  }

  return { resolved, unmatchedNames };
}

export interface ResolvedUnderdogEntry {
  entry: UnderdogAdpEntry;
  providerPlayer: ProviderPlayer;
}

export function resolveUnderdogAdpEntries(
  entries: UnderdogAdpEntry[],
  canonicalPlayers: CanonicalPlayer[],
): ResolvedUnderdogEntry[] {
  const canonicalByExternalId = new Map<string, CanonicalPlayer>();
  const canonicalByNameAndPosition = new Map<string, CanonicalPlayer[]>();

  for (const player of canonicalPlayers) {
    const identity = player.externalIds.find(
      (candidate) => candidate.provider === "underdog",
    );
    if (identity) {
      canonicalByExternalId.set(identity.externalId, player);
    }
    addToIndex(
      canonicalByNameAndPosition,
      `${normalizeIdentityPart(player.fullName)}:${player.position}`,
      player,
    );
  }

  const resolvedCanonicalIds = new Map<string, string>();
  return entries.map((entry) => {
    let canonicalPlayer = canonicalByExternalId.get(entry.underdogPlayerId);
    if (!canonicalPlayer) {
      const matches =
        canonicalByNameAndPosition.get(
          `${normalizeIdentityPart(entry.fullName)}:${entry.position}`,
        ) ?? [];
      if (matches.length > 1) {
        const nflverseMatches = matches.filter((match) =>
          match.externalIds.some(
            (identity) => identity.provider === "nflverse-gsis",
          ),
        );
        if (nflverseMatches.length === 1) {
          canonicalPlayer = nflverseMatches[0];
        } else {
          throw new Error(
            `Underdog player ${entry.fullName} has multiple canonical matches at ${entry.position}`,
          );
        }
      } else {
        canonicalPlayer = matches[0];
      }
      const existingUnderdogIdentity = canonicalPlayer?.externalIds.find(
        (candidate) => candidate.provider === "underdog",
      );
      if (
        existingUnderdogIdentity &&
        existingUnderdogIdentity.externalId !== entry.underdogPlayerId
      ) {
        throw new Error(
          `Canonical player ${canonicalPlayer.fullName} is already linked to Underdog player ${existingUnderdogIdentity.externalId}`,
        );
      }
    }

    if (canonicalPlayer) {
      const priorExternalId = resolvedCanonicalIds.get(canonicalPlayer.id);
      if (priorExternalId && priorExternalId !== entry.underdogPlayerId) {
        throw new Error(
          `Underdog players ${priorExternalId} and ${entry.underdogPlayerId} resolve to the same canonical player`,
        );
      }
      resolvedCanonicalIds.set(canonicalPlayer.id, entry.underdogPlayerId);
    }

    return {
      entry,
      providerPlayer: {
        externalId: entry.underdogPlayerId,
        canonicalPlayerId: canonicalPlayer?.id,
        firstName: canonicalPlayer?.firstName ?? entry.firstName,
        lastName: canonicalPlayer?.lastName ?? entry.lastName,
        fullName: canonicalPlayer?.fullName ?? entry.fullName,
        position: canonicalPlayer?.position ?? entry.position,
        team: canonicalPlayer?.team ?? entry.team,
      },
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

export interface GoogleSheetsEspnAdpRepository extends AdpSnapshotRepository {
  getCanonicalPlayers(): Promise<CanonicalPlayer[]>;
}

export interface AdpImportResult {
  imported: number;
  snapshotAt: string;
}

export interface GoogleSheetsEspnAdpImportResult extends AdpImportResult {
  skipped: number;
}

interface ImportGoogleSheetsEspnAdpOptions {
  minimumResolvedEntries?: number;
}

export async function importGoogleSheetsEspnAdpSnapshot(
  entries: GoogleSheetsEspnAdpEntry[],
  repository: GoogleSheetsEspnAdpRepository,
  snapshotDate = new Date(),
  { minimumResolvedEntries = 200 }: ImportGoogleSheetsEspnAdpOptions = {},
): Promise<GoogleSheetsEspnAdpImportResult> {
  const snapshotAt = snapshotDate.toISOString();
  const canonicalPlayers = await repository.getCanonicalPlayers();
  const resolution = resolveGoogleSheetsEspnAdpEntries(
    entries,
    canonicalPlayers,
  );
  if (resolution.resolved.length < minimumResolvedEntries) {
    throw new Error(
      `Published ESPN CSV resolved ${resolution.resolved.length} canonical players; expected at least ${minimumResolvedEntries}`,
    );
  }

  const providerPlayers = resolution.resolved.map(
    ({ providerPlayer }) => providerPlayer,
  );
  const playerIds = await repository.upsertPlayers("espn-fsp", providerPlayers);
  const sourceId = await repository.getSourceId("espn-fsp");
  const snapshots = resolution.resolved.map(
    ({ entry, providerPlayer }): AdpSnapshotInsert => {
      const playerId = playerIds.get(providerPlayer.externalId);
      if (!playerId) {
        throw new Error(
          `Database did not return an id for published ESPN player ${providerPlayer.externalId}`,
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
    },
  );

  await repository.insertSnapshots(snapshots);
  return {
    imported: snapshots.length,
    skipped: resolution.unmatchedNames.length,
    snapshotAt,
  };
}

interface ImportUnderdogAdpOptions {
  minimumEntries?: number;
}

export async function importUnderdogAdpSnapshot(
  entries: UnderdogAdpEntry[],
  repository: GoogleSheetsEspnAdpRepository,
  snapshotDate = new Date(),
  { minimumEntries = 200 }: ImportUnderdogAdpOptions = {},
): Promise<AdpImportResult> {
  if (entries.length < minimumEntries) {
    throw new Error(
      `Underdog ADP returned ${entries.length} players; expected at least ${minimumEntries}`,
    );
  }

  const snapshotAt = snapshotDate.toISOString();
  const canonicalPlayers = await repository.getCanonicalPlayers();
  const resolved = resolveUnderdogAdpEntries(entries, canonicalPlayers);
  const providerPlayers = resolved.map(({ providerPlayer }) => providerPlayer);
  const playerIds = await repository.upsertPlayers("underdog", providerPlayers);
  const sourceId = await repository.getSourceId("underdog-half-ppr");
  const snapshots = resolved.map(
    ({ entry, providerPlayer }): AdpSnapshotInsert => {
      const playerId = playerIds.get(providerPlayer.externalId);
      if (!playerId) {
        throw new Error(
          `Database did not return an id for Underdog player ${providerPlayer.externalId}`,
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
    },
  );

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
